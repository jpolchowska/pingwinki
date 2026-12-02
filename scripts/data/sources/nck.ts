import * as cheerio from 'cheerio';
import {
  emptyAccessibility,
  type EventCategory,
  type GdanskEvent,
  type Place,
} from '../../../src/lib/data/schema.ts';
import { addDays, isoDate, parseWhen } from '../lib/dates.ts';
import { fetchText } from '../lib/http.ts';
import { matchPlaces } from '../lib/places.ts';
import { parsePrice } from '../lib/price.ts';
import { cleanText, removeContactData } from '../lib/text.ts';
import type { Collector, Rejection } from './types.ts';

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

/** Used only when no tag matches: fixed words in the title. The first match wins. */
const CATEGORY_BY_TITLE: [pattern: RegExp, category: EventCategory][] = [
  [/koncert/i, 'music'],
  [/wystaw/i, 'exhibitions'],
  [/warsztat/i, 'workshops'],
  [/film/i, 'film'],
  [/festiwal/i, 'festivals'],
  [/wykład|panel|spotkani|seminari|debat|rozmow/i, 'talks'],
];

export function categorize(title: string, tags: string[]): EventCategory {
  return (
    CATEGORY_BY_TAG.find(([tag]) => tags.includes(tag))?.[1] ??
    CATEGORY_BY_TITLE.find(([pattern]) => pattern.test(title))?.[1] ??
    'other'
  );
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
    const events: GdanskEvent[] = [];
    const rejected: Rejection[] = [];

    for (const card of relevant) {
      const html = await fetchText(card.url);
      const result = parseEventPage(html, card.url, places, new Date().toISOString());
      if (!result.ok) {
        rejected.push({ sourceId: 'nck', url: card.url, ...result.rejection });
        continue;
      }
      if (result.warning) {
        rejected.push({
          sourceId: 'nck',
          url: card.url,
          level: 'warning',
          title: result.event.title,
          reason: result.warning,
          whenText: result.event.when.rawText,
          placeText: result.event.where.rawText,
        });
      }
      events.push(result.event);
    }

    return { events, rejected, checked: relevant.length };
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

type PageResult =
  | { ok: true; event: GdanskEvent; warning?: string }
  | { ok: false; rejection: Omit<Rejection, 'sourceId' | 'url'> };

export function parseEventPage(html: string, url: string, places: Place[], fetchedAt: string): PageResult {
  const $ = cheerio.load(html);
  const title = cleanText($('h1 .field--name-title').first().text() || $('h1').first().text());
  const tags = $('.c-event--full__tags li')
    .toArray()
    .map((tag) => cleanText($(tag).text()))
    .filter(Boolean);
  const fields = readFields($, $('.c-event--full__desc .field--name-body').first());
  const reject = (reason: string) => ({
    ok: false as const,
    rejection: {
      level: 'rejected' as const,
      title,
      reason,
      whenText: fields.Termin ?? null,
      placeText: fields.place ?? null,
    },
  });

  const id = url.match(/\/wydarzenie\/(\d+)\//)?.[1];
  if (!id || !title) return reject('Missing event ID or title');
  if (!fields.Termin) return reject('No "Termin:" on the page');
  if (!fields.place) return reject('No "Miejsce wydarzenia:" on the page');

  const when = parseWhen(fields.Termin);
  if (!when.ok) return reject(when.reason);

  const where = matchPlaces(fields.place, places);
  if (!where.ok) return reject(where.reason);

  const priceText = fields['Wstęp'] ?? fields.Bilety ?? null;
  const price = parsePrice(priceText, {
    free: tags.includes('wydarzenia bezpłatne'),
    paid: tags.includes('wydarzenia płatne'),
  });
  const registrationText = [fields.Zapisy, priceText].find((text) => text && /zapis|rejestrac/i.test(text));
  const cancelled = /odwołan/i.test([title, fields.Termin, priceText].join(' '));

  const event: GdanskEvent = {
    id: `nck-${id}`,
    title,
    category: categorize(title, tags),
    tags,
    when: { sessions: when.sessions, period: when.period, rawText: fields.Termin },
    where: { placeIds: where.placeIds, room: where.room, rawText: fields.place },
    price: { ...price, rawText: price.rawText && removeContactData(price.rawText) },
    registration: registrationText ? { required: true, rawText: removeContactData(registrationText) } : null,
    audience: fields['Dla kogo'] ? removeContactData(fields['Dla kogo']) : null,
    accessibility: readAccessibility(fields.Udogodnienia),
    status: cancelled ? 'cancelled' : 'unknown',
    sources: [{ sourceId: 'nck', url, fetchedAt }],
  };
  return { ok: true, event, ...(when.warning ? { warning: when.warning } : {}) };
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
      return $(paragraph).text().split('\n').map(cleanText);
    })
    .filter(Boolean)
    .join('\n');
  const matches = [...text.matchAll(LABEL_PATTERN)];
  const fields: Fields = {};
  matches.forEach((match, index) => {
    const label = match[1]!;
    const end = matches[index + 1]?.index ?? text.length;
    const lines = text.slice(match.index! + match[0].length, end).split('\n');
    const value = cleanText(lines.find((line) => line.trim()) ?? '').replace(/[,;]$/, '');
    // "Dostępność:" on NCK pages names a staff member, so it is personal data and never stored.
    if (label === 'Dostępność' || !value || fields[label]) return;
    fields[label] = value;
  });
  fields.place = fields['Miejsce wydarzenia'] ?? fields.Miejsce;
  return fields;
}

function readAccessibility(rawText: string | undefined): GdanskEvent['accessibility'] {
  const accessibility = { ...emptyAccessibility(), rawText: rawText ? removeContactData(rawText) : null };
  if (!rawText) return accessibility;

  const text = rawText.toLowerCase();
  if (/pętl\p{L}* indukcyjn/u.test(text)) accessibility.inductionLoop = 'yes';
  if (/(?<!\p{L})pjm(?!\p{L})|język\p{L}* migow/u.test(text)) accessibility.signLanguage = 'yes';
  if (/(?<!\p{L})parter(?!\p{L})/u.test(text)) accessibility.groundFloor = 'yes';
  if (/audiodeskrypc/u.test(text)) accessibility.audioDescription = 'yes';
  if (/słuchawk\p{L}* wyciszając/u.test(text)) accessibility.quietSupport = 'yes';
  return accessibility;
}
