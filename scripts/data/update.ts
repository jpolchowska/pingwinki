// Downloads events from all sources, checks them and saves JSON (the database) and CSV (for review).
// Run: npm run data:update

import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  eventsFileSchema,
  placesFileSchema,
  sourcesFileSchema,
  type EventsFile,
  type GdanskEvent,
  type Place,
} from '../../src/lib/data/schema.ts';
import { toCsv } from './lib/csv.ts';
import { addDays, lastDayOfMonth, todayInGdansk } from './lib/dates.ts';
import { writeAppData } from './export-app.ts';
import { mergeDuplicates } from './lib/dedupe.ts';
import { gak } from './sources/gak.ts';
import { gdansk } from './sources/gdansk.ts';
import { ikm } from './sources/ikm.ts';
import { nck } from './sources/nck.ts';
import type { Collector, Rejection } from './sources/types.ts';
import { wbpg } from './sources/wbpg.ts';

const DATA_DIR = join(import.meta.dirname, '..', '..', 'data');
/** Order matters for duplicates: the first source keeps its facts, later ones add their link. */
const COLLECTORS: Collector[] = [nck, gak, ikm, wbpg, gdansk];

async function main() {
  const today = todayInGdansk();
  const until = lastDayOfMonth(today);
  const month = today.slice(0, 7);
  const eventsPath = join(DATA_DIR, 'events', `${month}.json`);

  const sources = sourcesFileSchema.parse(await readJson(join(DATA_DIR, 'sources.json')));
  const places = await loadPlaces();
  const previous = existsSync(eventsPath) ? eventsFileSchema.parse(await readJson(eventsPath)) : null;

  const now = new Date().toISOString();
  const events: GdanskEvent[] = [];
  const rejected: Rejection[] = [];
  const status: EventsFile['sources'] = [];

  for (const collector of COLLECTORS) {
    if (!sources.some((source) => source.id === collector.sourceId)) {
      throw new Error(`Source "${collector.sourceId}" is missing in data/sources.json`);
    }
    // Earlier events of this source; merged duplicates keep their first source's ID as a prefix.
    const earlier = previous?.events.filter((event) => event.id.startsWith(`${collector.sourceId}-`)) ?? [];
    const lastSuccess = previous?.sources.find((s) => s.sourceId === collector.sourceId)?.lastSuccessAt ?? null;
    console.log(`[${collector.sourceId}] downloading…`);

    try {
      const result = await collector.collect({ today, until, places });
      // Zero events where there used to be some usually means the website changed, not that
      // everything was cancelled. Keep the last good data and report it.
      if (result.events.length === 0 && earlier.length > 0) {
        throw new Error('No events found, but the previous run had some. The page layout may have changed.');
      }
      events.push(...result.events);
      rejected.push(...result.rejected);
      status.push({ sourceId: collector.sourceId, lastAttemptAt: now, lastSuccessAt: now, error: null });
      const skipped = result.rejected.filter((item) => item.level === 'rejected').length;
      console.log(`[${collector.sourceId}] ${result.checked} pages checked, ${result.events.length} saved, ${skipped} rejected`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      events.push(...earlier);
      status.push({ sourceId: collector.sourceId, lastAttemptAt: now, lastSuccessAt: lastSuccess, error: message });
      console.error(`[${collector.sourceId}] FAILED: ${message}. Kept ${earlier.length} events from the last good run.`);
    }
  }

  const kept = mergeDuplicates(events.flatMap((event) => keepWithin(event, today, until) ?? [])).sort(byFirstDate);
  const file = eventsFileSchema.parse({ month, updatedAt: now, sources: status, events: kept });

  await mkdir(join(DATA_DIR, 'events'), { recursive: true });
  await mkdir(join(DATA_DIR, 'exports'), { recursive: true });
  await writeFile(eventsPath, `${JSON.stringify(file, null, 2)}\n`);
  await writeExports(month, file.events, places, rejected, today, until);

  console.log(`Saved ${file.events.length} events to data/events/${month}.json (${today} – ${until}).`);

  const app = await writeAppData(eventsPath);
  console.log(
    `App data: ${app.appEvents} records in src/assistant/data. Skipped: ${app.skippedPeriodOnly} with only a date range, ${app.skippedCancelled} cancelled.`,
  );
  if (status.some((s) => s.error)) process.exitCode = 1;
}

async function loadPlaces(): Promise<Place[]> {
  const folder = join(DATA_DIR, 'places');
  const files = (await readdir(folder)).filter((name) => name.endsWith('.json')).sort();
  const places = (await Promise.all(files.map(async (name) => placesFileSchema.parse(await readJson(join(folder, name)))))).flat();
  const duplicate = places.find((place, index) => places.findIndex((p) => p.id === place.id) !== index);
  if (duplicate) throw new Error(`Duplicate place ID: ${duplicate.id}`);
  return places;
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** Drops past sessions and sessions after the month. Returns null when nothing is left. */
function keepWithin(event: GdanskEvent, from: string, to: string): GdanskEvent | null {
  const sessions = event.when.sessions.filter((session) => session.date >= from && session.date <= to);
  const period = event.when.period && event.when.period.to >= from && event.when.period.from <= to ? event.when.period : null;
  if (sessions.length === 0 && !period) return null;
  return { ...event, when: { ...event.when, sessions, period } };
}

function firstDate(event: GdanskEvent): string {
  return event.when.sessions[0]?.date ?? event.when.period?.from ?? '';
}

function byFirstDate(a: GdanskEvent, b: GdanskEvent): number {
  return firstDate(a).localeCompare(firstDate(b)) || a.id.localeCompare(b.id);
}

async function writeExports(
  month: string,
  events: GdanskEvent[],
  places: Place[],
  rejected: Rejection[],
  today: string,
  until: string,
) {
  const exportsDir = join(DATA_DIR, 'exports');
  const placesById = new Map(places.map((place) => [place.id, place]));

  // Events: one row per session. An event with only a date range gets one row with the range.
  const eventRows = events.flatMap((event) => {
    const base = {
      id: event.id,
      title: event.title,
      category: event.category,
      when_text: event.when.rawText,
      place_ids: event.where.placeIds.join(', '),
      room: event.where.room,
      place_text: event.where.rawText,
      price_type: event.price.type,
      price_min: event.price.min,
      price_max: event.price.max,
      price_text: event.price.rawText,
      registration: event.registration?.rawText,
      audience: event.audience,
      induction_loop: event.accessibility.inductionLoop,
      sign_language: event.accessibility.signLanguage,
      ground_floor: event.accessibility.groundFloor,
      accessibility_text: event.accessibility.rawText,
      status: event.status,
      source_url: event.sources[0]?.url,
      fetched_at: event.sources[0]?.fetchedAt,
    };
    const periodRow = event.when.period
      ? [{ ...base, period_from: event.when.period.from, period_to: event.when.period.to }]
      : [];
    return [
      ...event.when.sessions.map((session) => ({
        ...base,
        date: session.date,
        start_time: session.startTime,
        end_time: session.endTime,
      })),
      ...periodRow,
    ];
  });
  await writeFile(
    join(exportsDir, `events-${month}.csv`),
    toCsv(
      ['date', 'start_time', 'end_time', 'period_from', 'period_to', 'title', 'category', 'place_ids', 'room',
        'price_type', 'price_min', 'price_max', 'price_text', 'registration', 'audience', 'induction_loop',
        'sign_language', 'ground_floor', 'accessibility_text', 'status', 'when_text', 'place_text', 'id',
        'source_url', 'fetched_at'],
      eventRows,
    ),
  );

  await writeFile(
    join(exportsDir, 'places.csv'),
    toCsv(
      ['id', 'name', 'category', 'address', 'district', 'lat', 'lon', 'indoor', 'opening_hours', 'price_type',
        'wheelchair', 'step_free_entrance', 'elevator', 'accessible_toilet', 'induction_loop', 'sign_language',
        'accessibility_notes', 'source_urls'],
      places.map((place) => ({
        id: place.id,
        name: place.name,
        category: place.category,
        address: place.address,
        district: place.district,
        lat: place.coordinates?.lat,
        lon: place.coordinates?.lon,
        indoor: place.indoor,
        opening_hours: place.openingHours?.weekly
          .map((hours) => `${hours.days.join(',')}: ${hours.opens}-${hours.closes}`)
          .join(' | '),
        price_type: place.price?.type,
        wheelchair: place.accessibility.wheelchair,
        step_free_entrance: place.accessibility.stepFreeEntrance,
        elevator: place.accessibility.elevator,
        accessible_toilet: place.accessibility.accessibleToilet,
        induction_loop: place.accessibility.inductionLoop,
        sign_language: place.accessibility.signLanguage,
        accessibility_notes: place.accessibility.notes,
        source_urls: place.sources.map((source) => source.url).join(' '),
      })),
    ),
  );

  await writeFile(
    join(exportsDir, 'rejected.csv'),
    toCsv(['level', 'source_id', 'title', 'reason', 'when_text', 'place_text', 'url'], rejected.map((item) => ({
      level: item.level,
      source_id: item.sourceId,
      title: item.title,
      reason: item.reason,
      when_text: item.whenText,
      place_text: item.placeText,
      url: item.url,
    }))),
  );

  // Coverage: how much the app can offer on each day of the month.
  const coverage = [];
  for (let date = today; date <= until; date = addDays(date, 1)) {
    const sessions = events.flatMap((event) =>
      event.when.sessions.filter((session) => session.date === date).map((session) => ({ event, session })),
    );
    const ongoing = events.filter((event) => event.when.period && event.when.period.from <= date && event.when.period.to >= date);
    coverage.push({
      date,
      weekday: new Intl.DateTimeFormat('pl-PL', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)),
      sessions: sessions.length,
      with_start_time: sessions.filter(({ session }) => session.startTime).length,
      free: sessions.filter(({ event }) => event.price.type === 'free').length,
      evening_from_18: sessions.filter(({ session }) => session.startTime && session.startTime >= '18:00').length,
      family: sessions.filter(({ event }) => event.category === 'family').length,
      // Only places we verified count: an unlinked place has no indoor information.
      indoor: sessions.filter(
        ({ event }) =>
          event.where.placeIds.length > 0 &&
          event.where.placeIds.every((id) => placesById.get(id)?.indoor === true),
      ).length,
      not_on_map: sessions.filter(({ event }) => event.where.placeIds.length === 0).length,
      ongoing_without_hours: ongoing.length,
    });
  }
  await writeFile(
    join(exportsDir, 'coverage.csv'),
    toCsv(['date', 'weekday', 'sessions', 'with_start_time', 'free', 'evening_from_18', 'family', 'indoor', 'not_on_map', 'ongoing_without_hours'], coverage),
  );
}

await main();
