import test from "node:test";
import assert from "node:assert/strict";
import {
  enqueueOfflineTransaction,
  flushOfflinePayments,
  flushOfflineQueue,
  getOfflinePaymentQueue,
  getOfflineQueueFailures,
  getOfflineQueueForShop,
  updateFailedOfflineQueueItem,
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

test("failed offline transactions can be repaired without changing their idempotency key", () => {
  withLocalStorage((storage) => {
    const shopId = "shop-a";
    const key = `kara_offline_tx_queue_v1_${shopId}`;
    const failed: QueuedTransactionPayload = {
      shopId,
      type: "sale",
      items: [{
        productId: null,
        name: "",
        qty: 1,
        unitPrice: 500,
        unitCost: 0,
      }],
      customerId: null,
      customerName: null,
      paidAmount: 500,
      source: "typed",
      rawTranscript: "jual barang",
      parserSource: "rule_fallback",
      wasEdited: false,
      durationMs: 1000,
      idempotencyKey: "repairable-transaction-key",
      queuedAt: new Date().toISOString(),
      syncError: "Nama barang wajib diisi.",
      syncStatus: 400,
    };
    storage.setItem(key, JSON.stringify([failed]));

    const [failure] = getOfflineQueueFailures(shopId);
    assert.equal(failure?.type, "transaction");
    if (!failure || failure.type !== "transaction") {
      throw new Error("Expected a transaction queue failure");
    }

    updateFailedOfflineQueueItem(shopId, failure, {
      ...failed,
      items: [{ ...failed.items[0], name: "Nasi Goreng" }],
      syncError: undefined,
      syncStatus: undefined,
    });

    const [repaired] = getOfflineQueueForShop(shopId);
    assert.equal(repaired.idempotencyKey, failed.idempotencyKey);
    assert.equal(repaired.items[0].name, "Nasi Goreng");
    assert.equal(repaired.syncError, undefined);
    assert.equal(repaired.syncStatus, undefined);
    assert.deepEqual(getOfflineQueueFailures(shopId), []);
  });
});

test("failed offline payments can be repaired without changing their idempotency key", () => {
  withLocalStorage((storage) => {
    const shopId = "shop-a";
    const key = `kara_offline_payment_queue_v1_${shopId}`;
    const failed = {
      shopId,
      customerName: "Bu Rina",
      amount: 1500,
      idempotencyKey: "repairable-payment-key",
      queuedAt: new Date().toISOString(),
      syncError: "Pembayaran melebihi saldo kasbon.",
      syncStatus: 400,
    };
    storage.setItem(key, JSON.stringify([failed]));

    const [failure] = getOfflineQueueFailures(shopId);
    assert.equal(failure?.type, "payment");
    if (!failure || failure.type !== "payment") {
      throw new Error("Expected a payment queue failure");
    }

    updateFailedOfflineQueueItem(shopId, failure, {
      ...failed,
      amount: 1000,
      syncError: undefined,
      syncStatus: undefined,
    });

    const [repaired] = getOfflinePaymentQueue(shopId);
    assert.equal(repaired.amount, 1000);
    assert.equal(repaired.idempotencyKey, failed.idempotencyKey);
    assert.equal(repaired.syncError, undefined);
    assert.equal(repaired.syncStatus, undefined);
    assert.deepEqual(getOfflineQueueFailures(shopId), []);
  });
});

test("queue flush retains transactions and payments added while requests are in flight", async () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const originalFetch = globalThis.fetch;
  const shopId = "shop-a";
  const transactionKey = `kara_offline_tx_queue_v1_${shopId}`;
  const paymentKey = `kara_offline_payment_queue_v1_${shopId}`;
  const transaction = (idempotencyKey: string): QueuedTransactionPayload => ({
    shopId,
    type: "sale",
    items: [{
      productId: "product-1",
      name: "Nasi Goreng",
      qty: 1,
      unitPrice: 500,
      unitCost: 200,
    }],
    customerId: null,
    customerName: null,
    paidAmount: 500,
    source: "typed",
    rawTranscript: "jual nasi goreng",
    parserSource: "rule_fallback",
    wasEdited: false,
    durationMs: 1500,
    idempotencyKey,
    queuedAt: new Date().toISOString(),
  });
  const payment = (idempotencyKey: string) => ({
    shopId,
    customerName: "Budi",
    amount: 100,
    idempotencyKey,
    queuedAt: new Date().toISOString(),
  });
  const originalTransaction = transaction("transaction-original");
  const addedTransaction = transaction("transaction-added-during-flush");
  const originalPayment = payment("payment-original");
  const addedPayment = payment("payment-added-during-flush");
  storage.setItem(transactionKey, JSON.stringify([originalTransaction]));
  storage.setItem(paymentKey, JSON.stringify([originalPayment]));
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: storage },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: true },
  });
  globalThis.fetch = async (input) => {
    const key = String(input).includes("/api/transactions") ? transactionKey : paymentKey;
    const added = key === transactionKey ? addedTransaction : addedPayment;
    storage.setItem(
      key,
      JSON.stringify([...JSON.parse(storage.getItem(key) || "[]"), added])
    );
    return Response.json({ ok: true });
  };

  try {
    await Promise.all([
      flushOfflineQueue(shopId),
      flushOfflinePayments(shopId),
    ]);

    assert.deepEqual(getOfflineQueueForShop(shopId), [addedTransaction]);
    assert.deepEqual(getOfflinePaymentQueue(shopId), [addedPayment]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
    if (originalNavigator) {
      Object.defineProperty(globalThis, "navigator", originalNavigator);
    } else {
      Reflect.deleteProperty(globalThis, "navigator");
    }
  }
});
