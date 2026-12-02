import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addYearFromPublication, parseWhen } from '../scripts/data/lib/dates.ts';
import { mergeDuplicates } from '../scripts/data/lib/dedupe.ts';
import { buildEvent } from '../scripts/data/lib/event.ts';
import { parseGakPost } from '../scripts/data/sources/gak.ts';
import { parseGdanskPage } from '../scripts/data/sources/gdansk.ts';
import { parseIkmPage } from '../scripts/data/sources/ikm.ts';
import { parseWbpgList, parseWbpgPage } from '../scripts/data/sources/wbpg.ts';
import { eventSchema, type GdanskEvent } from '../src/lib/data/schema.ts';

// Short pages with the same structure as each source, written for the tests (not copied content).
const FETCHED = '2026-12-02T10:00:00.000Z';
const ok = (result: ReturnType<typeof buildEvent> | null) => {
  assert.ok(result?.ok, JSON.stringify(result));
  return eventSchema.parse(result.event);
};

test('GAK: reads Kiedy, Gdzie and Bilety from a post', () => {
  const event = ok(
    parseGakPost(
      {
        id: 42,
        date: '2026-11-20T10:00:00',
        link: 'https://gak.gda.pl/koncert/',
        title: { rendered: 'Koncert &#8211; Młoda Muzyka' },
        content: {
          rendered:
            '<p>Kiedy: 27 grudnia 2026, godz. 19:00<br>Gdzie: GAK. Dom Sztuki, ul. Stryjewskiego 25, Gdańsk Stogi<br>Dla kogo: bez ograniczeń wiekowych<br>Bilety: 20 zł online, 30 zł na miejscu</p><p>Opis koncertu za 500 zł.</p>',
        },
      },
      [],
      FETCHED,
    ),
  );
  assert.equal(event.id, 'gak-42');
  assert.equal(event.title, 'Koncert – Młoda Muzyka');
  assert.equal(event.category, 'music');
  assert.deepEqual([event.price.min, event.price.max], [20, 30]);
  assert.deepEqual(event.where.placeIds, []);
  assert.equal(event.where.rawText, 'GAK. Dom Sztuki, ul. Stryjewskiego 25, Gdańsk Stogi');
  assert.equal(event.audience, 'bez ograniczeń wiekowych');
});

test('GAK: skips news posts and rejects online events', () => {
  const post = (content: string) => ({
    id: 1,
    date: '2026-11-20T10:00:00',
    link: 'https://gak.gda.pl/x/',
    title: { rendered: 'Warsztaty' },
    content: { rendered: content },
  });
  assert.equal(parseGakPost(post('<p>Zapraszamy do składania wniosków.</p>'), [], FETCHED), null);
  const online = parseGakPost(post('<p>Kiedy: 5 grudnia 2026, godz. 16:00<br>Gdzie: online, Microsoft Teams</p>'), [], FETCHED);
  assert.equal(online?.ok, false);
});

test('gdansk.pl: reads only the first field block', () => {
  const html = `<h1>Mikołajki w ECS</h1>
    <div class="font-size-1 mb-3"><a href="/wydarzenia/warsztaty">Warsztaty</a></div>
    <div class="font-size-1"><div><span>Data:</span> 6 grudnia 2026 r.</div><div><span>Godzina:</span> 11:00</div>
      <div><span>Miejsce:</span> Europejskie Centrum Solidarności</div><div><span>Organizator:</span> ECS</div></div>
    <div class="article-content"><p>Opis wydarzenia, wstęp na warsztaty biletowany.</p><p><span>wstęp | wolny</span></p></div>
    <div class="font-size-1"><div><span>Data:</span> 1 stycznia 2027 r.</div></div>`;
  const event = ok(parseGdanskPage(html, 'https://www.gdansk.pl/wydarzenia/Mikolajki,w,43898', [], FETCHED));
  assert.equal(event.id, 'gdansk-43898');
  assert.equal(event.category, 'workshops');
  assert.deepEqual(event.tags, ['Warsztaty']);
  assert.deepEqual(event.when.sessions, [{ date: '2026-12-06', startTime: '11:00', endTime: null }]);
  assert.equal(event.where.rawText, 'Europejskie Centrum Solidarności');
  assert.equal(event.price.type, 'free');
});

test('IKM: never reads the museum prices from the sidebar', () => {
  const html = `<h1>Pokaz filmu</h1>
    <div class="eventcontent"><div class="placetime-section"><div class="place"><p>Instytut Kultury Miejskiej, Targ Rakowy, Gdańsk, Polska</p></div>
      <div class="time"> 2 grudnia 2026, 18:00</div></div>
      <div class="content-section"><p>Opis filmu.</p><p>Bilety w cenie 15/22 zł (ulgowy/normalny)</p></div></div>
    <div class="section-category"><p>Bilety wstępu: 5 zł ulgowy, 8 zł normalny</p></div>`;
  const event = ok(parseIkmPage(html, 'https://ikm.gda.pl/wydarzenie/pokaz-filmu/', [], FETCHED));
  assert.deepEqual(event.when.sessions, [{ date: '2026-12-02', startTime: '18:00', endTime: null }]);
  assert.deepEqual([event.price.min, event.price.max], [15, 22]);

  const withoutPrice = html.replace('<p>Bilety w cenie 15/22 zł (ulgowy/normalny)</p>', '');
  assert.equal(ok(parseIkmPage(withoutPrice, 'https://ikm.gda.pl/wydarzenie/x/', [], FETCHED)).price.type, 'unknown');
});

const wbpgPage = (end: string, description: string) => `<h1>Baletowe demi-plié</h1>
  <div class="content-place"><div class="content-place-left">${description}</div>
  <div class="content-place-right"><div class="sidebar-post-filia"><span>Filia</span><a href="#">Biblioteka Ratuszowa</a></div>
    <span>Data wydarzenia</span><div class="sidebar-post-date">02.12.2026</div>
    <span>Godzina wydarzenia</span><div class="sidebar-post-hour">11.45</div>
    <span>Data zakończenia wydarzenia</span><div class="sidebar-post-date">${end}</div></div></div>`;

test('WBPG: reads branch, date, free entry and sign-up without the phone number', () => {
  const html = wbpgPage('02/12/2026', '<p>Zajęcia są bezpłatne.</p><p>Prosimy o telefoniczną deklarację udziału: 58 309 41 16.</p>');
  const event = ok(parseWbpgPage(html, 'https://wbpg.org.pl/wydarzenia/balet/', [], FETCHED));
  assert.deepEqual(event.when.sessions, [{ date: '2026-12-02', startTime: '11:45', endTime: null }]);
  assert.equal(event.where.rawText, 'Biblioteka Ratuszowa');
  assert.equal(event.price.type, 'free');
  assert.equal(event.registration?.rawText, 'Prosimy o telefoniczną deklarację udziału: [kontakt na stronie źródła].');
});

test('WBPG: a different end date becomes a date range, and price stays unknown without a sentence', () => {
  const event = ok(parseWbpgPage(wbpgPage('04/12/2026', '<p>Festiwal filmów.</p>'), 'https://wbpg.org.pl/wydarzenia/f/', [], FETCHED));
  assert.deepEqual(event.when.period, { from: '2026-12-02', to: '2026-12-04' });
  assert.deepEqual(event.when.sessions, []);
  assert.equal(event.price.type, 'unknown');
});

test('WBPG: reads list cards', () => {
  const html = '<div class="event-box"><a href="https://wbpg.org.pl/wydarzenia/a/">x</a><div class="meta">02.12.2026 11.45 Tytuł</div></div>';
  assert.deepEqual(parseWbpgList(html), [{ url: 'https://wbpg.org.pl/wydarzenia/a/', date: '2026-12-02' }]);
});

test('"bez zapisów" means no sign-up is needed', () => {
  const build = (priceText: string) =>
    buildEvent(
      { sourceId: 'gak', sourceEventId: 'x', url: 'https://gak.gda.pl/x/', title: 'Warsztaty', whenText: '2 grudnia 2026, godz. 17:00', placeText: 'GAK. Scena Muzyczna, Gdańsk', priceText },
      [],
      FETCHED,
      { allowUnlinked: true },
    );
  assert.deepEqual(ok(build('bezpłatny, bez zapisów')).registration, { required: false, rawText: 'bezpłatny, bez zapisów' });
  assert.equal(ok(build('wolny, obowiązują zapisy')).registration?.required, true);
  assert.equal(ok(build('wolny')).registration, null);
});

test('rejects notices about opening hours', () => {
  const result = buildEvent(
    { sourceId: 'wbpg', sourceEventId: 'x', url: 'https://wbpg.org.pl/x/', title: 'Skrócone godziny działania Biblioteki na Grobli', whenText: '02.12.2026, godz. 12:00', placeText: 'Biblioteka na Grobli' },
    [],
    FETCHED,
    { allowUnlinked: true },
  );
  assert.equal(result.ok, false);
});

test('adds the year from the post date only within 6 months', () => {
  assert.equal(addYearFromPublication('19 grudnia, godz. 17:00', '2026-11-20T10:00:00'), '19 grudnia 2026, godz. 17:00');
  assert.equal(addYearFromPublication('sobota 9 stycznia, godz. 12:00', '2026-12-01T10:00:00'), 'sobota 9 stycznia 2027, godz. 12:00');
  assert.equal(addYearFromPublication('20 grudnia', '2026-12-01T10:00:00'), '20 grudnia 2026');
  // More than 6 months after the post: not guessed.
  assert.equal(addYearFromPublication('19 grudnia, godz. 17:00', '2026-03-01T10:00:00'), '19 grudnia, godz. 17:00');
  // A year in the text is never changed.
  assert.equal(addYearFromPublication('19 grudnia 2027, godz. 17:00', '2026-11-20T10:00:00'), '19 grudnia 2027, godz. 17:00');
});

test('reads more date and time forms', () => {
  const first = parseWhen('sobota 19 grudnia 2026, godz. 17:00');
  assert.ok(first.ok);
  assert.deepEqual(first.sessions, [{ date: '2026-12-19', startTime: '17:00', endTime: null }]);

  const second = parseWhen('8 grudnia 2026 o godz. 17:00');
  assert.ok(second.ok);
  assert.equal(second.sessions[0]?.startTime, '17:00');

  const slots = parseWhen('14 grudnia 2026, godz. 17:30-18:30 oraz 19:00-20:00');
  assert.ok(slots.ok);
  assert.deepEqual(slots.sessions, [
    { date: '2026-12-14', startTime: '17:30', endTime: '18:30' },
    { date: '2026-12-14', startTime: '19:00', endTime: '20:00' },
  ]);

  // A date without a year is not guessed.
  assert.equal(parseWhen('2 grudnia, godz. 17:00').ok, false);
});

const event = (id: string, sourceId: string, title: string, startTime: string | null): GdanskEvent =>
  eventSchema.parse({
    id,
    title,
    category: 'other',
    tags: [],
    when: { sessions: [{ date: '2026-12-05', startTime, endTime: null }], period: null, rawText: 'x' },
    where: { placeIds: [], room: null, rawText: 'x' },
    price: { type: 'unknown', min: null, max: null, currency: 'PLN', rawText: null },
    registration: null,
    audience: null,
    accessibility: {
      wheelchair: null, stepFreeEntrance: null, elevator: null, accessibleToilet: null, babyChanging: null,
      inductionLoop: null, signLanguage: null, audioDescription: null, quietSupport: null, groundFloor: null, rawText: null,
    },
    status: 'unknown',
    sources: [{ sourceId, url: `https://example.com/${id}`, fetchedAt: FETCHED }],
  });

test('merges the same event from two sources, and nothing else', () => {
  const merged = mergeDuplicates([
    event('nck-1', 'nck', 'Finał EUROSHORTS 2026', '18:00'),
    event('gdansk-1', 'gdansk', 'Finał Euroshorts 2026!', '18:00'),
    event('gak-1', 'gak', 'Finał EUROSHORTS 2026', '19:00'),
    event('gak-2', 'gak', 'Inny tytuł', '18:00'),
    event('ikm-1', 'ikm', 'Finał EUROSHORTS 2026', null),
  ]);
  assert.deepEqual(merged.map((e) => e.id), ['nck-1', 'gak-1', 'gak-2', 'ikm-1']);
  assert.deepEqual(merged[0]!.sources.map((s) => s.sourceId), ['nck', 'gdansk']);
});

test('never merges two events from the same source', () => {
  const merged = mergeDuplicates([
    event('wbpg-1', 'wbpg', 'Klub książki', '17:00'),
    event('wbpg-2', 'wbpg', 'Klub książki', '17:00'),
  ]);
  assert.equal(merged.length, 2);
});
