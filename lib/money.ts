export function calculateLineTotal(qty: number, unitPrice: number): number {
  return Math.round(qty * unitPrice);
}
