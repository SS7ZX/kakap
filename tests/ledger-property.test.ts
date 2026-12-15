import test from "node:test";
import assert from "node:assert/strict";

function ledgerBalance(entries: Array<{ type: "debt" | "payment"; amount: number }>): number {
  return entries.reduce(
    (balance, entry) => balance + (entry.type === "debt" ? entry.amount : -entry.amount),
    0
  );
}

test("debt balance property holds for 500 integer mutation sequences", () => {
  let seed = 731;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let run = 0; run < 500; run++) {
    const entries: Array<{ type: "debt" | "payment"; amount: number }> = [];
    let debtOnly = 0;
    let paymentOnly = 0;
    for (let step = 0; step < 20; step++) {
      const amount = 1000 + Math.floor(random() * 100000);
      if (debtOnly - paymentOnly <= 0 || random() < 0.6) {
        entries.push({ type: "debt", amount });
        debtOnly += amount;
      } else {
        const safeAmount = Math.min(amount, debtOnly - paymentOnly);
        entries.push({ type: "payment", amount: safeAmount });
        paymentOnly += safeAmount;
      }
      const balance = ledgerBalance(entries);
      assert.ok(balance >= 0);
      assert.equal(balance, debtOnly - paymentOnly);
    }
  }
});
