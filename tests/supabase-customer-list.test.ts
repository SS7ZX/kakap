import test from "node:test";
import assert from "node:assert/strict";
import { buildCustomerList } from "../lib/supabase/customer-list";

test("customer listing derives ledger balances, filters, and recent history", () => {
  const customers = [
    { id: "customer-a", name: "Ayu", phone_masked: "08***", phone: null },
    { id: "customer-b", name: "Budi", phone_masked: null, phone: "628123" },
  ];
  const entries = Array.from({ length: 7 }, (_, index) => ({
    id: `entry-${index}`,
    customer_id: "customer-a",
    type: index === 0 ? "payment" as const : "debt" as const,
    amount: index === 0 ? 20 : 10,
    note: `Mutasi ${index}`,
    created_at: new Date(Date.UTC(2026, 0, 7 - index)).toISOString(),
  }));
  entries.push({
    id: "entry-b",
    customer_id: "customer-b",
    type: "payment",
    amount: 5,
    note: "Pembayaran",
    created_at: "2026-01-08T00:00:00.000Z",
  });

  const result = buildCustomerList(customers, entries, {
    page: 1,
    pageSize: 1,
    search: "AY",
    filter: "debt",
  });

  assert.equal(result.total, 1);
  assert.equal(result.totalPages, 1);
  assert.equal(result.totalReceivable, 40);
  assert.deepEqual(result.customers[0], {
    _id: "customer-a",
    name: "Ayu",
    phoneMasked: "08***",
    phone: undefined,
    balance: 40,
    recentEntries: [
      { type: "payment", amount: 20, note: "Mutasi 0", createdAt: entries[0].created_at },
      ...entries.slice(1, 5).map((entry) => ({
        type: entry.type,
        amount: entry.amount,
        note: entry.note,
        createdAt: entry.created_at,
      })),
    ],
  });

  const paid = buildCustomerList(customers, entries, {
    page: 1,
    pageSize: 25,
    search: "",
    filter: "paid",
  });
  assert.deepEqual(paid.customers.map((customer) => customer.name), ["Budi"]);
  assert.equal(paid.totalReceivable, 40);
});
