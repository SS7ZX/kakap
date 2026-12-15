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
}

export interface QueuedPaymentPayload {
  shopId: string;
  customerId?: string;
  customerName?: string;
  amount: number;
  note?: string;
  idempotencyKey: string;
  queuedAt: string;
}

const PAYMENT_QUEUE_KEY = "kara_offline_payment_queue_v1";

export function getOfflinePaymentQueue(shopId: string): QueuedPaymentPayload[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${PAYMENT_QUEUE_KEY}_${shopId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflinePayment(item: QueuedPaymentPayload): void {
  if (typeof window === "undefined") return;
  const current = getOfflinePaymentQueue(item.shopId);
  current.push(item);
  window.localStorage.setItem(
    `${PAYMENT_QUEUE_KEY}_${item.shopId}`,
    JSON.stringify(current)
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
      else remaining.push(payment);
    } catch {
      remaining.push(payment);
    }
  }
  window.localStorage.setItem(
    `${PAYMENT_QUEUE_KEY}_${shopId}`,
    JSON.stringify(remaining)
  );
  return synced;
}

export function getOfflineQueue(): QueuedTransactionPayload[] {
  if (typeof window === "undefined") return [];
  return [];
}

export function getOfflineQueueForShop(shopId: string): QueuedTransactionPayload[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${QUEUE_KEY}_${shopId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(item: QueuedTransactionPayload): void {
  if (typeof window === "undefined") return;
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
        remaining.push(tx);
      }
    } catch {
      remaining.push(tx);
    }
  }

  window.localStorage.setItem(`${QUEUE_KEY}_${shopId}`, JSON.stringify(remaining));
  return syncedCount;
}