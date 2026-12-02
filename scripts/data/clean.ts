// Removes data for months that have ended: data/events/YYYY-MM.json and data/exports/events-YYYY-MM.csv.
// Run: npm run data:clean  (after npm run data:update)

import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { todayInGdansk } from './lib/dates.ts';
import { DATA_DIR } from './lib/load.ts';

/** File names of months before `month` (YYYY-MM), for example "2026-11.json" or "events-2026-11.csv". */
export function pastMonthFiles(fileNames: string[], month: string): string[] {
  return fileNames.filter((name) => {
    const found = /^(?:events-)?(\d{4}-\d{2})\.(?:json|csv)$/.exec(name);
    return found !== null && found[1]! < month;
  });
}

async function main() {
  const month = todayInGdansk().slice(0, 7);
  const eventsDir = join(DATA_DIR, 'events');
  const exportsDir = join(DATA_DIR, 'exports');

  // Without this month's data the old month is all the app has, so keep it.
  if (!existsSync(join(eventsDir, `${month}.json`))) {
    console.error(`No data/events/${month}.json yet. Run npm run data:update first. Nothing removed.`);
    process.exitCode = 1;
    return;
  }

  for (const dir of [eventsDir, exportsDir]) {
    for (const name of pastMonthFiles(await readdir(dir), month)) {
      await rm(join(dir, name));
      console.log(`Removed ${join(dir === eventsDir ? 'data/events' : 'data/exports', name)}`);
    }
  }
}

if (import.meta.main) await main();
