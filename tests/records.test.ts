import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssistantRecord } from '../src/assistant/backend.js';
import { DEFAULT_PREFERENCES, NEEDS } from '../src/lib/preferences.ts';
import {
  decodeHtml,
  factsForNeed,
  filterEvents,
  formatRecordTime,
  plural,
  recordHref,
  transitRouteUrl,
} from '../src/lib/records.ts';

const event: AssistantRecord = {
  id: 'event-1',
  kind: 'event',
  title: 'Koncert',
  place: 'Gdańsk',
  date: '2026-12-05',
  dayLabel: '5 gru 2026',
  start: '18:00',
  end: '20:00',
  price: 'unknown',
  priceText: 'Cena: brak danych',
  about: '',
  tags: [],
  access: {},
  map: 'Gdańsk',
  sources: [],
};

const need = (id: string) => NEEDS.find((item) => item.id === id)!;

test('decodes HTML entities exactly once', () => {
  assert.equal(decodeHtml('&quot;Rock &amp; Roll&quot;'), '"Rock & Roll"');
  assert.equal(decodeHtml('&amp;lt;'), '&lt;');
});

test('shows the event date and hours', () => {
  assert.equal(formatRecordTime(event, '2026-12-02'), '5 gru 2026 · 18:00–20:00');
  assert.equal(formatRecordTime(event, '2026-12-05'), 'Dziś · 18:00–20:00');
});

test('never invents a missing date or time', () => {
  assert.equal(
    formatRecordTime({ ...event, start: '', end: '' }, '2026-12-02'),
    '5 gru 2026 · godzina do sprawdzenia',
  );
  assert.equal(
    formatRecordTime({ ...event, date: null, dayLabel: null }, '2026-12-02'),
    'Termin: brak danych',
  );
});

test('returns whole accessibility facts, not single words', () => {
  const withToilet = { ...event, access: { toilet: ['Toaleta dostosowana', 'Tak.'] as [string, string] } };
  assert.deepEqual(factsForNeed(withToilet, need('toilet')), [['Toaleta dostosowana', 'Tak.']]);
  assert.deepEqual(factsForNeed(event, need('toilet')), []);
});

test('filters by time and price without guessing', () => {
  const free = { ...event, id: 'free', price: 'free' as const, start: '17:00' };
  const noTime = { ...event, id: 'no-time', start: '' };
  const place = { ...event, id: 'place', kind: 'place' as const };
  const all = [event, free, noTime, place];

  assert.deepEqual(filterEvents(all, DEFAULT_PREFERENCES).map((r) => r.id), ['event-1', 'free', 'no-time']);
  assert.deepEqual(filterEvents(all, { ...DEFAULT_PREFERENCES, until: '18' }).map((r) => r.id), ['free']);
  assert.deepEqual(filterEvents(all, { ...DEFAULT_PREFERENCES, free: true }).map((r) => r.id), ['free']);
});

test('uses Polish plural forms', () => {
  assert.equal(plural(1, 'wydarzenie', 'wydarzenia', 'wydarzeń'), '1 wydarzenie');
  assert.equal(plural(3, 'wydarzenie', 'wydarzenia', 'wydarzeń'), '3 wydarzenia');
  assert.equal(plural(12, 'wydarzenie', 'wydarzenia', 'wydarzeń'), '12 wydarzeń');
  assert.equal(plural(22, 'wydarzenie', 'wydarzenia', 'wydarzeń'), '22 wydarzenia');
  assert.equal(plural(112, 'wydarzenie', 'wydarzenia', 'wydarzeń'), '112 wydarzeń');
});

test('builds safe links for IDs with special characters', () => {
  assert.equal(recordHref({ ...event, id: 'trojmiasto:a/b' }), '/events/trojmiasto%3Aa%2Fb');
  assert.equal(recordHref({ ...event, kind: 'place', id: 'place:ecs' }, 'location'), '/places/place%3Aecs/location');
});

test('route goes to the known position, from the agent start point if set', () => {
  const placed = { ...event, latitude: 54.35, longitude: 18.65 };
  const url = new URL(transitRouteUrl(placed, { lat: 54.4, lon: 18.6 }));
  assert.equal(url.searchParams.get('destination'), '54.35,18.65');
  assert.equal(url.searchParams.get('origin'), '54.4,18.6');
  assert.equal(new URL(transitRouteUrl(event)).searchParams.get('destination'), 'Gdańsk');
  assert.equal(new URL(transitRouteUrl(event)).searchParams.get('origin'), null);
});
