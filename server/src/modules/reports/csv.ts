/**
 * Minimal RFC 4180 CSV writer.
 *
 * Excel is the destination for these exports, so every field is quoted and
 * embedded quotes are doubled. A field beginning with =, +, - or @ is prefixed
 * with a single quote: without it, Excel treats the cell as a formula, which
 * is both wrong and a well-known injection vector.
 */

const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

function escapeField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (FORMULA_TRIGGERS.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(
  columns: Array<{ key: string; label: string }>,
  rows: Array<Record<string, string | number | null>>
): string {
  const lines = [columns.map((column) => escapeField(column.label)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escapeField(row[column.key])).join(','));
  }
  // CRLF, which is what RFC 4180 specifies and what Excel expects.
  return `${lines.join('\r\n')}\r\n`;
}

/** smartstock-<report>-<yyyy-mm-dd>.csv */
export function csvFilename(reportType: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `smartstock-${reportType}-${stamp}.csv`;
}
