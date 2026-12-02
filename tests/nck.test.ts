import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { categorize, parseCalendarPage, parseCardDate, parseEventPage } from '../scripts/data/sources/nck.ts';
import { eventSchema, placesFileSchema } from '../src/lib/data/schema.ts';

// Short pages with the same structure as nck.org.pl, written for the tests (not copied content).
const places = placesFileSchema.parse(
  JSON.parse(await readFile(new URL('../data/places/culture.json', import.meta.url), 'utf8')),
);

function eventPage(title: string, tags: string[], fields: string) {
  return `<html><body><article>
    <h1><span class="field--name-title">${title}</span></h1>
    <div class="c-event--full__tags"><ul>${tags.map((tag) => `<li>${tag}</li>`).join('')}</ul></div>
    <div class="c-event--full__desc"><div class="field--name-body">
      <p>${fields}</p><p>Opis wydarzenia, którego nie zapisujemy.</p>
    </div></div>
  </article></body></html>`;
}

const URL_1 = 'https://nck.org.pl/pl/wydarzenie/1001/test';
const FETCHED = '2026-12-02T10:00:00.000Z';

test('reads all facts from an event page', () => {
  const html = eventPage(
    'Salon Poezji &amp; muzyka',
    ['wydarzenia bezpłatne', 'Spotkania'],
    '<strong>Termin:</strong> 20.12.2026, godz. 11:00–12:30<br><strong>Miejsce wydarzenia:</strong> NCK – Ratusz Staromiejski, Sala Mieszczańska<br><strong>Wstęp: </strong>wolny<br><strong>Udogodnienia:</strong> pętla indukcyjna, tłumaczenie PJM<br><strong>Dostępność:</strong> Jan Kowalski',
  );
  const result = parseEventPage(html, URL_1, places, FETCHED);
  assert.ok(result.ok);
  const event = eventSchema.parse(result.event);

  assert.equal(event.id, 'nck-1001');
  assert.equal(event.title, 'Salon Poezji & muzyka');
  assert.equal(event.category, 'talks');
  assert.deepEqual(event.when.sessions, [{ date: '2026-12-20', startTime: '11:00', endTime: '12:30' }]);
  assert.deepEqual(event.where, {
    placeIds: ['nck-ratusz-staromiejski'],
    room: 'Sala Mieszczańska',
    rawText: 'NCK – Ratusz Staromiejski, Sala Mieszczańska',
  });
  assert.equal(event.price.type, 'free');
  assert.equal(event.accessibility.inductionLoop, 'yes');
  assert.equal(event.accessibility.signLanguage, 'yes');
  assert.equal(event.accessibility.wheelchair, null);
  assert.deepEqual(event.sources, [{ sourceId: 'nck', url: URL_1, fetchedAt: FETCHED }]);
});

test('reads fields split into separate paragraphs, but never the description', () => {
  const html = `<html><body>
    <h1><span class="field--name-title">Panel</span></h1>
    <div class="c-event--full__desc"><div class="field--name-body">
      <p><strong>Termin:</strong> 18.12.2026, godz. 18:00-20:00</p>
      <p><strong>Wernisaż:</strong> 17.12.2026, godz. 18:00</p>
      <p><strong>Miejsce wydarzenia:</strong> NCK - Ratusz Staromiejski</p>
      <p><strong>Wstęp:</strong> wolny</p>
      <p>Opis. Miejsce: inne miasto. Wstęp: 500 zł.</p>
    </div></div></body></html>`;
  const result = parseEventPage(html, URL_1, places, FETCHED);
  assert.ok(result.ok);
  assert.deepEqual(result.event.where.placeIds, ['nck-ratusz-staromiejski']);
  assert.equal(result.event.price.type, 'free');
});

test('ends a value at the end of its line', () => {
  const html = eventPage(
    'Panel',
    [],
    '<strong>Termin:</strong> 18.12.2026, godz. 18:00<br><strong>Miejsce wydarzenia:</strong> NCK - Ratusz Staromiejski<br><strong>Udogodnienia:</strong> tłumaczenie PJM, pętla indukcyjna<br>Kolejnym wydarzeniem będzie panel.',
  );
  const result = parseEventPage(html, URL_1, places, FETCHED);
  assert.ok(result.ok);
  assert.equal(result.event.accessibility.rawText, 'tłumaczenie PJM, pętla indukcyjna');
});

test('categorises by NCK tags first, then by fixed title words', () => {
  assert.equal(categorize('Wieczór', ['Koncerty', 'Spotkania']), 'music');
  assert.equal(categorize('bešeda | koncert z dźwiękami jedzenia', ['Bałtyk']), 'music');
  assert.equal(categorize('Finał Festiwalu Filmowego', []), 'film');
  assert.equal(categorize('Jarmarki świąteczne | wykład z cyklu', ['Dziedzictwo kulturowe']), 'talks');
  assert.equal(categorize('Gala Wolontariatu', []), 'community');
  assert.equal(categorize('Spotkanie noworoczne', ['Koncerty']), 'music');
  assert.equal(categorize('Bez pasujących słów', []), 'other');
});

test('never stores the staff name from "Dostępność:" or contact data', () => {
  const html = eventPage(
    'Spotkanie',
    [],
    'Termin: 03.12.2026, godz. 12:00–15:00 Miejsce wydarzenia: NCK – Ratusz Staromiejski Wstęp: wolny, obowiązują zapisy na adres: jan.kowalski@nck.org.pl Dostępność: Jan Kowalski',
  );
  const result = parseEventPage(html, URL_1, places, FETCHED);
  assert.ok(result.ok);
  const stored = JSON.stringify(result.event);
  assert.doesNotMatch(stored, /Kowalski|@/);
  assert.equal(result.event.registration?.required, true);
  assert.equal(result.event.price.type, 'free');
});

test('rejects pages without a date, outside Gdańsk or online', () => {
  const noDate = parseEventPage(eventPage('Seminarium', [], 'Zapraszamy 2 grudnia.'), URL_1, places, FETCHED);
  assert.equal(noDate.ok, false);

  const ustka = parseEventPage(
    eventPage('Wystawa', ['Wystawy'], 'Termin: 4.12.2026 – 24.01.2027 Miejsce wydarzenia: Bałtycka Galeria Sztuki Współczesnej w Ustce'),
    URL_1,
    places,
    FETCHED,
  );
  assert.equal(ustka.ok, false);
  assert.ok(!ustka.ok && /Place not in data\/places/.test(ustka.rejection.reason));
});

test('marks cancelled events', () => {
  const html = eventPage('ODWOŁANE: Koncert', ['Koncerty'], 'Termin: 12.12.2026, godz. 17:00 Miejsce wydarzenia: NCK - Centrum św. Jana Wstęp: bilety 30 zł');
  const result = parseEventPage(html, URL_1, places, FETCHED);
  assert.ok(result.ok);
  assert.equal(result.event.status, 'cancelled');
  assert.equal(result.event.category, 'music');
  assert.deepEqual([result.event.price.min, result.event.price.max], [30, 30]);
});

test('reads calendar cards and their dates', () => {
  const html = `<article class="c-event--teaser"><span class="c-event--teaser__date"> 09-13/12/2026 </span>
    <a href="/pl/wydarzenie/7324/actus">x</a></article>`;
  assert.deepEqual(parseCalendarPage(html), [
    { url: 'https://nck.org.pl/pl/wydarzenie/7324/actus', from: '2026-12-09', to: '2026-12-13' },
  ]);
  assert.deepEqual(parseCardDate('04.12-24.01/2026'), { from: '2026-12-04', to: '2027-01-24' });
  assert.deepEqual(parseCardDate('29/12/2026'), { from: '2026-12-29', to: '2026-12-29' });
  assert.deepEqual(parseCardDate('coś innego'), { from: null, to: null });
});
