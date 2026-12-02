import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { placesFileSchema, type Place } from '../../../src/lib/data/schema.ts';
import { churchPlaces, massesFileSchema, MASSES_FILE } from '../sources/masses.ts';

export const DATA_DIR = join(import.meta.dirname, '..', '..', '..', 'data');

/** All places: data/places/*.json plus the churches from the team's Mass schedule file. */
export async function loadPlaces(): Promise<Place[]> {
  const folder = join(DATA_DIR, 'places');
  const files = (await readdir(folder)).filter((name) => name.endsWith('.json')).sort();
  const fromFiles = await Promise.all(
    files.map(async (name) => placesFileSchema.parse(JSON.parse(await readFile(join(folder, name), 'utf8')))),
  );
  const churches = existsSync(MASSES_FILE)
    ? churchPlaces(massesFileSchema.parse(JSON.parse(await readFile(MASSES_FILE, 'utf8'))))
    : [];

  const places = placesFileSchema.parse([...fromFiles.flat(), ...churches]);
  const duplicate = places.find((place, index) => places.findIndex((p) => p.id === place.id) !== index);
  if (duplicate) throw new Error(`Duplicate place ID: ${duplicate.id}`);
  return places;
}
