type TransactionFlow = {
  type: "sale" | "sale_credit" | "restock";
  total: number;
  paidAmount: number;
  voidedAt?: Date;
};

type LedgerFlow = {
  type: "debt" | "payment";
  amount: number;
  idempotencyKey?: string;
};

function restockCashAmount(tx: TransactionFlow) {
  return tx.paidAmount > 0 ? tx.paidAmount : tx.total;
}

export function isVoidCorrection(idempotencyKey?: string) {
  return (idempotencyKey ?? "").startsWith("void:");
}

export function calculateCloseAmounts(input: {
  openingCash: number;
  closingCash: number;
  transactions: TransactionFlow[];
  voidedTransactions: TransactionFlow[];
  ledger: LedgerFlow[];
}) {
  const cashIn =
    input.transactions
      .filter((tx) => tx.type === "sale" || tx.type === "sale_credit")
      .reduce((sum, tx) => sum + tx.paidAmount, 0) +
    input.voidedTransactions
      .filter((tx) => tx.type === "restock")
      .reduce((sum, tx) => sum + restockCashAmount(tx), 0);
  const cashOut =
    input.transactions
      .filter((tx) => tx.type === "restock")
      .reduce((sum, tx) => sum + restockCashAmount(tx), 0) +
    input.voidedTransactions
      .filter((tx) => tx.type === "sale" || tx.type === "sale_credit")
      .reduce((sum, tx) => sum + tx.paidAmount, 0);
  const debtNew = input.transactions
    .filter((tx) => tx.type === "sale_credit" && !tx.voidedAt)
    .reduce((sum, tx) => sum + Math.max(0, tx.total - tx.paidAmount), 0);
  const debtPaid = input.ledger
    .filter(
      (entry) =>
        entry.type === "payment" &&
        !isVoidCorrection(entry.idempotencyKey)
    )
    .reduce((sum, entry) => sum + entry.amount, 0);
  const expectedCash =
    input.openingCash + cashIn + debtPaid - cashOut;

  return {
    cashIn,
    cashOut,
    debtNew,
    debtPaid,
    difference: input.closingCash - expectedCash,
    cashFlowComplete: [...input.transactions, ...input.voidedTransactions].every(
      (tx) =>
        tx.type !== "restock" ||
        tx.paidAmount > 0 ||
        tx.total === 0
    ),
  };
}
