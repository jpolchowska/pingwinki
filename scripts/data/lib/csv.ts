// CSV for review in Excel or Google Sheets. Semicolons and a BOM make Polish Excel open it correctly.

export type CsvValue = string | number | boolean | null | undefined;

const SEPARATOR = ';';
const BOM = '﻿';

export function toCsv(columns: string[], rows: Record<string, CsvValue>[]): string {
  const lines = [columns, ...rows.map((row) => columns.map((column) => row[column]))].map((cells) =>
    cells.map(formatCell).join(SEPARATOR),
  );
  return `${BOM}${lines.join('\n')}\n`;
}

function formatCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
