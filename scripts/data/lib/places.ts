import type { Place } from '../../../src/lib/data/schema.ts';
import { cleanText, foldText } from './text.ts';

export type PlaceMatch =
  | { ok: true; placeIds: string[]; room: string | null }
  | { ok: false; reason: string };

const ONLINE = /(?<!\p{L})(online|on-line|teams|zoom|youtube|transmisja)(?!\p{L})/iu;
const OTHER_CITY =
  /(?<!\p{L})(sopot\p{L}*|gdyni\p{L}*|gdynia|pruszcz\p{L}*|rumi\p{L}*|redzie|reda|ustk\p{L}*|ustka|słupsk\p{L}*|malbork\p{L}*|kartuz\p{L}*|wejherow\p{L}*|tczew\p{L}*|kościerzyn\p{L}*|lębork\p{L}*|chojnic\p{L}*)(?!\p{L})/iu;

/** Position of the alias as whole words ("ECS" never matches inside another word), or -1. */
function wholeWordPosition(text: string, alias: string): number {
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.search(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`));
}

export interface MatchOptions {
  /**
   * Keep events at places we have not verified yet, with the place exactly as the source gives it.
   * Use only for sources whose events are in Gdańsk. Online events and other cities are still rejected.
   */
  allowUnlinked?: boolean;
}

/**
 * Links the source's place text to places in data/places by their aliases.
 * Unknown places are reported, so we can verify and add them instead of guessing an address.
 */
export function matchPlaces(rawText: string, places: Place[], options: MatchOptions = {}): PlaceMatch {
  const text = cleanText(rawText);
  if (ONLINE.test(text)) return { ok: false, reason: `Online event: "${text}"` };
  if (OTHER_CITY.test(text)) return { ok: false, reason: `Outside Gdańsk: "${text}"` };

  const folded = foldText(text);
  const matches = places
    .flatMap((place) =>
      place.aliases.map((alias) => ({ place, position: wholeWordPosition(folded, foldText(alias)), alias })),
    )
    .filter((match) => match.position >= 0)
    .sort((a, b) => a.position - b.position);
  const placeIds = [...new Set(matches.map((match) => match.place.id))];

  if (placeIds.length === 0) {
    return options.allowUnlinked
      ? { ok: true, placeIds: [], room: null }
      : { ok: false, reason: `Place not in data/places (verify it and add it): "${text}"` };
  }
  if (placeIds.length > 1) return { ok: true, placeIds, room: null };

  // "NCK – Ratusz Staromiejski, Sala Mieszczańska" → the part after the place name is the room.
  const first = matches[0]!;
  const afterAlias = folded.slice(first.position + foldText(first.alias).length);
  const roomStart = afterAlias.indexOf(',');
  const room =
    roomStart >= 0 ? cleanText(text.slice(text.length - afterAlias.length + roomStart + 1)) || null : null;
  return { ok: true, placeIds, room };
}
