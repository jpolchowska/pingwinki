import * as cheerio from 'cheerio';
import type { Place } from '../../../src/lib/data/schema.ts';
import { buildEvent, type BuildResult } from '../lib/event.ts';
import { htmlLines } from '../lib/fields.ts';
import { fetchText } from '../lib/http.ts';
import { normalizeSpaces } from '../lib/text.ts';
import { ResultList, type Collector } from './types.ts';

// Instytut Kultury Miejskiej. Place and time are in ".placetime-section". The price is read
// only from the event text: every page also has the museum's own ticket prices in a sidebar.

const LIST_URL = 'https://ikm.gda.pl/kalendarium/';
const EVENT_LINK = /https:\/\/ikm\.gda\.pl\/wydarzenie\/[^"'\s<>#?]+/g;

export const ikm: Collector = {
  sourceId: 'ikm',
  async collect({ places }) {
    const list = await fetchText(LIST_URL);
    const links = [...new Set([...list.matchAll(EVENT_LINK)].map((m) => m[0]))];
    const results = new ResultList('ikm');

    for (const url of links) {
      results.add(url, parseIkmPage(await fetchText(url), url, places, new Date().toISOString()));
    }
    return results.result();
  },
};

export function parseIkmPage(html: string, url: string, places: Place[], fetchedAt: string): BuildResult {
  const $ = cheerio.load(html);
  const section = $('.placetime-section').first();
  // "2 grudnia 2026, 18:00" → "2 grudnia 2026, godz. 18:00"
  const time = normalizeSpaces(section.find('.time').first().text()).replace(/,\s*(\d{1,2}[:.]\d{2})/, ', godz. $1');
  const lines = htmlLines($.html($('.eventcontent .content-section').first()) ?? '');
  const priceLine = lines.find((line) => /^(bilety|wstęp|cena)\b/i.test(line));

  return buildEvent(
    {
      sourceId: 'ikm',
      sourceEventId: new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '',
      url,
      title: $('h1').first().text(),
      whenText: time || null,
      placeText: normalizeSpaces(section.find('.place').first().text()) || null,
      priceText: priceLine,
    },
    places,
    fetchedAt,
    // IKM is Gdańsk's city culture institution; other cities in the place text are still rejected.
    { allowUnlinked: true },
  );
}
