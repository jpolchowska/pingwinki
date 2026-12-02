// Builds place lists from official pages: WBPG library branches and GAK venues.
// Run: npm run data:places  (then review data/exports/places.csv)

import * as cheerio from 'cheerio';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptyAccessibility, placesFileSchema, type Place } from '../../src/lib/data/schema.ts';
import { todayInGdansk } from './lib/dates.ts';
import { htmlLines } from './lib/fields.ts';
import { fetchText } from './lib/http.ts';
import { DATA_DIR } from './lib/load.ts';
import { normalizeSpaces } from './lib/text.ts';

const WBPG_HOME = 'https://wbpg.org.pl/';
const GAK_VENUES: { slug: string; name: string }[] = [
  { slug: 'scena-muzyczna', name: 'Scena Muzyczna' },
  { slug: 'plama', name: 'Plama' },
  { slug: 'stacja-orunia', name: 'Stacja Orunia' },
  { slug: 'gama', name: 'Gama' },
  { slug: 'dom-sztuki', name: 'Dom Sztuki' },
  { slug: 'winda', name: 'Winda' },
  { slug: 'projektornia', name: 'Projektornia' },
  { slug: 'wyspa-skarbow', name: 'Wyspa Skarbów' },
  { slug: 'studio-gak', name: 'Studio GAK' },
];
const DAYS: Record<string, number> = {
  poniedziałek: 1,
  wtorek: 2,
  środa: 3,
  czwartek: 4,
  piątek: 5,
  sobota: 6,
  niedziela: 7,
};
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_DELAY_MS = 1100;

async function main() {
  const checkedAt = todayInGdansk();
  const libraries = await syncLibraries(checkedAt);
  const gak = await syncGak(checkedAt);
  await save('libraries.json', libraries);
  await save('gak.json', gak);
  console.log(`Saved ${libraries.length} library branches and ${gak.length} GAK venues.`);
}

async function save(fileName: string, places: Place[]) {
  const valid = placesFileSchema.parse(places);
  const path = join(DATA_DIR, 'places', fileName);
  // Far fewer places usually means the website changed, not that they closed. Keep the old list.
  const previous = existsSync(path) ? placesFileSchema.parse(JSON.parse(await readFile(path, 'utf8'))).length : 0;
  if (valid.length < previous / 2) {
    throw new Error(`${fileName}: found ${valid.length} places, previously ${previous}. The page layout may have changed. Not saved.`);
  }
  await writeFile(path, `${JSON.stringify(valid, null, 2)}\n`);
}

// ---------- WBPG: everything from the branch page, including the map position ----------

async function syncLibraries(checkedAt: string): Promise<Place[]> {
  const $ = cheerio.load(await fetchText(WBPG_HOME));
  const links = [...new Set($('a[href*="/filia/"]').toArray().map((a) => $(a).attr('href')!))];
  const places: Place[] = [];
  for (const url of links) {
    const place = parseLibraryPage(await fetchText(url), url, checkedAt);
    if (!place) {
      console.warn(`[wbpg] skipped (no address on the page): ${url}`);
      continue;
    }
    // A few pages have no map: then the position comes from OpenStreetMap, if the building matches.
    if (!place.coordinates && place.address) {
      const position = await findOnMap(place.address);
      if (position) {
        place.coordinates = { lat: position.lat, lon: position.lon };
        place.sources.push({ url: position.sourceUrl, fields: ['coordinates'], checkedAt });
      }
    }
    places.push(place);
  }
  return places;
}

export function parseLibraryPage(html: string, url: string, checkedAt: string): Place | null {
  const $ = cheerio.load(html);
  const name = normalizeSpaces($('h1').first().text());
  const lines = htmlLines(html);
  const map = html.match(/\{"mapId":"[^"]*","lat":(-?\d+\.\d+),"lng":(-?\d+\.\d+),"popup":"((?:[^"\\]|\\.)*)"/);
  const address = map
    ? normalizeSpaces(JSON.parse(`"${map[3]}"`) as string)
    : (lines.find((line) => /^(\(tymczasowo\)\s*)?(ul\.|al\.|pl\.|Targ)\s.*\d{2}-\d{3}\s+Gdańsk/.test(line)) ?? null);
  if (!name || !address) return null;

  const district = address.match(/\d{2}-\d{3}\s+Gdańsk\s+(.+)$/)?.[1] ?? null;
  const slug = new URL(url).pathname.split('/').filter(Boolean).at(-1)!;

  return {
    id: `wbpg-${slug}`,
    name,
    aliases: [name],
    category: 'culture',
    tags: ['biblioteka'],
    address,
    district,
    coordinates: map ? { lat: Number(map[1]), lon: Number(map[2]) } : null,
    indoor: true,
    openingHours: parseLibraryHours(lines),
    price: null,
    accessibility: { ...emptyAccessibility(), notes: null },
    sources: [{ url, fields: map ? ['address', 'coordinates', 'openingHours'] : ['address', 'openingHours'], checkedAt }],
  };
}

/**
 * "Godziny otwarcia", then each day name followed by its hours ("9.00-19.00") or "nieczynne".
 * Only "nieczynne" means closed; a day with no text, or text we cannot read, is "brak danych".
 */
export function parseLibraryHours(lines: string[]): Place['openingHours'] {
  const start = lines.findIndex((line) => line === 'Godziny otwarcia');
  if (start < 0) return null;

  const weekly: NonNullable<Place['openingHours']>['weekly'] = [];
  const closed: string[] = [];
  const unknown: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const dayName = lines[i]!.toLowerCase();
    const day = DAYS[dayName];
    if (!day) break;
    const next = lines[i + 1] ?? '';
    const hours = next.match(/^(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})$/);
    if (hours) {
      const pad = (value: string) => value.padStart(2, '0');
      weekly.push({ days: [day], opens: `${pad(hours[1]!)}:${hours[2]}`, closes: `${pad(hours[3]!)}:${hours[4]}` });
      i += 1;
    } else if (/^nieczynn/i.test(next)) {
      closed.push(dayName);
      i += 1;
    } else if (DAYS[next.toLowerCase()] || i + 1 >= lines.length || !/\d/.test(next)) {
      unknown.push(dayName);
    } else {
      // Something like "10.00-.18.00": written on the page, but not readable without guessing.
      unknown.push(dayName);
      i += 1;
    }
  }
  if (weekly.length === 0) return null;
  const note = [
    closed.length ? `Nieczynne: ${closed.join(', ')}.` : null,
    unknown.length ? `Godziny nieczytelne lub niepodane: ${unknown.join(', ')}.` : null,
  ].filter(Boolean);
  return { weekly, holidays: null, note: note.length ? note.join(' ') : null };
}

// ---------- GAK: address from the venue page, position from OpenStreetMap ----------

async function syncGak(checkedAt: string): Promise<Place[]> {
  const places: Place[] = [];
  for (const venue of GAK_VENUES) {
    const url = `https://gak.gda.pl/placowki/${venue.slug}/`;
    const address = parseGakAddress(await fetchText(url));
    if (!address) {
      console.warn(`[gak] skipped (no address on the page): ${url}`);
      continue;
    }
    const position = await findOnMap(address);
    places.push({
      id: `gak-${venue.slug}`,
      name: `GAK – ${venue.name}`,
      aliases: [`GAK. ${venue.name}`, `GAK ${venue.name}`, `${venue.name} GAK`],
      category: 'culture',
      tags: ['dom kultury'],
      address,
      district: position?.district ?? null,
      coordinates: position ? { lat: position.lat, lon: position.lon } : null,
      indoor: true,
      openingHours: null,
      price: null,
      accessibility: { ...emptyAccessibility(), notes: null },
      sources: [
        { url, fields: ['address'], checkedAt },
        ...(position ? [{ url: position.sourceUrl, fields: ['coordinates', 'district'], checkedAt }] : []),
      ],
    });
  }
  return places;
}

/** The first "ul. …" line and the postcode line after it, e.g. "ul. Nowiny 2b, 80-020 Gdańsk". */
export function parseGakAddress(html: string): string | null {
  const $ = cheerio.load(html);
  const lines = htmlLines($.html($('main').first()) ?? '');
  const street = lines.findIndex((line) => /^(ul\.|al\.|pl\.)\s/i.test(line));
  const postcode = lines[street + 1];
  if (street < 0 || !postcode || !/^\d{2}-\d{3}\s+Gdańsk$/.test(postcode)) return null;
  return `${lines[street]}, ${postcode}`;
}

/** "ul. Nowiny 2b, 80-020 Gdańsk" → { name: "Nowiny", number: "2b" }. */
export function streetAndNumber(address: string): { name: string; number: string } | null {
  const match = address
    .replace(/^\(tymczasowo\)\s*/i, '')
    .match(/^(?:ul\.|al\.|pl\.)?\s*([\p{L}.\s-]+?)\s+(\d+[a-z]?(?:\/\d+[a-z]?)?)(?:[,\s]|$)/iu);
  return match ? { name: match[1]!.trim(), number: match[2]! } : null;
}

let lastMapRequest = 0;

/**
 * One OpenStreetMap search for the exact building, at most once a second as its usage policy asks.
 * The result is used only when the house number matches, so we never take the middle of a street.
 */
async function findOnMap(address: string) {
  const street = streetAndNumber(address);
  if (!street) {
    console.warn(`[osm] cannot read street and number from: ${address}`);
    return null;
  }
  const wait = lastMapRequest + NOMINATIM_DELAY_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastMapRequest = Date.now();

  const query = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    limit: '1',
    countrycodes: 'pl',
    city: 'Gdańsk',
    street: `${street.number} ${street.name}`,
  });
  const [hit] = JSON.parse(await fetchText(`${NOMINATIM}?${query}`)) as {
    lat: string;
    lon: string;
    osm_type: string;
    osm_id: number;
    address?: Record<string, string>;
  }[];
  const sameBuilding = hit?.address?.house_number?.toLowerCase() === street.number.toLowerCase();
  if (!hit || hit.address?.city !== 'Gdańsk' || !sameBuilding) {
    console.warn(`[osm] no matching building in Gdańsk for: ${address}`);
    return null;
  }
  return {
    lat: Number(hit.lat),
    lon: Number(hit.lon),
    district: hit.address.suburb ?? hit.address.city_district ?? null,
    sourceUrl: `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,
  };
}

if (import.meta.main) await main();
