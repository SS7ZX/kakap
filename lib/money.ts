export const MAX_TRANSACTION_TOTAL = 100_000_000;

export function calculateLineTotal(qty: number, unitPrice: number): number {
  return Math.round(qty * unitPrice);
}

export function hasAtMostTwoDecimalPlaces(value: number): boolean {
  const scaled = value * 100;
  const nearestInteger = Math.round(scaled);
  const floatingPointTolerance =
    Number.EPSILON * Math.max(1, Math.abs(scaled)) * 2;
  return Math.abs(scaled - nearestInteger) <= floatingPointTolerance;
}
