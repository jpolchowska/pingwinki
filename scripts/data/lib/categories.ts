import type { EventCategory } from '../../../src/lib/data/schema.ts';

/**
 * Fixed words in an event title, used when the source gives no usable category.
 * The first match wins. No match means "other": we never guess beyond these rules.
 */
const CATEGORY_BY_TITLE: [pattern: RegExp, category: EventCategory][] = [
  [/dla dzieci|dla najmłodszych|familijn|rodzinn/i, 'family'],
  [/koncert|recital|potańcówk/i, 'music'],
  [/spektakl|przedstawieni|teatr/i, 'theatre'],
  [/wystaw|wernisaż/i, 'exhibitions'],
  [/warsztat|zajęcia/i, 'workshops'],
  [/film|(?<!\p{L})kin(o|a|ie|em)(?!\p{L})|seans/iu, 'film'],
  [/festiwal/i, 'festivals'],
  [/spacer|oprowadzani|zwiedzani/i, 'tours'],
  [/msza|roraty|nabożeństw/i, 'church'],
  [/wolontar|zbiórk|kiermasz/i, 'community'],
  [/mecz|bieg|joga|trening|turniej/i, 'sport'],
  [/książk|literac|poezj|autorsk/i, 'literature'],
  [/wykład|panel|spotkani|seminari|debat|rozmow|klub dyskusyjn/i, 'talks'],
];

export function categoryFromTitle(title: string): EventCategory {
  return CATEGORY_BY_TITLE.find(([pattern]) => pattern.test(title))?.[1] ?? 'other';
}
