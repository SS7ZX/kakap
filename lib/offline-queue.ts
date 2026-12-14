const QUEUE_KEY = "kara_offline_tx_queue_v1";

export interface QueuedTransactionPayload {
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

export function getOfflineQueue(): QueuedTransactionPayload[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(item: QueuedTransactionPayload): void {
  if (typeof window === "undefined") return;
  const current = getOfflineQueue();
  current.push(item);
  window.localStorage.setItem(QUEUE_KEY, JSON.stringify(current));
}

export async function flushOfflineQueue(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const queue = getOfflineQueue();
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

  window.localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return syncedCount;
}