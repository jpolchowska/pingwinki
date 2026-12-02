import * as cheerio from 'cheerio';
import { normalizeSpaces } from './text.ts';

/** Text lines of an HTML fragment, keeping line breaks from <br>, paragraphs and list items. */
export function htmlLines(html: string): string[] {
  const $ = cheerio.load(`<div id="root">${html}</div>`);
  $('br').replaceWith('\n');
  $('p, li, div, h1, h2, h3, h4, h5, h6, tr').each((_, element) => {
    $(element).append('\n');
  });
  return $('#root')
    .text()
    .split('\n')
    .map(normalizeSpaces)
    .filter(Boolean);
}

/**
 * Reads "Label: value" fields from lines that START with a known label, so sentences in a
 * description that only mention a label are never read. The first value for a label wins.
 */
export function readLabeledLines(lines: string[], labels: string[]): Record<string, string> {
  const pattern = new RegExp(`^(${labels.map(escape).join('|')})\\s*\\??\\s*:\\s*(.*)$`, 'i');
  const fields: Record<string, string> = {};
  for (const line of lines) {
    const match = line.match(pattern);
    if (!match) continue;
    const label = labels.find((known) => known.toLowerCase() === match[1]!.toLowerCase())!;
    const value = normalizeSpaces(match[2]!).replace(/[,;]$/, '');
    if (value && !(label in fields)) fields[label] = value;
  }
  return fields;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
