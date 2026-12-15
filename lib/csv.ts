export function escapeCsvCell(value: string | number): string {
  const text = String(value);
  const formulaLike =
    typeof value === "string" &&
    /^[\s\u0000\uFEFF]*[=+\-@]/.test(text);
  const safeText = formulaLike ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}
