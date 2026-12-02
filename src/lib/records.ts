import type { AccessibilityRow, AssistantRecord, MapPoint } from '../assistant/backend.js';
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

/** Google Maps public transport route: to the place's position (or address), from the agent's start point if known. */
export function transitRouteUrl(record: AssistantRecord, origin?: MapPoint | null): string {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('travelmode', 'transit');
  const { latitude: lat, longitude: lon } = record;
  const known = typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon);
  url.searchParams.set('destination', known ? `${lat},${lon}` : decodeHtml(record.map));
  if (origin) url.searchParams.set('origin', `${origin.lat},${origin.lon}`);
  return url.href;
}

/** Google Maps public transport route to any point on the map (e.g. a café from OpenStreetMap). */
export function pointRouteUrl(point: MapPoint, origin?: MapPoint | null): string {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('travelmode', 'transit');
  url.searchParams.set('destination', `${point.lat},${point.lon}`);
  if (origin) url.searchParams.set('origin', `${origin.lat},${origin.lon}`);
  return url.href;
}

/** Straight-line distance, e.g. „350 m” or „1,2 km”. */
export function distanceLabel(a: MapPoint, b: MapPoint): string {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h));
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace('.', ',')} km`;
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
