import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { isoInWarsaw, toAppData } from '../scripts/data/export-app.ts';
import { eventSchema, placesFileSchema, type GdanskEvent } from '../src/lib/data/schema.ts';

const places = placesFileSchema.parse(
  JSON.parse(await readFile(new URL('../data/places/culture.json', import.meta.url), 'utf8')),
);

const base = {
  id: 'nck-1',
  title: 'Koncert',
  category: 'music',
  tags: [],
  when: { sessions: [{ date: '2026-12-20', startTime: '11:00', endTime: '12:30' }], period: null, rawText: 'x' },
  where: { placeIds: ['nck-ratusz-staromiejski'], room: 'Sala Mieszczańska', rawText: 'NCK – Ratusz Staromiejski' },
  price: { type: 'free', min: 0, max: 0, currency: 'PLN', rawText: 'wolny' },
  registration: null,
  audience: null,
  accessibility: {
    wheelchair: null, stepFreeEntrance: null, elevator: null, accessibleToilet: null, babyChanging: null,
    inductionLoop: 'yes', signLanguage: null, audioDescription: null, quietSupport: null, groundFloor: null,
    rawText: 'pętla indukcyjna',
  },
  status: 'unknown',
  sources: [{ sourceId: 'nck', url: 'https://nck.org.pl/pl/wydarzenie/1/x', fetchedAt: '2026-12-02T10:00:00.000Z' }],
};
const make = (changes: Record<string, unknown>): GdanskEvent => eventSchema.parse({ ...base, ...changes });

test('converts an event with the place, price and Gdańsk time', () => {
  const { events } = toAppData([make({})], places);
  const record = events.events[0]!;
  assert.equal(record.startTime, '2026-12-20T11:00:00+01:00');
  assert.equal(record.endTime, '2026-12-20T12:30:00+01:00');
  assert.equal(record.venueId, 'nck-ratusz-staromiejski');
  assert.equal(record.latitude, 54.3539639);
  assert.equal(record.pricePLN, 0);
  assert.equal(record.category, 'muzyka');
  assert.equal(record.accessibility.accessibilityNotes, 'Udogodnienia: pętla indukcyjna');
  assert.match(record.description ?? '', /Sala: Sala Mieszczańska/);
});

test('keeps an unknown hour as "date only" without an end time', () => {
  const event = make({ when: { sessions: [{ date: '2026-12-20', startTime: null, endTime: null }], period: null, rawText: 'x' } });
  const record = toAppData([event], places).events.events[0]!;
  assert.equal(record.startTime, '2026-12-20T00:00:00+01:00');
  assert.equal(record.endTime, null);
});

test('never rounds a price range', () => {
  const event = make({ price: { type: 'paid', min: 80, max: 100, currency: 'PLN', rawText: 'bilety 80/100 zł' } });
  const record = toAppData([event], places).events.events[0]!;
  assert.equal(record.pricePLN, null);
  assert.match(record.description ?? '', /Cena według źródła: bilety 80\/100 zł/);
  const single = make({ price: { type: 'paid', min: 30, max: 30, currency: 'PLN', rawText: '30 zł' } });
  assert.equal(toAppData([single], places).events.events[0]!.pricePLN, 30);
});

test('skips events with only a date range and cancelled events', () => {
  const periodOnly = make({ id: 'nck-2', when: { sessions: [], period: { from: '2026-12-09', to: '2026-12-13' }, rawText: 'x' } });
  const cancelled = make({ id: 'nck-3', status: 'cancelled' });
  const { events, summary } = toAppData([periodOnly, cancelled, make({})], places);
  assert.deepEqual(events.events.map((e) => e.id), ['nck-1']);
  assert.deepEqual(summary, { appEvents: 1, skippedPeriodOnly: 1, skippedCancelled: 1, skippedRegular: 0 });
});

test('gives every session its own unique ID', () => {
  const event = make({
    when: {
      sessions: [
        { date: '2026-12-12', startTime: '18:00', endTime: null },
        { date: '2026-12-12', startTime: '20:00', endTime: null },
      ],
      period: null,
      rawText: 'x',
    },
  });
  assert.deepEqual(toAppData([event], places).events.events.map((e) => e.id), [
    'nck-1-2026-12-12-1800',
    'nck-1-2026-12-12-2000',
  ]);
});

test('an unlinked place has no position and keeps the source text', () => {
  const event = make({ where: { placeIds: [], room: null, rawText: 'GAK. Dom Sztuki, ul. Stryjewskiego 25, Gdańsk' } });
  const record = toAppData([event], places).events.events[0]!;
  assert.equal(record.venueId, null);
  assert.equal(record.latitude, null);
  // The app builds "Wyznacz trasę" from the address, so it must be the source's place, not the title.
  assert.equal(record.venue, null);
  assert.equal(record.address, 'GAK. Dom Sztuki, ul. Stryjewskiego 25, Gdańsk');
  assert.equal(record.indoor, null);
});

test('uses the summer offset in Gdańsk too', () => {
  assert.equal(isoInWarsaw('2027-07-01', '18:00'), '2027-07-01T18:00:00+02:00');
  assert.equal(isoInWarsaw('2026-12-01', '18:00'), '2026-12-01T18:00:00+01:00');
});

test('shows regular Masses in the church description, not as events', () => {
  const church = {
    ...places[0]!,
    id: 'kosciol',
    category: 'churches' as const,
    openingHours: null,
    regularSchedule: { text: 'Stały rozkład mszy: nd 10:00.' },
  };
  const mass = make({ id: 'parafie-kosciol', sources: [{ sourceId: 'parafie', url: 'https://example.com', fetchedAt: '2026-12-02T00:00:00+01:00' }] });
  const { events, places: appPlaces, summary } = toAppData([mass, make({})], [church]);
  assert.deepEqual(events.events.map((e) => e.id), ['nck-1']);
  assert.equal(summary.skippedRegular, 1);
  assert.match(appPlaces.places[0]!.description ?? '', /^Stały rozkład mszy: nd 10:00./);
  assert.equal(appPlaces.places[0]!.category, 'kosciol');
});
