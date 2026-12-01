import type { AssistantRecord } from '../assistant/backend.js';

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
};

// backend.js escapes text for innerHTML. React escapes it again, so we decode it once.
export function decodeHtml(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);
}

export function formatRecordTime(record: AssistantRecord, today: string): string {
  if (record.kind === 'place') return 'Godziny otwarcia: brak danych';
  if (!record.date) return 'Termin: brak danych';

  const day = record.date === today ? 'Dziś' : record.dayLabel;
  const hours = record.start
    ? `${record.start}${record.end ? `–${record.end}` : ''}`
    : 'godzina do sprawdzenia';
  return `${day} · ${hours}`;
}
