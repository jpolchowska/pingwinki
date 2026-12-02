import type { AccessibilityRow, AssistantRecord } from '../assistant/backend.js';
import type { Need, Preferences } from './preferences.ts';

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

/** Events that start before the chosen hour and, if requested, are free. */
export function filterEvents(records: AssistantRecord[], preferences: Preferences): AssistantRecord[] {
  return records.filter((record) => {
    if (record.kind !== 'event') return false;
    if (preferences.free && record.price !== 'free') return false;
    if (preferences.until === 'late') return true;
    return Boolean(record.start) && toMinutes(record.start) < Number(preferences.until) * 60;
  });
}

function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Accessibility facts that answer the need. An empty list means "brak danych". */
export function factsForNeed(record: AssistantRecord, need: Need): AccessibilityRow[] {
  if (need.id === 'kids') {
    return record.tags.includes('family') ? [['Dla rodzin', 'Organizator zaprasza całe rodziny.']] : [];
  }
  return need.keys.flatMap((key) => {
    const row = record.access[key];
    return row ? [row] : [];
  });
}

export function transitRouteUrl(record: AssistantRecord): string {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('travelmode', 'transit');
  url.searchParams.set('destination', decodeHtml(record.map));
  return url.href;
}

export function recordHref(record: AssistantRecord, view: 'details' | 'location' = 'details') {
  const base = `/${record.kind === 'event' ? 'events' : 'places'}/${encodeURIComponent(record.id)}`;
  return view === 'location' ? `${base}/location` : base;
}

/** Polish plural: 1 wydarzenie, 2 wydarzenia, 5 wydarzeń. */
export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return `${count} ${one}`;
  const lastDigit = count % 10;
  const lastTwo = count % 100;
  const isFew = lastDigit > 1 && lastDigit < 5 && (lastTwo < 12 || lastTwo > 14);
  return `${count} ${isFew ? few : many}`;
}
