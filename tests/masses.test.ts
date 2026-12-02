import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  churchPlaces,
  isAdvent,
  massEvents,
  massesFileSchema,
  massesOn,
  MASSES_FILE,
} from '../scripts/data/sources/masses.ts';
import { eventSchema, placeSchema } from '../src/lib/data/schema.ts';

const weekdays = (times: string[]) => ({ MO: times, TU: times, WE: times, TH: times, FR: times, SA: times });
const church = (exceptions: unknown[], sunday = ['10:00']) =>
  massesFileSchema.parse({
    verificationDate: '2026-12-02',
    timezone: 'Europe/Warsaw',
    churches: [
      {
        id: 'test-church',
        name: 'Kościół testowy',
        address: { street: 'ul. Testowa 1', city: 'Gdańsk' },
        district: 'Śródmieście',
        coordinates: { latitude: 54.35, longitude: 18.65 },
        weeklyMassTimes: { ...weekdays(['07:00', '18:00']), SU: sunday },
        exceptions,
        sourceUrls: { schedule: 'https://example.com/msze' },
        verificationStatus: 'verified',
        recommendationEligible: true,
      },
    ],
  }).churches[0]!;

test('knows when Advent is', () => {
  assert.equal(isAdvent('2026-11-28'), false);
  assert.equal(isAdvent('2026-11-29'), true);
  assert.equal(isAdvent('2026-12-24'), true);
  assert.equal(isAdvent('2026-12-25'), false);
  assert.equal(isAdvent('2027-11-28'), true);
});

test('uses the weekly plan', () => {
  assert.deepEqual(massesOn(church([]), '2026-12-07'), [
    { time: '07:00', label: null },
    { time: '18:00', label: null },
  ]);
  assert.deepEqual(massesOn(church([]), '2026-12-06'), [{ time: '10:00', label: null }]);
});

test('labels roraty in Advent and moves times as the file says', () => {
  const c = church([
    { label: 'Roraty 2026', when: { liturgicalSeason: 'Adwent' }, days: ['MO'], addTimes: ['06:30'], removeTimes: ['07:00'] },
  ]);
  assert.deepEqual(massesOn(c, '2026-12-07'), [
    { time: '06:30', label: 'roraty' },
    { time: '18:00', label: null },
  ]);
  assert.deepEqual(massesOn(c, '2027-01-04').map((m) => m.time), ['07:00', '18:00']);
});

test('adds the first Saturday Mass only on the first Saturday', () => {
  const c = church([
    { label: 'Pierwsza sobota miesiąca', when: { dayOfMonthFrom: 1, dayOfMonthThrough: 7 }, days: ['SA'], addTimes: ['08:00'] },
  ]);
  assert.deepEqual(massesOn(c, '2026-12-05').map((m) => m.time), ['07:00', '08:00', '18:00']);
  assert.deepEqual(massesOn(c, '2026-12-12').map((m) => m.time), ['07:00', '18:00']);
});

test('publishes only the listed times during a retreat', () => {
  const c = church([
    { label: 'Rekolekcje adwentowe 2026', when: { dateFrom: '2026-12-07', dateThrough: '2026-12-09' }, days: ['MO', 'TU', 'WE'], publishOnlyTimes: ['09:00', '18:00'] },
  ]);
  assert.deepEqual(massesOn(c, '2026-12-08'), [
    { time: '09:00', label: 'rekolekcje adwentowe' },
    { time: '18:00', label: 'rekolekcje adwentowe' },
  ]);
});

test('leaves out hours that an undated exception could change', () => {
  const c = church([
    { label: 'Wizyty duszpasterskie', when: { season: 'okres kolędowy' }, days: ['MO'], addTimes: ['15:00'], removeTimes: ['18:00'] },
  ]);
  assert.deepEqual(massesOn(c, '2026-12-07').map((m) => m.time), ['07:00']);
});

test('skips 24, 25, 26 and 31 December and groups Masses by kind', () => {
  const file = massesFileSchema.parse({
    verificationDate: '2026-12-02',
    timezone: 'Europe/Warsaw',
    churches: [church([{ label: 'Roraty', when: { liturgicalSeason: 'Adwent' }, days: ['MO'], observanceAt: ['07:00'] }])],
  });
  const events = massEvents(file, '2026-12-21', '2026-12-31')
    .map((event) => eventSchema.parse(event))
    .sort((a, b) => a.id.localeCompare(b.id));
  const dates = new Set(events.flatMap((event) => event.when.sessions.map((s) => s.date)));
  for (const skipped of ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31']) assert.ok(!dates.has(skipped), skipped);
  assert.deepEqual(events.map((event) => event.id), ['parafie-test-church', 'parafie-test-church-roraty']);
  assert.equal(events[1]!.title, 'Msza św. – roraty – Kościół testowy');
  assert.deepEqual(events[1]!.when.sessions, [{ date: '2026-12-21', startTime: '07:00', endTime: null }]);
  assert.equal(events[0]!.price.type, 'unknown');
});

test('the team file is valid and gives places with sources', async () => {
  const file = massesFileSchema.parse(JSON.parse(await readFile(MASSES_FILE, 'utf8')));
  const places = churchPlaces(file).map((place) => placeSchema.parse(place));
  assert.ok(places.length > 0);
  assert.ok(places.every((place) => place.coordinates && place.sources.length > 0));
});
