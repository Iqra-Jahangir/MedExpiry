/**
 * CSV cell escaping, including spreadsheet formula-injection protection:
 * a cell starting with = + - @ (even after spaces/tabs) can run as a formula
 * when the file is opened in Excel/Sheets, so it is prefixed with an apostrophe
 * to force it to be read as plain text.
 */
export function csvEscape(value: unknown): string {
  const s = value == null ? '' : String(value);
  const dangerous = /^\s*[=+\-@\t\r|]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s.trim());
  const safe = dangerous ? `'${s}` : s;
  return dangerous || /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const csvRow = (cells: unknown[]) => cells.map(csvEscape).join(',');
