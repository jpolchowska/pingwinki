import * as cheerio from 'cheerio';
import type { EventCategory, Place } from '../../../src/lib/data/schema.ts';
import { categoryFromTitle } from '../lib/categories.ts';
import { addDays, isoDate } from '../lib/dates.ts';
import { buildEvent, type BuildResult } from '../lib/event.ts';
import { fetchText } from '../lib/http.ts';
import { cleanText, normalizeSpaces } from '../lib/text.ts';
import { ResultList, type Collector } from './types.ts';

const BASE_URL = 'https://nck.org.pl';
const CALENDAR_URL = `${BASE_URL}/pl/kalendarium`;
const MAX_PAGES = 20;
/** The calendar is sorted by start date, newest first. Older pages can still hold long exhibitions. */
const LOOKBACK_DAYS = 365;

/** NCK's own tags, mapped to our categories. The first match in this order wins. */
const CATEGORY_BY_TAG: [tag: string, category: EventCategory][] = [
  ['Dla dzieci', 'family'],
  ['Koncerty', 'music'],
  ['Wystawy', 'exhibitions'],
  ['Warsztaty', 'workshops'],
  ['Festiwal', 'festivals'],
  ['Literatura', 'literature'],
  ['oprowadzanie', 'tours'],
  ['Wykład', 'talks'],
  ['Spotkania', 'talks'],
  ['Konferencje', 'talks'],
  ['Edukacja', 'education'],
];

/** NCK tags first; when none matches, the shared fixed title words. */
export function categorize(title: string, tags: string[]): EventCategory {
  return CATEGORY_BY_TAG.find(([tag]) => tags.includes(tag))?.[1] ?? categoryFromTitle(title);
}

const LABELS = [
  'Termin',
  'Wernisaż',
  'Miejsce wydarzenia',
  'Miejsce',
  'Wstęp',
  'Bilety',
  'Udogodnienia',
  'Dla kogo',
  'Zapisy',
  'Cykl',
  'Dostępność',
  'Organizator',
  'Organizatorzy',
];
const LABEL_PATTERN = new RegExp(`(${LABELS.join('|')})\\s*\\??\\s*:`, 'g');

export interface CalendarCard {
  url: string;
  /** Start and end from the card, used only to decide which pages to open. */
  from: string | null;
  to: string | null;
}

export const nck: Collector = {
  sourceId: 'nck',
  async collect({ today, places }) {
    const cards = await readCalendar(today);
    // Cards without a readable date are opened too: the event page decides.
    const relevant = cards.filter((card) => !card.to || card.to >= today);
    const results = new ResultList('nck');

    for (const card of relevant) {
      const html = await fetchText(card.url);
      results.add(card.url, parseEventPage(html, card.url, places, new Date().toISOString()));
    }
    return results.result();
  },
};

async function readCalendar(today: string): Promise<CalendarCard[]> {
  const cards: CalendarCard[] = [];
  const oldest = addDays(today, -LOOKBACK_DAYS);

  for (let page = 0; page < MAX_PAGES; page++) {
    const pageCards = parseCalendarPage(await fetchText(`${CALENDAR_URL}?page=${page}`));
    if (pageCards.length === 0) break;
    cards.push(...pageCards);
    if (pageCards.every((card) => card.from !== null && card.from < oldest)) break;
  }
  return [...new Map(cards.map((card) => [card.url, card])).values()];
}

export function parseCalendarPage(html: string): CalendarCard[] {
  const $ = cheerio.load(html);
  return $('article.c-event--teaser')
    .toArray()
    .flatMap((card) => {
      const href = $(card).find('a[href^="/pl/wydarzenie/"]').first().attr('href');
      if (!href) return [];
      const { from, to } = parseCardDate($(card).find('.c-event--teaser__date').text());
      return [{ url: new URL(href, BASE_URL).href, from, to }];
    });
}

/** Card dates: "29/12/2026", "09-13/12/2026" or "04.12-24.01/2026". */
export function parseCardDate(raw: string): { from: string | null; to: string | null } {
  const text = cleanText(raw);
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    const date = isoDate(+m[3]!, +m[2]!, +m[1]!);
    return { from: date, to: date };
  }
  if ((m = text.match(/^(\d{1,2})-(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    return { from: isoDate(+m[4]!, +m[3]!, +m[1]!), to: isoDate(+m[4]!, +m[3]!, +m[2]!) };
  }
  if ((m = text.match(/^(\d{1,2})\.(\d{1,2})-(\d{1,2})\.(\d{1,2})\/(\d{4})$/))) {
    const year = +m[5]!;
    const endYear = +m[4]! < +m[2]! ? year + 1 : year;
    return { from: isoDate(year, +m[2]!, +m[1]!), to: isoDate(endYear, +m[4]!, +m[3]!) };
  }
  return { from: null, to: null };
}

export function parseEventPage(html: string, url: string, places: Place[], fetchedAt: string): BuildResult {
  const $ = cheerio.load(html);
  const tags = $('.c-event--full__tags li')
    .toArray()
    .map((tag) => normalizeSpaces($(tag).text()))
    .filter(Boolean);
  const title = normalizeSpaces($('h1 .field--name-title').first().text() || $('h1').first().text());
  const fields = readFields($, $('.c-event--full__desc .field--name-body').first());

  return buildEvent(
    {
      sourceId: 'nck',
      sourceEventId: url.match(/\/wydarzenie\/(\d+)\//)?.[1] ?? '',
      url,
      title,
      tags,
      category: categorize(title, tags),
      whenText: fields.Termin,
      placeText: fields.place,
      priceText: fields['Wstęp'] ?? fields.Bilety,
      priceTags: { free: tags.includes('wydarzenia bezpłatne'), paid: tags.includes('wydarzenia płatne') },
      registrationText: fields.Zapisy,
      audience: fields['Dla kogo'],
      accessibilityText: fields.Udogodnienia,
    },
    places,
    fetchedAt,
  );
}

type Fields = Partial<Record<string, string>> & { place?: string };

/**
 * Reads "Label: value" pairs. They start in the paragraph with "Termin:" and may continue in the
 * next paragraphs, but only in those that begin with a known label, so the description is never read.
 */
function readFields($: cheerio.CheerioAPI, body: ReturnType<cheerio.CheerioAPI>): Fields {
  const paragraphs = body.find('p').toArray();
  const start = paragraphs.findIndex((p) => /Termin\s*:/.test($(p).text()));
  if (start < 0) return {};

  const startsWithLabel = new RegExp(`^\\s*(${LABELS.join('|')})\\s*\\??\\s*:`);
  const block = [paragraphs[start]!];
  for (const paragraph of paragraphs.slice(start + 1)) {
    if (!startsWithLabel.test(cleanText($(paragraph).text()))) break;
    block.push(paragraph);
  }

  // Keep line breaks: a value ends at the end of its line, so description text after it is ignored.
  const text = block
    .flatMap((paragraph) => {
      $(paragraph).find('br').replaceWith('\n');
      return $(paragraph).text().split('\n').map(normalizeSpaces);
    })
    .filter(Boolean)
    .join('\n');
  const matches = [...text.matchAll(LABEL_PATTERN)];
  const fields: Fields = {};
  matches.forEach((match, index) => {
    const label = match[1]!;
    const end = matches[index + 1]?.index ?? text.length;
    const lines = text.slice(match.index! + match[0].length, end).split('\n');
    const value = normalizeSpaces(lines.find((line) => line.trim()) ?? '').replace(/[,;]$/, '');
    // "Dostępność:" on NCK pages names a staff member, so it is personal data and never stored.
    if (label === 'Dostępność' || !value || fields[label]) return;
    fields[label] = value;
  });
  fields.place = fields['Miejsce wydarzenia'] ?? fields.Miejsce;
  return fields;
}
