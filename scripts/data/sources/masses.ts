import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  emptyAccessibility,
  type GdanskEvent,
  type Place,
  type Session,
} from '../../../src/lib/data/schema.ts';
import { addDays } from '../lib/dates.ts';
import type { Collector } from './types.ts';

// Regular Masses from the team's verified file data/manual/recurring-masses.json (parish websites).
// The weekly plan is turned into dates using only the rules written in the file.

export const MASSES_FILE = join(import.meta.dirname, '..', '..', '..', 'data', 'manual', 'recurring-masses.json');

/** Agreed with the team: Christmas Eve, Christmas, St Stephen's Day and New Year's Eve are skipped. */
const SKIPPED_MONTH_DAYS = ['12-24', '12-25', '12-26', '12-31'];
const WEEKDAY_KEYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

const time = z.string().regex(/^\d{2}:\d{2}$/);
const exceptionSchema = z.object({
  label: z.string(),
  when: z.record(z.string(), z.unknown()),
  days: z.array(z.enum(WEEKDAY_KEYS)).nullable().optional(),
  addTimes: z.array(time).optional(),
  removeTimes: z.array(time).optional(),
  observanceAt: z.array(time).optional(),
  publishOnlyTimes: z.array(time).optional(),
  note: z.string().nullable().optional(),
});
const churchSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  address: z.object({ street: z.string(), city: z.literal('Gdańsk') }),
  district: z.string().nullable(),
  coordinates: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  weeklyMassTimes: z.record(z.enum(WEEKDAY_KEYS), z.array(time)),
  exceptions: z.array(exceptionSchema),
  sourceUrls: z.object({
    schedule: z.url(),
    latestNotices: z.url().nullable().optional(),
    location: z.url().nullable().optional(),
    archdiocesanDirectory: z.url().nullable().optional(),
  }),
  verificationStatus: z.string(),
  recommendationEligible: z.boolean(),
  verificationNote: z.string().nullable().optional(),
});
export const massesFileSchema = z.object({
  verificationDate: z.iso.date(),
  timezone: z.literal('Europe/Warsaw'),
  churches: z.array(churchSchema),
});

type MassesFile = z.infer<typeof massesFileSchema>;
type Church = z.infer<typeof churchSchema>;
type Exception = z.infer<typeof exceptionSchema>;

export const masses: Collector = {
  sourceId: 'parafie',
  async collect({ today, until }) {
    const file = massesFileSchema.parse(JSON.parse(await readFile(MASSES_FILE, 'utf8')));
    const events = massEvents(file, today, until);
    return { events, rejected: [], checked: file.churches.length };
  },
};

/** Churches as places: address and coordinates from the file, everything else "brak danych". */
export function churchPlaces(file: MassesFile): Place[] {
  return usableChurches(file).map((church) => ({
    id: church.id,
    name: church.name,
    aliases: [church.name],
    category: 'churches',
    tags: ['kościół'],
    address: `${church.address.street}, Gdańsk`,
    district: church.district,
    coordinates: church.coordinates
      ? { lat: church.coordinates.latitude, lon: church.coordinates.longitude }
      : null,
    indoor: true,
    openingHours: null,
    price: null,
    regularSchedule: { text: scheduleText(church) },
    accessibility: { ...emptyAccessibility(), notes: null },
    sources: [
      { url: church.sourceUrls.schedule, fields: ['masses'], checkedAt: file.verificationDate },
      ...(church.sourceUrls.location
        ? [{ url: church.sourceUrls.location, fields: ['address', 'coordinates'], checkedAt: file.verificationDate }]
        : []),
    ],
  }));
}

/** One event per church and kind of Mass ("Msza św.", "Msza św. – roraty"), with its dates. */
export function massEvents(file: MassesFile, from: string, to: string): GdanskEvent[] {
  const events: GdanskEvent[] = [];
  for (const church of usableChurches(file)) {
    const byTitle = new Map<string, Session[]>();
    for (let date = from; date <= to; date = addDays(date, 1)) {
      if (SKIPPED_MONTH_DAYS.includes(date.slice(5))) continue;
      for (const { time: startTime, label } of massesOn(church, date)) {
        const title = label ? `Msza św. – ${label}` : 'Msza św.';
        byTitle.set(title, [...(byTitle.get(title) ?? []), { date, startTime, endTime: null }]);
      }
    }
    for (const [title, sessions] of byTitle) {
      const suffix = title === 'Msza św.' ? '' : `-${slug(title.replace('Msza św. – ', ''))}`;
      events.push({
        id: `parafie-${church.id}${suffix}`,
        title: `${title} – ${church.name}`,
        category: 'church',
        tags: ['msza'],
        when: { sessions, period: null, rawText: weeklyText(church) },
        where: { placeIds: [church.id], room: null, rawText: `${church.name}, ${church.address.street}` },
        // The file gives no price, so it stays "brak danych".
        price: { type: 'unknown', min: null, max: null, currency: 'PLN', rawText: null },
        registration: null,
        audience: null,
        accessibility: { ...emptyAccessibility(), rawText: null },
        status: 'unknown',
        sources: [
          {
            sourceId: 'parafie',
            url: church.sourceUrls.schedule,
            fetchedAt: `${file.verificationDate}T00:00:00+01:00`,
          },
        ],
      });
    }
  }
  return events;
}

function usableChurches(file: MassesFile): Church[] {
  return file.churches.filter((church) => church.verificationStatus === 'verified' && church.recommendationEligible);
}

/** Masses on one day: the weekly plan with the exceptions that certainly apply on that date. */
export function massesOn(church: Church, date: string): { time: string; label: string | null }[] {
  const weekday = WEEKDAY_KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
  let times = new Set(church.weeklyMassTimes[weekday] ?? []);
  const labels = new Map<string, string>();

  for (const exception of church.exceptions) {
    if (exception.days && !exception.days.includes(weekday)) continue;
    const applies = exceptionApplies(exception, date);
    const changesTimes = Boolean(exception.addTimes?.length || exception.removeTimes?.length || exception.publishOnlyTimes?.length);

    if (applies === 'unknown') {
      // We cannot tell whether it applies (e.g. "okres kolędowy"), so we leave out every hour it
      // could change instead of guessing.
      for (const t of [...(exception.removeTimes ?? []), ...(exception.addTimes ?? [])]) times.delete(t);
      if (exception.publishOnlyTimes?.length) times = new Set();
      continue;
    }
    if (!applies || !changesTimes && !exception.observanceAt?.length) continue;

    if (exception.publishOnlyTimes?.length) times = new Set(exception.publishOnlyTimes);
    for (const t of exception.removeTimes ?? []) times.delete(t);
    for (const t of exception.addTimes ?? []) {
      times.add(t);
      labels.set(t, exceptionLabel(exception));
    }
    for (const t of exception.observanceAt ?? []) if (times.has(t)) labels.set(t, exceptionLabel(exception));
    if (exception.publishOnlyTimes?.length) for (const t of exception.publishOnlyTimes) labels.set(t, exceptionLabel(exception));
  }

  return [...times].sort().map((t) => ({ time: t, label: labels.get(t) ?? null }));
}

/** true / false, or "unknown" when the file describes the period only in words. */
export function exceptionApplies(exception: Exception, date: string): boolean | 'unknown' {
  const when = exception.when;
  const monthDay = date.slice(5);
  const checks: (boolean | 'unknown')[] = [];

  if (typeof when.dateFrom === 'string') checks.push(date >= when.dateFrom);
  if (typeof when.dateThrough === 'string') checks.push(date <= when.dateThrough);
  if (typeof when.year === 'number') checks.push(Number(date.slice(0, 4)) === when.year);
  if (typeof when.month === 'number') checks.push(Number(date.slice(5, 7)) === when.month);
  if (typeof when.monthDayFrom === 'string') checks.push(monthDay >= when.monthDayFrom);
  if (typeof when.monthDayThrough === 'string') checks.push(monthDay <= when.monthDayThrough);
  if (typeof when.dayOfMonthFrom === 'number') checks.push(Number(date.slice(8)) >= when.dayOfMonthFrom);
  if (typeof when.dayOfMonthThrough === 'number') checks.push(Number(date.slice(8)) <= when.dayOfMonthThrough);
  if (when.liturgicalSeason === 'Adwent') checks.push(isAdvent(date));
  else if (when.liturgicalSeason !== undefined) checks.push('unknown');
  // Periods described only in words, e.g. "wakacje szkolne", "okres kolędowy", "święta według rozkładu parafii".
  if (when.season !== undefined || when.observance !== undefined) checks.push('unknown');

  if (checks.length === 0) return 'unknown';
  if (checks.includes(false)) return false;
  return checks.includes('unknown') ? 'unknown' : true;
}

/** Advent: from the fourth Sunday before Christmas to 24 December. */
export function isAdvent(date: string): boolean {
  const year = Number(date.slice(0, 4));
  const christmas = new Date(Date.UTC(year, 11, 25));
  const sundayBefore = new Date(christmas);
  sundayBefore.setUTCDate(25 - (christmas.getUTCDay() || 7));
  const start = new Date(sundayBefore);
  start.setUTCDate(sundayBefore.getUTCDate() - 21);
  return date >= start.toISOString().slice(0, 10) && date <= `${year}-12-24`;
}

function exceptionLabel(exception: Exception): string {
  return exception.label.replace(/\s*(w\s+)?20\d\d$/, '').toLowerCase();
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const DAY_NAMES: Record<WeekdayKey, string> = { MO: 'pon', TU: 'wt', WE: 'śr', TH: 'czw', FR: 'pt', SA: 'sob', SU: 'nd' };

/** The weekly plan, the names of its exceptions and the team's note, all as written in the file. */
function scheduleText(church: Church): string {
  const exceptions = [...new Set(church.exceptions.map((exception) => exception.label))];
  return [
    `${weeklyText(church)}.`,
    exceptions.length ? `Wyjątki według parafii: ${exceptions.join(', ')}.` : null,
    church.verificationNote ?? null,
    'W święta (24–26 i 31 grudnia) rozkład podaje parafia w ogłoszeniach.',
  ]
    .filter(Boolean)
    .join(' ');
}

function weeklyText(church: Church): string {
  const order: WeekdayKey[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  return `Stały rozkład mszy: ${order
    .filter((day) => church.weeklyMassTimes[day]?.length)
    .map((day) => `${DAY_NAMES[day]} ${church.weeklyMassTimes[day]!.join(', ')}`)
    .join('; ')}`;
}
