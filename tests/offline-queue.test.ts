import test from "node:test";
import assert from "node:assert/strict";
import {
  enqueueOfflineTransaction,
  getOfflinePaymentQueue,
  getOfflineQueueForShop,
  type QueuedTransactionPayload,
} from "../lib/offline-queue";

function withLocalStorage(run: (storage: {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}) => void) {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: storage },
  });

  try {
    run(storage);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
}

test("corrupt transaction queue is reported and never overwritten by enqueue", () => {
  withLocalStorage((storage) => {
    const key = "kara_offline_tx_queue_v1_shop-a";
    storage.setItem(key, "{broken");

    assert.throws(() => getOfflineQueueForShop("shop-a"), /antrean offline/i);
    assert.throws(() =>
      enqueueOfflineTransaction({
        shopId: "shop-a",
        type: "sale",
        items: [],
        customerId: null,
        customerName: null,
        paidAmount: 0,
        source: "typed",
        rawTranscript: "",
        parserSource: "rule_fallback",
        wasEdited: false,
        durationMs: 0,
        idempotencyKey: "transaction-1",
        queuedAt: new Date().toISOString(),
      } satisfies QueuedTransactionPayload)
    );
    assert.equal(storage.getItem(key), "{broken");
  });
});

test("payment queue rejects non-array and cross-shop records", () => {
  withLocalStorage((storage) => {
    const key = "kara_offline_payment_queue_v1_shop-a";
    storage.setItem(key, "null");
    assert.throws(() => getOfflinePaymentQueue("shop-a"), /antrean offline/i);

    storage.setItem(
      key,
      JSON.stringify([{
        shopId: "shop-b",
        customerName: "Budi",
        amount: 100,
        idempotencyKey: "payment-1",
        queuedAt: new Date().toISOString(),
      }])
    );
    assert.throws(() => getOfflinePaymentQueue("shop-a"), /antrean offline/i);
  });
});
