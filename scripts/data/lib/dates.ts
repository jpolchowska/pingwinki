import type { Session } from '../../../src/lib/data/schema.ts';
import { cleanText } from './text.ts';

const TIME_ZONE = 'Europe/Warsaw';

const MONTHS: Record<string, number> = {
  stycznia: 1,
  lutego: 2,
  marca: 3,
  kwietnia: 4,
  maja: 5,
  czerwca: 6,
  lipca: 7,
  sierpnia: 8,
  wrzesnia: 9,
  września: 9,
  pazdziernika: 10,
  października: 10,
  listopada: 11,
  grudnia: 12,
};
const MONTH = `(${Object.keys(MONTHS).join('|')})`;
const DAY = '(\\d{1,2})';
const YEAR = '(\\d{4})';
const DOTTED = '(\\d{1,2})\\.(\\d{1,2})';
const WEEKDAYS = '(?:poniedziałek|wtorek|środa|czwartek|piątek|sobota|niedziela)';

const MAX_MONTHS_AFTER_PUBLICATION = 6;

/**
 * "19 grudnia, godz. 17:00" has no year. Agreed rule: take the year of the post's publication; if the
 * day would then be before publication, take the next year. Accept it only when the date falls at most
 * 6 months after publication. Otherwise, or when the text already has a year, the text is unchanged.
 */
export function addYearFromPublication(whenText: string, publishedDate: string): string {
  const text = cleanText(whenText);
  const match = text.match(new RegExp(`^(?:${WEEKDAYS},?\\s+)?${DAY} ${MONTH}(?=,|\\s+godz|$)`, 'i'));
  if (!match || /\b\d{4}\b/.test(text)) return whenText;

  const day = Number(match[1]);
  const month = MONTHS[match[2]!.toLowerCase()]!;
  const published = publishedDate.slice(0, 10);
  let year = Number(published.slice(0, 4));
  let date = isoDate(year, month, day);
  if (date && date < published) date = isoDate(++year, month, day);
  if (!date || date > addMonths(published, MAX_MONTHS_AFTER_PUBLICATION)) return whenText;

  return `${match[0]} ${year}${text.slice(match[0].length)}`;
}

function addMonths(date: string, months: number): string {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result.toISOString().slice(0, 10);
}

/** Today's date in Gdańsk, as YYYY-MM-DD. */
export function todayInGdansk(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(now);
}

export function lastDayOfMonth(date: string): string {
  const [year, month] = date.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(last)}`;
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** YYYY-MM-DD, or null when the day does not exist (e.g. 31.02). */
export function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? `${year}-${pad(month)}-${pad(day)}` : null;
}

export type ParsedWhen =
  | { ok: true; sessions: Session[]; period: { from: string; to: string } | null; warning?: string }
  | { ok: false; reason: string };

type Dates = { kind: 'days'; dates: string[] } | { kind: 'range'; from: string; to: string };

/**
 * Reads a Polish date text such as "20.12.2026, godz. 11:00–12:30" or "9-13.12.2026, godz. 18:00".
 * Anything that does not match a known pattern is reported, never guessed.
 */
export function parseWhen(raw: string): ParsedWhen {
  // "5 grudnia 2026 r." and "1, 8 i 15 grudnia 2026 (wtorki)": the year mark and notes in brackets
  // carry no date information.
  // "sobota 19 września 2026" and "piątek, sobota 13-14 listopada": weekday names add nothing.
  const text = cleanText(raw)
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*r\.(?=\s|,|$)/g, '')
    .replace(new RegExp(`^(?:${WEEKDAYS},?\\s+)+`, 'i'), '');
  // "8 października 2026 o godz. 17:00" and "8.10.2026, godz. 17:00"
  const [datePart = '', timePart] = text.split(/,?\s*(?:o\s+)?godz\.?\s*/i);
  const dates = parseDates(datePart.replace(/[.,;]$/, '').trim());
  if (!dates) return { ok: false, reason: `Unrecognised date: "${raw}"` };

  const times = timePart === undefined ? null : parseTimes(timePart);

  if (dates.kind === 'range') {
    if (dates.from > dates.to) return { ok: false, reason: `Date range ends before it starts: "${raw}"` };
    // A range has no confirmed programme for each day, so its hours stay in rawText only.
    return { ok: true, sessions: [], period: { from: dates.from, to: dates.to } };
  }

  const slots = times?.slots ?? [{ startTime: null, endTime: null }];
  const sessions = dates.dates.flatMap((date) => slots.map((slot) => ({ date, ...slot })));
  const warning =
    timePart !== undefined && !times
      ? `Unrecognised hours, saved without time: "${timePart}"`
      : times?.warning;
  return { ok: true, sessions, period: null, ...(warning ? { warning } : {}) };
}

function parseDates(text: string): Dates | null {
  const t = text.toLowerCase();
  const day = (y: string, m: number | string, d: string) => isoDate(Number(y), Number(m), Number(d));
  let m: RegExpMatchArray | null;

  // 20.12.2026
  if ((m = t.match(new RegExp(`^${DOTTED}\\.${YEAR}$`)))) return days([day(m[3]!, m[2]!, m[1]!)]);
  // 20 grudnia 2026
  if ((m = t.match(new RegExp(`^${DAY} ${MONTH} ${YEAR}$`)))) {
    return days([day(m[3]!, MONTHS[m[2]!]!, m[1]!)]);
  }
  // 1, 8 i 15 grudnia 2026
  if ((m = t.match(new RegExp(`^((?:\\d{1,2}, )*\\d{1,2}) i ${DAY} ${MONTH} ${YEAR}$`)))) {
    const list = [...m[1]!.split(', '), m[2]!];
    return days(list.map((d) => day(m![4]!, MONTHS[m![3]!]!, d)));
  }
  // 9-13.12.2026
  if ((m = t.match(new RegExp(`^${DAY} ?- ?${DOTTED}\\.${YEAR}$`)))) {
    return range(day(m[4]!, m[3]!, m[1]!), day(m[4]!, m[3]!, m[2]!));
  }
  // 9-13 grudnia 2026
  if ((m = t.match(new RegExp(`^${DAY} ?- ?${DAY} ${MONTH} ${YEAR}$`)))) {
    return range(day(m[4]!, MONTHS[m[3]!]!, m[1]!), day(m[4]!, MONTHS[m[3]!]!, m[2]!));
  }
  // 4.12.2026 - 24.01.2027
  if ((m = t.match(new RegExp(`^${DOTTED}\\.${YEAR} ?- ?${DOTTED}\\.${YEAR}$`)))) {
    return range(day(m[3]!, m[2]!, m[1]!), day(m[6]!, m[5]!, m[4]!));
  }
  // 4.12 - 24.01.2027 (the start year is the end year, or the year before)
  if ((m = t.match(new RegExp(`^${DOTTED} ?- ?${DOTTED}\\.${YEAR}$`)))) {
    const endYear = Number(m[5]);
    const startYear = Number(m[2]) > Number(m[4]) ? endYear - 1 : endYear;
    return range(day(String(startYear), m[2]!, m[1]!), day(m[5]!, m[4]!, m[3]!));
  }
  // 3 października - 6 grudnia 2026
  if ((m = t.match(new RegExp(`^${DAY} ${MONTH} ?- ?${DAY} ${MONTH} ${YEAR}$`)))) {
    const endYear = Number(m[5]);
    const startYear = MONTHS[m[2]!]! > MONTHS[m[4]!]! ? endYear - 1 : endYear;
    return range(day(String(startYear), MONTHS[m[2]!]!, m[1]!), day(m[5]!, MONTHS[m[4]!]!, m[3]!));
  }
  // 3 października 2026 - 6 stycznia 2027
  if ((m = t.match(new RegExp(`^${DAY} ${MONTH} ${YEAR} ?- ?${DAY} ${MONTH} ${YEAR}$`)))) {
    return range(day(m[3]!, MONTHS[m[2]!]!, m[1]!), day(m[6]!, MONTHS[m[5]!]!, m[4]!));
  }
  return null;
}

function days(dates: (string | null)[]): Dates | null {
  return dates.every((date): date is string => date !== null) ? { kind: 'days', dates } : null;
}

function range(from: string | null, to: string | null): Dates | null {
  return from && to ? { kind: 'range', from, to } : null;
}

type Slot = { startTime: string | null; endTime: string | null };

function parseTimes(text: string): { slots: Slot[]; warning?: string } | null {
  const t = cleanText(text).replace(/[.,;]$/, '');
  const clock = '(\\d{1,2})[:.](\\d{2})';
  let m: RegExpMatchArray | null;

  // 18:00 or 18:00-20:00
  if ((m = t.match(new RegExp(`^${clock}(?: ?- ?${clock})?$`)))) {
    const start = toTime(m[1]!, m[2]!);
    const end = m[3] ? toTime(m[3], m[4]!) : null;
    if (!start || (m[3] && !end)) return null;
    if (end && end <= start) {
      return {
        slots: [{ startTime: start, endTime: null }],
        warning: `End time ${end} is not after ${start}; end time left empty`,
      };
    }
    return { slots: [{ startTime: start, endTime: end }] };
  }
  // 17:30-18:30 oraz 19:00-20:00 (two separate time slots)
  if ((m = t.match(new RegExp(`^${clock} ?- ?${clock}(?:,| i| oraz) ${clock} ?- ?${clock}$`)))) {
    const slots = [
      [toTime(m[1]!, m[2]!), toTime(m[3]!, m[4]!)],
      [toTime(m[5]!, m[6]!), toTime(m[7]!, m[8]!)],
    ];
    if (slots.some(([start, end]) => !start || !end || end <= start)) return null;
    return { slots: slots.map(([startTime, endTime]) => ({ startTime: startTime!, endTime: endTime! })) };
  }
  // 18:00 i 20:00 (two separate starts)
  if ((m = t.match(new RegExp(`^${clock}(?:,| i| oraz) ${clock}$`)))) {
    const first = toTime(m[1]!, m[2]!);
    const second = toTime(m[3]!, m[4]!);
    if (!first || !second) return null;
    return {
      slots: [
        { startTime: first, endTime: null },
        { startTime: second, endTime: null },
      ],
    };
  }
  return null;
}

function toTime(hours: string, minutes: string): string | null {
  const h = Number(hours);
  const m = Number(minutes);
  return h <= 23 && m <= 59 ? `${pad(h)}:${pad(m)}` : null;
}
