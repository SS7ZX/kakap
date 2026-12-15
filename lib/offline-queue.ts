const QUEUE_KEY = "kara_offline_tx_queue_v1";

export interface QueuedTransactionPayload {
  shopId: string;
  type: "sale" | "sale_credit" | "restock";
  items: {
    productId: string | null;
    name: string;
    qty: number;
    unitPrice: number;
    unitCost: number;
  }[];
  customerId: string | null;
  customerName: string | null;
  paidAmount: number;
  source: "voice" | "typed";
  rawTranscript: string;
  parserSource: "gemini" | "rule_fallback";
  wasEdited: boolean;
  durationMs: number;
  idempotencyKey: string;
  queuedAt: string;
  syncError?: string;
  syncStatus?: number;
}

export interface QueuedPaymentPayload {
  shopId: string;
  customerId?: string;
  customerName?: string;
  amount: number;
  note?: string;
  idempotencyKey: string;
  queuedAt: string;
  syncError?: string;
  syncStatus?: number;
}

const PAYMENT_QUEUE_KEY = "kara_offline_payment_queue_v1";

export class OfflineQueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfflineQueueError";
  }
}

export type OfflineQueueFailure =
  | {
      type: "transaction";
      idempotencyKey: string;
      label: string;
      error: string;
      status?: number;
      payload: QueuedTransactionPayload;
    }
  | {
      type: "payment";
      idempotencyKey: string;
      label: string;
      error: string;
      status?: number;
      payload: QueuedPaymentPayload;
    };

async function getSyncError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error.slice(0, 240);
  }
  return `Server menolak sinkronisasi (HTTP ${response.status}).`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isQueuedTransaction(
  value: unknown,
  shopId: string
): value is QueuedTransactionPayload {
  if (!isRecord(value) || value.shopId !== shopId || !Array.isArray(value.items)) {
    return false;
  }
  return (
    ["sale", "sale_credit", "restock"].includes(String(value.type)) &&
    value.items.length > 0 &&
    value.items.every((item) =>
      isRecord(item) &&
      (item.productId === null || typeof item.productId === "string") &&
      typeof item.name === "string" &&
      typeof item.qty === "number" &&
      Number.isFinite(item.qty) &&
      item.qty > 0 &&
      Number.isInteger(item.qty * 100) &&
      typeof item.unitPrice === "number" &&
      Number.isSafeInteger(item.unitPrice) &&
      item.unitPrice >= 0 &&
      typeof item.unitCost === "number" &&
      Number.isSafeInteger(item.unitCost) &&
      item.unitCost >= 0
    ) &&
    (value.customerId === null || typeof value.customerId === "string") &&
    (value.customerName === null || typeof value.customerName === "string") &&
    Number.isSafeInteger(value.paidAmount) &&
    Number(value.paidAmount) >= 0 &&
    (value.source === "voice" || value.source === "typed") &&
    typeof value.rawTranscript === "string" &&
    (value.parserSource === "gemini" || value.parserSource === "rule_fallback") &&
    typeof value.wasEdited === "boolean" &&
    Number.isSafeInteger(value.durationMs) &&
    Number(value.durationMs) >= 0 &&
    typeof value.idempotencyKey === "string" &&
    value.idempotencyKey.length > 0 &&
    typeof value.queuedAt === "string" &&
    !Number.isNaN(Date.parse(value.queuedAt)) &&
    isOptionalString(value.syncError) &&
    (value.syncStatus === undefined ||
      (Number.isInteger(value.syncStatus) &&
        Number(value.syncStatus) >= 400 &&
        Number(value.syncStatus) <= 599))
  );
}

function isQueuedPayment(
  value: unknown,
  shopId: string
): value is QueuedPaymentPayload {
  return (
    isRecord(value) &&
    value.shopId === shopId &&
    (value.customerId === undefined || typeof value.customerId === "string") &&
    (value.customerName === undefined || typeof value.customerName === "string") &&
    Number.isSafeInteger(value.amount) &&
    Number(value.amount) > 0 &&
    isOptionalString(value.note) &&
    typeof value.idempotencyKey === "string" &&
    value.idempotencyKey.length > 0 &&
    typeof value.queuedAt === "string" &&
    !Number.isNaN(Date.parse(value.queuedAt)) &&
    isOptionalString(value.syncError) &&
    (value.syncStatus === undefined ||
      (Number.isInteger(value.syncStatus) &&
        Number(value.syncStatus) >= 400 &&
        Number(value.syncStatus) <= 599))
  );
}

function readQueue<T>(
  shopId: string,
  key: string,
  isQueueItem: (value: unknown, shopId: string) => value is T
): T[] {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(`${key}_${shopId}`);
  } catch {
    throw new OfflineQueueError(
      "Penyimpanan antrean offline tidak dapat dibaca. Data transaksi belum berubah."
    );
  }
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new OfflineQueueError(
      "Data antrean offline tidak valid. Data asli tetap tersimpan; jangan hapus penyimpanan browser."
    );
  }
  if (!Array.isArray(parsed) || !parsed.every((item) => isQueueItem(item, shopId))) {
    throw new OfflineQueueError(
      "Data antrean offline tidak valid atau berasal dari toko lain. Data asli tetap tersimpan; jangan hapus penyimpanan browser."
    );
  }
  return parsed;
}

export function getOfflinePaymentQueue(shopId: string): QueuedPaymentPayload[] {
  if (typeof window === "undefined") return [];
  return readQueue(shopId, PAYMENT_QUEUE_KEY, isQueuedPayment);
}

export function enqueueOfflinePayment(item: QueuedPaymentPayload): void {
  if (typeof window === "undefined") return;
  if (!isQueuedPayment(item, item.shopId)) {
    throw new OfflineQueueError("Data pembayaran offline tidak valid; pembayaran belum disimpan.");
  }
  const current = getOfflinePaymentQueue(item.shopId);
  current.push(item);
  window.localStorage.setItem(
    `${PAYMENT_QUEUE_KEY}_${item.shopId}`,
    JSON.stringify(current)
  );
}

export function getOfflineQueueFailures(shopId: string): OfflineQueueFailure[] {
  const transactions = getOfflineQueueForShop(shopId)
    .flatMap((item) =>
      item.syncError
        ? [{
            type: "transaction" as const,
            idempotencyKey: item.idempotencyKey,
            status: item.syncStatus,
            payload: item,
            label: `${item.type === "restock" ? "Kulakan" : "Penjualan"}: ${item.items
              .map((product) => `${product.name} × ${product.qty}`)
              .join(", ")}`,
            error: item.syncError,
          }]
        : []
    );
  const payments = getOfflinePaymentQueue(shopId)
    .flatMap((item) =>
      item.syncError
        ? [{
            type: "payment" as const,
            idempotencyKey: item.idempotencyKey,
            status: item.syncStatus,
            payload: item,
            label: `Pembayaran ${item.customerName || "pelanggan"} Rp ${item.amount.toLocaleString("id-ID")}`,
            error: item.syncError,
          }]
        : []
    );
  return [...transactions, ...payments];
}

export function updateFailedOfflineQueueItem(
  shopId: string,
  failure: OfflineQueueFailure,
  payload: QueuedTransactionPayload | QueuedPaymentPayload
): void {
  if (
    payload.shopId !== shopId ||
    payload.idempotencyKey !== failure.idempotencyKey
  ) {
    throw new OfflineQueueError("Perbaikan antrean tidak cocok dengan toko atau transaksi.");
  }

  if (failure.type === "transaction") {
    if (!isQueuedTransaction(payload, shopId)) {
      throw new OfflineQueueError("Data transaksi offline yang diperbaiki tidak valid.");
    }
    const queue = getOfflineQueueForShop(shopId);
    const index = queue.findIndex(
      (item) => item.idempotencyKey === failure.idempotencyKey
    );
    if (index < 0) {
      throw new OfflineQueueError("Item transaksi offline sudah tidak ada di antrean.");
    }
    if (JSON.stringify(queue[index]) !== JSON.stringify(failure.payload)) {
      throw new OfflineQueueError("Item transaksi offline berubah di tab lain. Muat ulang sebelum memperbaikinya.");
    }
    queue[index] = payload;
    window.localStorage.setItem(`${QUEUE_KEY}_${shopId}`, JSON.stringify(queue));
    return;
  }

  if (!isQueuedPayment(payload, shopId)) {
    throw new OfflineQueueError("Data pembayaran offline yang diperbaiki tidak valid.");
  }
  const queue = getOfflinePaymentQueue(shopId);
  const index = queue.findIndex(
    (item) => item.idempotencyKey === failure.idempotencyKey
  );
  if (index < 0) {
    throw new OfflineQueueError("Item pembayaran offline sudah tidak ada di antrean.");
  }
  if (JSON.stringify(queue[index]) !== JSON.stringify(failure.payload)) {
    throw new OfflineQueueError("Item pembayaran offline berubah di tab lain. Muat ulang sebelum memperbaikinya.");
  }
  queue[index] = payload;
  window.localStorage.setItem(`${PAYMENT_QUEUE_KEY}_${shopId}`, JSON.stringify(queue));
}

export function removeFailedOfflineQueueItem(
  shopId: string,
  type: OfflineQueueFailure["type"],
  idempotencyKey: string
): void {
  if (type === "transaction") {
    const remaining = getOfflineQueueForShop(shopId).filter(
      (item) => item.idempotencyKey !== idempotencyKey
    );
    window.localStorage.setItem(
      `${QUEUE_KEY}_${shopId}`,
      JSON.stringify(remaining)
    );
    return;
  }
  const remaining = getOfflinePaymentQueue(shopId).filter(
    (item) => item.idempotencyKey !== idempotencyKey
  );
  window.localStorage.setItem(
    `${PAYMENT_QUEUE_KEY}_${shopId}`,
    JSON.stringify(remaining)
  );
}

export async function flushOfflinePayments(shopId: string): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const queue = getOfflinePaymentQueue(shopId);
  const remaining: QueuedPaymentPayload[] = [];
  let synced = 0;
  for (const payment of queue) {
    try {
      const response = await fetch("/api/debts/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payment),
      });
      if (response.ok) synced += 1;
      else {
        remaining.push({
          ...payment,
          syncError: await getSyncError(response),
          syncStatus: response.status,
        });
      }
    } catch {
      remaining.push({
        ...payment,
        syncError: "Gagal terhubung ke server. Data tetap tersimpan; coba lagi saat jaringan stabil.",
        syncStatus: undefined,
      });
    }
  }
  persistQueueAfterFlush(
    shopId,
    PAYMENT_QUEUE_KEY,
    queue,
    remaining,
    getOfflinePaymentQueue
  );
  return synced;
}

export function getOfflineQueue(): QueuedTransactionPayload[] {
  if (typeof window === "undefined") return [];
  return [];
}

export function getOfflineQueueForShop(shopId: string): QueuedTransactionPayload[] {
  if (typeof window === "undefined") return [];
  return readQueue(shopId, QUEUE_KEY, isQueuedTransaction);
}

function persistQueueAfterFlush<T extends { idempotencyKey: string }>(
  shopId: string,
  key: string,
  snapshot: T[],
  remaining: T[],
  readLatest: (shopId: string) => T[]
): void {
  const snapshotByKey = new Map(snapshot.map((item) => [item.idempotencyKey, item]));
  const remainingByKey = new Map(remaining.map((item) => [item.idempotencyKey, item]));
  const latest = readLatest(shopId);
  const merged = latest.flatMap((item) => {
    const original = snapshotByKey.get(item.idempotencyKey);
    if (!original) return [item];
    const failed = remainingByKey.get(item.idempotencyKey);
    if (!failed) return [];
    return [JSON.stringify(item) === JSON.stringify(original) ? failed : item];
  });
  window.localStorage.setItem(`${key}_${shopId}`, JSON.stringify(merged));
}

export function enqueueOfflineTransaction(item: QueuedTransactionPayload): void {
  if (typeof window === "undefined") return;
  if (!isQueuedTransaction(item, item.shopId)) {
    throw new OfflineQueueError("Data transaksi offline tidak valid; transaksi belum disimpan.");
  }
  const current = getOfflineQueueForShop(item.shopId);
  current.push(item);
  window.localStorage.setItem(`${QUEUE_KEY}_${item.shopId}`, JSON.stringify(current));
}

export async function flushOfflineQueue(shopId: string): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const queue = getOfflineQueueForShop(shopId);
  if (queue.length === 0) return 0;

  const remaining: QueuedTransactionPayload[] = [];
  let syncedCount = 0;

  for (const tx of queue) {
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tx),
      });
      if (res.ok) {
        syncedCount += 1;
      } else {
        remaining.push({
          ...tx,
          syncError: await getSyncError(res),
          syncStatus: res.status,
        });
      }
    } catch {
      remaining.push({
        ...tx,
        syncError: "Gagal terhubung ke server. Data tetap tersimpan; coba lagi saat jaringan stabil.",
        syncStatus: undefined,
      });
    }
  }

  persistQueueAfterFlush(
    shopId,
    QUEUE_KEY,
    queue,
    remaining,
    getOfflineQueueForShop
  );
  return syncedCount;
}