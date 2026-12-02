import type { EventCategory, GdanskEvent, Place } from '../../../src/lib/data/schema.ts';
import type { Rejection } from '../sources/types.ts';
import { parseAccessibility } from './accessibility.ts';
import { categoryFromTitle } from './categories.ts';
import { parseWhen } from './dates.ts';
import { matchPlaces, type MatchOptions } from './places.ts';
import { parsePrice } from './price.ts';
import { normalizeSpaces, removeContactData } from './text.ts';

/** Facts read from one event page, exactly as the source gives them. */
export interface EventInput {
  sourceId: string;
  /** Stable ID within the source, e.g. the number in the URL. */
  sourceEventId: string;
  url: string;
  title: string;
  tags?: string[];
  /** A category from the source's own tags; otherwise fixed title words decide. */
  category?: EventCategory;
  whenText?: string | null;
  placeText?: string | null;
  priceText?: string | null;
  priceTags?: { free?: boolean; paid?: boolean };
  registrationText?: string | null;
  audience?: string | null;
  accessibilityText?: string | null;
}

export type BuildResult =
  | { ok: true; event: GdanskEvent; warning?: string }
  | { ok: false; rejection: Omit<Rejection, 'sourceId' | 'url'> };

const REGISTRATION = /zapis|rejestrac|deklaracj|zgłosze|rezerwac/i;
/** "bez zapisów", "zapisy nie są wymagane": the text mentions sign-up only to say it is not needed. */
const NO_REGISTRATION =
  /bez (wcześniejsz\p{L}* )?(zapis|rejestrac|rezerwac)|zapisy nie (są )?(wymagane|obowiązują)|nie obowiązują zapisy|nie trzeba się zapisywać/iu;
/** Announcements about opening hours or closures are published like events, but are not events. */
const NOTICE = /skrócon\p{L}* godzin|godzin\p{L}* (otwarcia|pracy|działania)|nieczynn|przerwa (techniczna|w pracy)/iu;

/** Builds and checks an event with the same rules for every source. */
export function buildEvent(
  input: EventInput,
  places: Place[],
  fetchedAt: string,
  matchOptions: MatchOptions = {},
): BuildResult {
  // Stored text keeps the source's characters; parsers clean their own copy.
  const title = normalizeSpaces(input.title);
  const whenText = input.whenText ? normalizeSpaces(input.whenText) : null;
  const placeText = input.placeText ? normalizeSpaces(input.placeText) : null;
  const priceText = input.priceText ? normalizeSpaces(input.priceText) : null;
  const reject = (reason: string): BuildResult => ({
    ok: false,
    rejection: { level: 'rejected', title, reason, whenText, placeText },
  });

  if (!title) return reject('Missing title');
  if (NOTICE.test(title)) return reject('Notice about opening hours, not an event');
  if (!whenText) return reject('No date on the page');
  if (!placeText) return reject('No place on the page');

  const when = parseWhen(whenText);
  if (!when.ok) return reject(when.reason);

  const where = matchPlaces(placeText, places, matchOptions);
  if (!where.ok) return reject(where.reason);

  const parsedPrice = parsePrice(priceText, input.priceTags);
  // Keep the source wording; a price taken from a tag has no text of its own.
  const price = { ...parsedPrice, rawText: priceText ?? parsedPrice.rawText };
  const registrationText = [input.registrationText, priceText].find(
    (text): text is string => Boolean(text && REGISTRATION.test(text)),
  );
  const cancelled = /odwołan/i.test([title, whenText, priceText].join(' '));

  const event: GdanskEvent = {
    id: `${input.sourceId}-${input.sourceEventId}`.toLowerCase(),
    title,
    category: input.category ?? categoryFromTitle(title),
    tags: input.tags ?? [],
    when: { sessions: when.sessions, period: when.period, rawText: whenText },
    where: { placeIds: where.placeIds, room: where.room, rawText: placeText },
    price: { ...price, rawText: price.rawText && removeContactData(price.rawText) },
    registration: registrationText
      ? { required: !NO_REGISTRATION.test(registrationText), rawText: removeContactData(registrationText) }
      : null,
    audience: input.audience ? removeContactData(input.audience) : null,
    accessibility: parseAccessibility(input.accessibilityText),
    status: cancelled ? 'cancelled' : 'unknown',
    sources: [{ sourceId: input.sourceId, url: input.url, fetchedAt }],
  };

  const warnings = [
    when.warning,
    where.placeIds.length === 0 ? 'Place not in data/places yet: saved without map position' : undefined,
  ].filter(Boolean);
  return { ok: true, event, ...(warnings.length ? { warning: warnings.join('; ') } : {}) };
}

/** First sentence of a description that matches the pattern, for prices or sign-ups stated in prose. */
export function findSentence(lines: string[], pattern: RegExp): string | null {
  const sentences = lines.flatMap((line) => line.split(/(?<=[.!?])\s+/));
  return sentences.find((sentence) => pattern.test(sentence)) ?? null;
}
