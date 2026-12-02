// Converts the main database (data/) into the format the assistant already reads
// (src/assistant/data/). The assistant's code is not changed; only its data files are.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  eventsFileSchema,
  type GdanskEvent,
  type Place,
  type Session,
} from '../../src/lib/data/schema.ts';
import { loadPlaces } from './lib/load.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const APP_DATA_DIR = join(ROOT, 'src', 'assistant', 'data');

/** The assistant's category names. Unmatched categories become "inne". */
const APP_CATEGORY: Record<GdanskEvent['category'], string> = {
  music: 'muzyka',
  theatre: 'teatr',
  film: 'kino',
  exhibitions: 'kultura',
  workshops: 'warsztaty',
  talks: 'kultura',
  literature: 'kultura',
  festivals: 'kultura',
  family: 'rodzina',
  tours: 'kultura',
  education: 'kultura',
  sport: 'sport',
  nightlife: 'imprezy',
  church: 'kosciol',
  community: 'spoleczne',
  other: 'inne',
};

const APP_PLACE_CATEGORY: Record<Place['category'], string> = {
  culture: 'kultura',
  education: 'edukacja',
  nightlife: 'imprezy',
  sport: 'sport',
  outdoors: 'spacer',
  animals: 'zwierzeta',
  food: 'gastronomia',
  cafes: 'kawiarnia',
  churches: 'kosciol',
  shops: 'sklepy',
  pharmacies: 'apteki',
};

type Feature = Place['accessibility']['wheelchair'];

interface AppAccessibility {
  wheelchair: boolean | null;
  stepFreeEntrance: boolean | null;
  elevator: boolean | null;
  accessibleToilet: boolean | null;
  audioDescription: boolean | null;
  accessibilityNotes: string | null;
}

export interface AppEvent {
  id: string;
  title: string;
  description: string | null;
  category: string;
  startTime: string;
  endTime: string | null;
  venueId: string | null;
  venue: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  pricePLN: number | null;
  indoor: boolean | null;
  accessibility: AppAccessibility;
  sourceUrl: string;
  accessibilitySourceUrl: string | null;
  fetchedAt: string;
}

export interface AppPlace {
  id: string;
  name: string;
  description: string | null;
  category: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  indoor: boolean | null;
  accessibility: AppAccessibility;
  sourceUrl: string;
  accessibilitySourceUrl: string | null;
  fetchedAt: string;
}

export interface ExportSummary {
  appEvents: number;
  skippedPeriodOnly: number;
  skippedCancelled: number;
  skippedRegular: number;
}

/** Sources of regular activities that the app shows in place descriptions, not as events. */
const REGULAR_SOURCES = ['parafie'];

/**
 * Rules (agreed with the team):
 * - every session becomes its own record;
 * - events with only a date range are skipped: the app would show made-up hours 00:00–23:59;
 * - cancelled events are skipped;
 * - one price → pricePLN; a price range or an amount we do not know → null, with the source's
 *   price text in the description, so nothing is rounded or guessed.
 */
export function toAppData(events: GdanskEvent[], places: Place[]) {
  const placesById = new Map(places.map((place) => [place.id, place]));
  const summary: ExportSummary = { appEvents: 0, skippedPeriodOnly: 0, skippedCancelled: 0, skippedRegular: 0 };
  const appEvents: AppEvent[] = [];

  for (const event of events) {
    // Regular Masses (hundreds a month) would crowd the list and the assistant's context. The app
    // shows them as the church's schedule in the place description instead.
    if (REGULAR_SOURCES.includes(event.sources[0]?.sourceId ?? '')) {
      summary.skippedRegular += 1;
      continue;
    }
    if (event.status === 'cancelled') {
      summary.skippedCancelled += 1;
      continue;
    }
    if (event.when.sessions.length === 0) {
      summary.skippedPeriodOnly += 1;
      continue;
    }
    for (const session of event.when.sessions) {
      appEvents.push(toAppEvent(event, session, placesById));
    }
  }
  summary.appEvents = appEvents.length;

  return {
    events: { schemaVersion: 1, events: appEvents },
    places: { schemaVersion: 1, places: places.map(toAppPlace) },
    summary,
  };
}

function toAppEvent(event: GdanskEvent, session: Session, placesById: Map<string, Place>): AppEvent {
  const linked = event.where.placeIds.map((id) => placesById.get(id)).filter((p): p is Place => Boolean(p));
  // Several places: the source does not say which one hosts this session, so no position.
  const place = linked.length === 1 ? linked[0]! : null;
  const many = event.when.sessions.length > 1;
  const source = event.sources[0]!;

  return {
    id: many ? `${event.id}-${session.date}-${(session.startTime ?? 'brak').replace(':', '')}` : event.id,
    title: event.title,
    description: describe(event),
    category: APP_CATEGORY[event.category],
    startTime: isoInWarsaw(session.date, session.startTime ?? '00:00'),
    // The assistant treats "T00:00:00 without an end time" as "date only, hour unknown".
    endTime: session.startTime && session.endTime ? isoInWarsaw(session.date, session.endTime) : null,
    venueId: place?.id ?? null,
    // Without a verified place, the source's place text is the address: the app builds the
    // route link from the address, and would otherwise search for the event title.
    venue: place?.name ?? null,
    address: place ? place.address : event.where.rawText,
    latitude: place?.coordinates?.lat ?? null,
    longitude: place?.coordinates?.lon ?? null,
    pricePLN: appPrice(event.price),
    indoor: place?.indoor ?? null,
    accessibility: {
      ...appAccessibility(event.accessibility),
      accessibilityNotes: event.accessibility.rawText ? `Udogodnienia: ${event.accessibility.rawText}` : null,
    },
    sourceUrl: source.url,
    accessibilitySourceUrl: place ? accessibilitySource(place) : null,
    fetchedAt: source.fetchedAt,
  };
}

function toAppPlace(place: Place): AppPlace {
  const hours = place.openingHours;
  const description = [
    place.regularSchedule?.text ?? null,
    hours ? `Godziny otwarcia: ${hours.weekly.map(formatHours).join(', ')}.` : 'Godziny otwarcia: brak danych.',
    hours ? `W święta: ${hours.holidays ?? 'brak danych'}.` : null,
    hours?.note ?? null,
    place.price ? `Cena: ${place.price.rawText}` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    id: place.id,
    name: place.name,
    description,
    category: APP_PLACE_CATEGORY[place.category],
    address: place.address,
    latitude: place.coordinates?.lat ?? null,
    longitude: place.coordinates?.lon ?? null,
    indoor: place.indoor,
    accessibility: { ...appAccessibility(place.accessibility), accessibilityNotes: place.accessibility.notes },
    sourceUrl: place.sources[0]!.url,
    accessibilitySourceUrl: accessibilitySource(place),
    fetchedAt: `${place.sources[0]!.checkedAt}T00:00:00+00:00`,
  };
}

/** Only facts from the source, labelled. Never the source's own description. */
function describe(event: GdanskEvent): string | null {
  const price = event.price;
  const parts = [
    event.where.room ? `Sala: ${event.where.room}.` : null,
    price.rawText && (price.type !== 'free' || price.rawText.length > 6) ? `Cena według źródła: ${price.rawText}.` : null,
    // Not repeated when the price text already says it ("wolny, obowiązują zapisy").
    event.registration && event.registration.rawText !== price.rawText
      ? `Zapisy: ${event.registration.rawText}.`
      : null,
    event.audience ? `Dla kogo: ${event.audience}.` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' ').replace(/\.\./g, '.') : null;
}

function appPrice(price: GdanskEvent['price']): number | null {
  if (price.type === 'free') return 0;
  if (price.type === 'paid' && price.min !== null && price.min === price.max) return price.min;
  return null;
}

function appAccessibility(accessibility: Record<string, Feature | string | null>): Omit<AppAccessibility, 'accessibilityNotes'> {
  const flag = (value: Feature | string | null | undefined) => (value === 'yes' ? true : value === 'no' ? false : null);
  return {
    wheelchair: flag(accessibility.wheelchair),
    stepFreeEntrance: flag(accessibility.stepFreeEntrance),
    elevator: flag(accessibility.elevator),
    accessibleToilet: flag(accessibility.accessibleToilet),
    audioDescription: flag(accessibility.audioDescription),
  };
}

function accessibilitySource(place: Place): string | null {
  return place.sources.find((source) => source.fields.includes('accessibility'))?.url ?? null;
}

const DAY_NAMES = ['', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'];

function formatHours(hours: NonNullable<Place['openingHours']>['weekly'][number]): string {
  const days = hours.days;
  const range = days.length > 1 && days.every((day, i) => i === 0 || day === days[i - 1]! + 1)
    ? `${DAY_NAMES[days[0]!]}–${DAY_NAMES[days.at(-1)!]}`
    : days.map((day) => DAY_NAMES[day]).join(', ');
  return `${range} ${hours.opens}–${hours.closes}`;
}

/** "2026-12-05", "18:00" → "2026-12-05T18:00:00+01:00", with the correct Gdańsk offset (also in summer). */
export function isoInWarsaw(date: string, time: string): string {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  // Find the offset Warsaw uses at that moment: try +01:00 first, then +02:00.
  for (const offset of ['+01:00', '+02:00']) {
    const candidate = new Date(`${date}T${time}:00${offset}`);
    const local = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Warsaw',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(candidate);
    if (local === `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`) {
      return `${date}T${time}:00${offset}`;
    }
  }
  throw new Error(`Time ${date} ${time} does not exist in Gdańsk (clock change)`);
}

export async function writeAppData(eventsPath: string): Promise<ExportSummary> {
  const file = eventsFileSchema.parse(JSON.parse(await readFile(eventsPath, 'utf8')));
  const places = await loadPlaces();

  const app = toAppData(file.events, places);
  await mkdir(APP_DATA_DIR, { recursive: true });
  await writeFile(join(APP_DATA_DIR, 'events.json'), `${JSON.stringify(app.events, null, 2)}\n`);
  await writeFile(join(APP_DATA_DIR, 'places.json'), `${JSON.stringify(app.places, null, 2)}\n`);
  // Extra places from the old version were not verified, so the list is empty until we add ours.
  await writeFile(join(APP_DATA_DIR, 'recreation.json'), '[]\n');
  return app.summary;
}

if (import.meta.main) {
  const month = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date()).slice(0, 7);
  const summary = await writeAppData(join(ROOT, 'data', 'events', `${month}.json`));
  console.log(
    `App data: ${summary.appEvents} records. Skipped: ${summary.skippedPeriodOnly} with only a date range, ${summary.skippedCancelled} cancelled, ${summary.skippedRegular} regular Masses (shown in church descriptions).`,
  );
}
