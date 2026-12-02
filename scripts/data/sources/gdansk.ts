import * as cheerio from 'cheerio';
import type { EventCategory, Place } from '../../../src/lib/data/schema.ts';
import { buildEvent, type BuildResult } from '../lib/event.ts';
import { htmlLines } from '../lib/fields.ts';
import { fetchText } from '../lib/http.ts';
import { cleanText, normalizeSpaces } from '../lib/text.ts';
import { ResultList, type Collector } from './types.ts';

// gdansk.pl: the city's event calendar. Each event page has a block with
// "Data:", "Godzina:", "Miejsce:" and often a "wstęp | wolny" line in the article.

const LIST_URL = 'https://www.gdansk.pl/wydarzenia';

/** gdansk.pl's own categories. Others fall back to the fixed title words. */
const CATEGORY_BY_CITY_TAG: Record<string, EventCategory> = {
  Koncerty: 'music',
  Wystawy: 'exhibitions',
  Spektakle: 'theatre',
  Teatr: 'theatre',
  Warsztaty: 'workshops',
  'Dla dzieci': 'family',
  Sport: 'sport',
  Festiwale: 'festivals',
  Film: 'film',
  Kino: 'film',
  Spotkania: 'talks',
  Wykłady: 'talks',
};
const EVENT_LINK = /https:\/\/www\.gdansk\.pl\/wydarzenia\/[^"'\s<>]+?,w,(\d+)/g;

export const gdansk: Collector = {
  sourceId: 'gdansk',
  async collect({ places }) {
    const list = await fetchText(LIST_URL);
    const links = [...new Map([...list.matchAll(EVENT_LINK)].map((m) => [m[1]!, m[0]])).values()];
    const results = new ResultList('gdansk');

    for (const url of links) {
      results.add(url, parseGdanskPage(await fetchText(url), url, places, new Date().toISOString()));
    }
    return results.result();
  },
};

export function parseGdanskPage(html: string, url: string, places: Place[], fetchedAt: string): BuildResult {
  const $ = cheerio.load(html);
  const blocks = $('.font-size-1');
  // The first block holds the city's category link, e.g. "Koncerty".
  const cityCategory = normalizeSpaces(blocks.first().children('a').first().text()) || null;
  // Only the first block with "Data:": later blocks list OTHER events of the same organiser.
  const fields: Record<string, string> = {};
  blocks
    .filter((_, block) => /Data\s*:/.test($(block).text()))
    .first()
    .children('div')
    .each((_, row) => {
      const label = cleanText($(row).children('span').first().text()).replace(/:$/, '');
      const valueOnly = $(row).clone();
      valueOnly.children('span').first().remove();
      const value = normalizeSpaces(valueOnly.text());
      if (label && value && !(label in fields)) fields[label] = value;
    });

  const date = fields.Data;
  const time = fields.Godzina;
  const articleLines = htmlLines($.html($('.article-content').first()) ?? '');
  // "wstęp | wolny" or "bilety: 30 zł" at the start of a line; never a sentence in the description.
  const priceLine = articleLines.find((line) => /^(wstęp|bilety|cena)\s*[|:]/i.test(line));

  return buildEvent(
    {
      sourceId: 'gdansk',
      sourceEventId: url.match(/,w,(\d+)/)?.[1] ?? '',
      url,
      title: $('h1').first().text(),
      tags: cityCategory ? [cityCategory] : [],
      ...(cityCategory && CATEGORY_BY_CITY_TAG[cityCategory]
        ? { category: CATEGORY_BY_CITY_TAG[cityCategory] }
        : {}),
      whenText: date ? (time ? `${date}, godz. ${time}` : date) : null,
      placeText: fields.Miejsce,
      priceText: priceLine?.replace(/\s*\|\s*/, ': '),
    },
    places,
    fetchedAt,
    // The city's own calendar of events in Gdańsk; other cities in the place text are still rejected.
    { allowUnlinked: true },
  );
}
