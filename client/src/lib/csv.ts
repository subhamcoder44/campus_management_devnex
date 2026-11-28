export type CsvCellValue = string | number | boolean | null | undefined;
export type CsvRow = Record<string, CsvCellValue>;

function escapeCell(value: CsvCellValue): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converts an array of flat objects into an RFC-4180 compliant CSV string.
 */
export function toCsv(rows: CsvRow[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const headerLine = headers.map((h) => escapeCell(h)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((header) => escapeCell(row[header])).join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}

/**
 * Triggers a browser download of the given rows as a CSV file.
 */
export function downloadCsv(filename: string, rows: CsvRow[]): void {
  const csv = toCsv(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
