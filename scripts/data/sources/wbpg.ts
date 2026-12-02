import * as cheerio from 'cheerio';
import type { Place } from '../../../src/lib/data/schema.ts';
import { buildEvent, findSentence, type BuildResult } from '../lib/event.ts';
import { htmlLines } from '../lib/fields.ts';
import { fetchText } from '../lib/http.ts';
import { cleanText, normalizeSpaces } from '../lib/text.ts';
import { ResultList, type Collector } from './types.ts';

// Wojewódzka i Miejska Biblioteka Publiczna w Gdańsku. The "upcoming events" list is sorted by
// date; each event page has "Filia", "Data wydarzenia" and "Godzina wydarzenia".

const LIST_URL = 'https://wbpg.org.pl/nadchodzace-wydarzenia/';
const MAX_PAGES = 30;
const FREE_SENTENCE =
  /(wstęp|udział|wejście)\p{L}*\s+(jest\s+)?(wolny|bezpłatn\p{L}*)|(zajęcia|warsztaty|spotkani\p{L}*|wydarzeni\p{L}*)\s+(są\s+|jest\s+)?bezpłatn\p{L}*|bezpłatn\p{L}*\s+(zajęcia|warsztaty|spotkani\p{L}*)/iu;
const PAID_SENTENCE = /\d+(?:[.,]\d{1,2})?\s*zł/i;
const REGISTRATION_SENTENCE = /zapis|deklaracj|zgłosz|rezerwac|rejestrac/i;

export interface WbpgCard {
  url: string;
  date: string | null;
}

export const wbpg: Collector = {
  sourceId: 'wbpg',
  async collect({ today, until, places }) {
    const results = new ResultList('wbpg');
    const seen = new Set<string>();

    for (let page = 1; page <= MAX_PAGES; page++) {
      const cards = parseWbpgList(await fetchText(`${LIST_URL}?paged1=${page}&paged2=1`));
      const fresh = cards.filter((card) => !seen.has(card.url));
      if (fresh.length === 0) break;

      for (const card of fresh) {
        seen.add(card.url);
        if (card.date && (card.date < today || card.date > until)) continue;
        results.add(card.url, parseWbpgPage(await fetchText(card.url), card.url, places, new Date().toISOString()));
      }
      // The list is sorted by date, so a page that starts after the month ends the search.
      if (cards.every((card) => card.date && card.date > until)) break;
    }
    return results.result();
  },
};

export function parseWbpgList(html: string): WbpgCard[] {
  const $ = cheerio.load(html);
  return $('.event-box')
    .toArray()
    .flatMap((box) => {
      const url = $(box).find('a[href*="/wydarzenia/"]').first().attr('href');
      if (!url) return [];
      const match = cleanText($(box).text()).match(/(\d{2})\.(\d{2})\.(\d{4})/);
      return [{ url, date: match ? `${match[3]}-${match[2]}-${match[1]}` : null }];
    });
}

export function parseWbpgPage(html: string, url: string, places: Place[], fetchedAt: string): BuildResult {
  const $ = cheerio.load(html);
  const side = $('.content-place-right').first();
  const valueAfter = (label: string) =>
    normalizeSpaces(
      side
        .children('span')
        .filter((_, span) => cleanText($(span).text()) === label)
        .first()
        .next()
        .text(),
    ) || null;

  const date = valueAfter('Data wydarzenia');
  const hour = valueAfter('Godzina wydarzenia');
  // "02/12/2026": a different end date means a multi-day event, saved as a date range.
  const endDate = valueAfter('Data zakończenia wydarzenia')?.replace(/\//g, '.') ?? null;
  const multiDay = Boolean(date && endDate && endDate !== date);
  const branch = normalizeSpaces(side.find('.sidebar-post-filia a').first().text()) || null;
  const description = htmlLines($.html($('.content-place-left').first()) ?? '');

  return buildEvent(
    {
      sourceId: 'wbpg',
      sourceEventId: new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '',
      url,
      title: $('h1').first().text(),
      whenText: !date ? null : multiDay ? `${date} - ${endDate}` : hour ? `${date}, godz. ${hour}` : date,
      placeText: branch,
      // Prices are not a field here, so only explicit sentences in the description count.
      priceText: findSentence(description, PAID_SENTENCE) ?? findSentence(description, FREE_SENTENCE),
      registrationText: findSentence(description, REGISTRATION_SENTENCE),
    },
    places,
    fetchedAt,
    // Library branches named by the source; other cities in the place text are still rejected.
    { allowUnlinked: true },
  );
}
