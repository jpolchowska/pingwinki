import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toCsv } from '../scripts/data/lib/csv.ts';
import { lastDayOfMonth, parseWhen, todayInGdansk } from '../scripts/data/lib/dates.ts';
import { matchPlaces } from '../scripts/data/lib/places.ts';
import { parsePrice } from '../scripts/data/lib/price.ts';
import { removeContactData } from '../scripts/data/lib/text.ts';
import type { Place } from '../src/lib/data/schema.ts';
import { emptyAccessibility } from '../src/lib/data/schema.ts';

const session = (date: string, startTime: string | null = null, endTime: string | null = null) => ({
  date,
  startTime,
  endTime,
});

test('reads a single date with hours', () => {
  assert.deepEqual(parseWhen('20.12.2026, godz. 11:00–12:30'), {
    ok: true,
    sessions: [session('2026-12-20', '11:00', '12:30')],
    period: null,
  });
  assert.deepEqual(parseWhen('29 grudnia 2026, godz. 19:00'), {
    ok: true,
    sessions: [session('2026-12-29', '19:00')],
    period: null,
  });
  assert.deepEqual(parseWhen('03.12.2026, godz. 12.00-15.00'), {
    ok: true,
    sessions: [session('2026-12-03', '12:00', '15:00')],
    period: null,
  });
});

test('reads a date without hours and never invents a time', () => {
  assert.deepEqual(parseWhen('6 grudnia 2026'), { ok: true, sessions: [session('2026-12-06')], period: null });
});

test('reads two start times on one day', () => {
  const result = parseWhen('12.12.2026, godz. 18:00 i 20:00');
  assert.ok(result.ok);
  assert.deepEqual(result.sessions, [session('2026-12-12', '18:00'), session('2026-12-12', '20:00')]);
});

test('reads a list of days', () => {
  const result = parseWhen('1, 8 i 15 grudnia 2026, godz. 12:30');
  assert.ok(result.ok);
  assert.deepEqual(result.sessions.map((s) => s.date), ['2026-12-01', '2026-12-08', '2026-12-15']);
});

test('keeps date ranges as a period without made-up daily sessions', () => {
  assert.deepEqual(parseWhen('9-13.12.2026, godz. 18:00 i 20:00'), {
    ok: true,
    sessions: [],
    period: { from: '2026-12-09', to: '2026-12-13' },
  });
  assert.deepEqual(parseWhen('4.12.2026 – 24.01.2027'), {
    ok: true,
    sessions: [],
    period: { from: '2026-12-04', to: '2027-01-24' },
  });
  assert.deepEqual(parseWhen('3 października – 6 grudnia 2026'), {
    ok: true,
    sessions: [],
    period: { from: '2026-10-03', to: '2026-12-06' },
  });
});

test('reports unknown or impossible dates instead of guessing', () => {
  assert.equal(parseWhen('każdy poniedziałek').ok, false);
  assert.equal(parseWhen('31.02.2026, godz. 18:00').ok, false);
  assert.equal(parseWhen('13-9.12.2026').ok, false);
});

test('leaves the end time empty when it is not after the start', () => {
  const result = parseWhen('5.12.2026, godz. 18:00-15:00');
  assert.ok(result.ok);
  assert.deepEqual(result.sessions, [session('2026-12-05', '18:00')]);
  assert.match(result.warning ?? '', /end time left empty/);
});

test('keeps unrecognised hours as "no time" with a warning', () => {
  const result = parseWhen('5.12.2026, godz. po południu');
  assert.ok(result.ok);
  assert.deepEqual(result.sessions, [session('2026-12-05')]);
  assert.match(result.warning ?? '', /Unrecognised hours/);
});

test('uses the Gdańsk date, not UTC', () => {
  assert.equal(todayInGdansk(new Date('2026-12-01T23:30:00Z')), '2026-12-02');
  assert.equal(lastDayOfMonth('2026-12-02'), '2026-12-31');
  assert.equal(lastDayOfMonth('2028-02-10'), '2028-02-29');
});

test('reads prices without the "50 zł is free" bug', () => {
  assert.deepEqual(parsePrice('bilety 50 zł'), { type: 'paid', min: 50, max: 50, currency: 'PLN', rawText: 'bilety 50 zł' });
  assert.deepEqual(parsePrice('bilety 80/100 zł do nabycia online'), {
    type: 'paid', min: 80, max: 100, currency: 'PLN', rawText: 'bilety 80/100 zł do nabycia online',
  });
  assert.equal(parsePrice('49 zł normalny, 25 zł dla studentów').min, 25);
  assert.equal(parsePrice('Bilety: 12,50 zł').max, 12.5);
});

test('reads free entry', () => {
  for (const text of ['wolny', 'wolny. Obowiązują zapisy', 'Bezpłatne bilety', 'za darmo', '0 zł']) {
    assert.equal(parsePrice(text).type, 'free', text);
  }
});

test('does not treat "bilety" alone as paid', () => {
  assert.equal(parsePrice('bilety www.example.com').type, 'unknown');
  assert.equal(parsePrice('zapisy online').type, 'unknown');
  assert.equal(parsePrice(null).type, 'unknown');
});

test('uses source tags only when the text says nothing', () => {
  assert.equal(parsePrice(null, { free: true }).type, 'free');
  assert.equal(parsePrice('bilety 30 zł', { free: true }).type, 'paid');
  const paid = parsePrice(null, { paid: true });
  assert.deepEqual([paid.type, paid.min, paid.max], ['paid', null, null]);
});

test('removes e-mails and phone numbers', () => {
  assert.equal(
    removeContactData('wolny, zapisy: jan.kowalski@nck.org.pl lub +48 696 141 674'),
    'wolny, zapisy: [kontakt na stronie źródła] lub [kontakt na stronie źródła]',
  );
  assert.equal(removeContactData('tel. 58 326 10 10'), 'tel. [kontakt na stronie źródła]');
  assert.equal(removeContactData('bilety 80/100 zł, 20.12.2026, godz. 11:00'), 'bilety 80/100 zł, 20.12.2026, godz. 11:00');
});

const place = (id: string, aliases: string[]): Place => ({
  id,
  name: id,
  aliases,
  category: 'culture',
  tags: [],
  address: null,
  district: null,
  coordinates: null,
  indoor: true,
  openingHours: null,
  price: null,
  accessibility: { ...emptyAccessibility(), notes: null },
  sources: [{ url: 'https://example.com', fields: ['address'], checkedAt: '2026-12-01' }],
});
const places = [place('ratusz', ['Ratusz Staromiejski']), place('jan', ['Centrum św. Jana'])];

test('links places and rooms by alias', () => {
  assert.deepEqual(matchPlaces('NCK – Ratusz Staromiejski , Sala Mieszczańska', places), {
    ok: true,
    placeIds: ['ratusz'],
    room: 'Sala Mieszczańska',
  });
  assert.deepEqual(matchPlaces('NCK - Centrum Św. Jana', places), { ok: true, placeIds: ['jan'], room: null });
  assert.deepEqual(matchPlaces('NCK - Ratusz Staromiejski i NCK - Centrum św. Jana', places), {
    ok: true,
    placeIds: ['ratusz', 'jan'],
    room: null,
  });
});

test('rejects unknown, misspelled and online places', () => {
  assert.equal(matchPlaces('Bałtycka Galeria Sztuki Współczesnej w Ustce', places).ok, false);
  assert.equal(matchPlaces('NCK - Ratusz Satromiejski', places).ok, false);
  assert.equal(matchPlaces('online, Microsoft Teams', places).ok, false);
});

test('writes CSV that Excel can open', () => {
  assert.equal(
    toCsv(['a', 'b', 'c'], [{ a: 'x;y', b: 'say "hi"', c: null }, { a: 1, b: true }]),
    '﻿a;b;c\n"x;y";"say ""hi""";\n1;true;\n',
  );
});

test('matches place names only as whole words', () => {
  const withShortName = [...places, place('ecs', ['ECS'])];
  assert.deepEqual(matchPlaces('Mikołajki w ECS, ogród zimowy', withShortName), { ok: true, placeIds: ['ecs'], room: 'ogród zimowy' });
  const result = matchPlaces('Necs Hall, Gdańsk', withShortName, { allowUnlinked: true });
  assert.ok(result.ok);
  assert.deepEqual(result.placeIds, []);
});
