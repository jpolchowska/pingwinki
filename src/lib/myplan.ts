import type { AssistantRecord, DayPlan } from '../assistant/backend.js';
import { decodeHtml } from './records.ts';

/**
 * „Mój plan” – what the user saved: events, a whole day plan from Kokosanka, and own tasks
 * („kupić bilet”, „zadzwonić do teatru”). Kept in the browser (localStorage), no account needed.
 */
export interface PlanEntry {
  /** Unique: `${recordId}@${date}` for events, random for own tasks. */
  key: string;
  date: string; // YYYY-MM-DD (Gdańsk)
  start: string; // HH:MM or '' (no time)
  end: string; // HH:MM or ''
  title: string;
  place?: string;
  recordId?: string;
  source?: string;
  /** Own task or a break from the plan – not an event from the database. */
  note?: boolean;
}

const STORAGE_KEY = 'gdansk-moj-plan';

export function loadPlan(): PlanEntry[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((entry) => entry?.key && entry?.date && entry?.title) : [];
  } catch {
    return [];
  }
}

export function savePlan(entries: PlanEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Private mode or full storage: the plan simply is not remembered.
  }
}

/** Sorted by day, then time; entries without a time first („cały dzień”). */
export function sortEntries(entries: PlanEntry[]): PlanEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

export function entryFromRecord(record: AssistantRecord, today: string): PlanEntry {
  const date = record.date ?? today;
  return {
    key: `${record.id}@${date}`,
    date,
    start: record.start,
    end: record.end,
    title: decodeHtml(record.title),
    place: decodeHtml(record.place),
    recordId: record.id,
    source: record.sources[0] ? decodeHtml(record.sources[0][1]) : undefined,
  };
}

/** A day plan from uloz_plan_dnia → entries with the PLANNED times (incl. breaks). */
export function entriesFromDayPlan(plan: DayPlan, findRecord: (id: string) => AssistantRecord | undefined): PlanEntry[] {
  return plan.items.map((item) => {
    const record = item.id ? findRecord(item.id) : undefined;
    if (!record) {
      return { key: `note-${plan.date}-${item.start}-${item.title}`, date: plan.date, start: item.start, end: item.end, title: item.title, note: true };
    }
    return { ...entryFromRecord(record, plan.date), key: `${record.id}@${plan.date}`, date: plan.date, start: item.start, end: item.end };
  });
}

/**
 * „zadzwonić do teatru o 15” → { title: 'zadzwonić do teatru', start: '15:00' }.
 * One text field instead of a separate time picker – easier for older people.
 */
export function taskFromText(text: string): { title: string; start: string } {
  const clean = text.trim();
  const match = /(?:^|\s)(?:o|na|od|godz\.?|godzina)?\s*(\d{1,2})(?:[:.](\d{2}))?(?=\s|$)/i.exec(clean);
  const hour = match ? Number(match[1]) : NaN;
  const minute = match?.[2] ? Number(match[2]) : 0;
  const hasWord = match ? /(?:^|\s)(o|na|od|godz\.?|godzina)\s/i.test(match[0] + ' ') || match[2] : false;
  if (!match || !hasWord || hour > 23 || minute > 59) return { title: clean, start: '' };
  const title = (clean.slice(0, match.index) + clean.slice(match.index + match[0].length)).replace(/\s{2,}/g, ' ').trim();
  return { title: title || clean, start: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

export function newTask(date: string, title: string, start: string): PlanEntry {
  return { key: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, date, start, end: '', title: title.trim(), note: true };
}

// ---- Dates (always on the Gdańsk calendar day; noon UTC avoids time-zone surprises) ----
const at = (date: string) => new Date(`${date}T12:00:00Z`);
export const addDays = (date: string, days: number) => {
  const day = at(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};
/** Monday = 0 … Sunday = 6 */
export const weekday = (date: string) => (at(date).getUTCDay() + 6) % 7;
export const startOfWeek = (date: string) => addDays(date, -weekday(date));
export const dayNumber = (date: string) => at(date).getUTCDate();
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pl-PL', { ...options, timeZone: 'UTC' });
export const longDay = (date: string) => format({ weekday: 'long', day: 'numeric', month: 'long' }).format(at(date));
/** „30 listopada” */
export const dayMonth = (date: string) => format({ day: 'numeric', month: 'long' }).format(at(date));
export const monthTitle =(date: string) => format({ month: 'long', year: 'numeric' }).format(at(date));
export const shortWeekday = (date: string) => format({ weekday: 'short' }).format(at(date)).replace('.', '');

/** What Kokosanka gets to know about „Mój plan” – upcoming days only, the user's own words. */
export function planForAgent(entries: PlanEntry[], today: string): string {
  const upcoming = sortEntries(entries).filter((entry) => entry.date >= today).slice(0, 25);
  if (!upcoming.length) {
    return '„Mój plan” użytkownika jest pusty. Jeśli zapyta, co ma w planie, powiedz, że nic jeszcze nie zapisał(a), i zaproponuj ułożenie planu dnia.';
  }
  const days = new Map<string, string[]>();
  for (const entry of upcoming) {
    const time = entry.start ? `${entry.start}${entry.end ? `–${entry.end}` : ''}` : 'w ciągu dnia';
    const line = `${time} ${entry.title}${entry.place ? ` (${entry.place})` : ''}${entry.note ? ' [notatka użytkownika]' : ''}`;
    days.set(entry.date, [...(days.get(entry.date) ?? []), line]);
  }
  return [
    '„Mój plan” – co użytkownik ma zapisane w aplikacji (zapisał to sam):',
    ...[...days].map(([date, lines]) => `${date} (${longDay(date)}): ${lines.join('; ')}`),
    'Gdy pyta, co ma w planie, odpowiadaj na tej podstawie. Układając nowy plan na te dni, uwzględnij zapisane godziny, żeby nic się nie nakładało, i powiedz o tym. Nie usuwaj ani nie zmieniaj tych punktów sama.',
  ].join('\n');
}

// ---- „Dodaj do kalendarza w telefonie” – a standard .ics file (Google, Apple, Outlook) ----
const icsText = (text: string) => text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (date: string) => date.replaceAll('-', '');
const icsTime = (date: string, time: string) => `${icsDate(date)}T${time.replace(':', '')}00`;

export function calendarFile(entries: PlanEntry[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const events = sortEntries(entries).map((entry) => {
    const when = entry.start
      ? [`DTSTART:${icsTime(entry.date, entry.start)}`, ...(entry.end && entry.end > entry.start ? [`DTEND:${icsTime(entry.date, entry.end)}`] : [])]
      : [`DTSTART;VALUE=DATE:${icsDate(entry.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(entry.date, 1))}`];
    const description = [entry.source ? `Źródło: ${entry.source}` : '', 'Zapisane w aplikacji „Gdańsk na dziś”.'].filter(Boolean).join('\n');
    return [
      'BEGIN:VEVENT',
      `UID:${entry.key.replace(/[^\w@.-]/g, '-')}@gdansk-na-dzis`,
      `DTSTAMP:${stamp}`,
      ...when,
      `SUMMARY:${icsText(entry.title)}`,
      ...(entry.place ? [`LOCATION:${icsText(entry.place)}`] : []),
      `DESCRIPTION:${icsText(description)}`,
      ...(entry.source ? [`URL:${entry.source}`] : []),
      // Przypomnienie godzinę wcześniej – pomaga osobom, które łatwo zapominają.
      // (bez przypomnienia przy przerwach z planu – mają godzinę końca i są notatką)
      ...(entry.start && !(entry.note && entry.end) ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(entry.title)}`, 'TRIGGER:-PT1H', 'END:VALARM'] : []),
      'END:VEVENT',
    ].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gdansk na dzis//Moj plan//PL', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

export function downloadCalendar(entries: PlanEntry[], fileName: string): void {
  const blob = new Blob([calendarFile(entries)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
