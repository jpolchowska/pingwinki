// User preferences, saved in the browser. The key and shape match the previous version of the app.

export interface Preferences {
  /** Latest start hour ("17"–"21") or "late" for no limit. */
  until: string;
  free: boolean;
  needs: NeedId[];
  big: boolean;
  simple: boolean;
}

export type NeedId = 'toilet' | 'stairs' | 'seats' | 'wheelchair' | 'quiet' | 'sign' | 'kids';

export interface Need {
  id: NeedId;
  tile: string;
  topic: string;
  ask: string;
  /** Keys of the accessibility facts that answer this need. */
  keys: string[];
}

export const NEEDS: Need[] = [
  { id: 'toilet', tile: 'Toaleta blisko', topic: 'Toaleta', ask: 'toaletę', keys: ['toilet'] },
  { id: 'stairs', tile: 'Bez schodów', topic: 'Schody', ask: 'schody i windę', keys: ['stairs'] },
  { id: 'seats', tile: 'Gdzie usiąść', topic: 'Miejsce do siedzenia', ask: 'miejsca do siedzenia', keys: ['seats'] },
  { id: 'wheelchair', tile: 'Wjazd wózkiem', topic: 'Wózek', ask: 'wjazd wózkiem', keys: ['wheelchair', 'surface'] },
  { id: 'quiet', tile: 'Cisza, mniej ludzi', topic: 'Tłum i hałas', ask: 'hałas i liczbę osób', keys: ['quiet'] },
  { id: 'sign', tile: 'Napisy lub migowy', topic: 'Napisy i język migowy', ask: 'napisy lub tłumacza języka migowego', keys: ['sign'] },
  { id: 'kids', tile: 'Idę z dzieckiem', topic: 'Dzieci', ask: 'udział z dzieckiem', keys: [] },
];

export const DEFAULT_PREFERENCES: Preferences = {
  until: 'late',
  free: false,
  needs: [],
  big: false,
  simple: false,
};

const STORAGE_KEY = 'gdansk-app';
const UNTIL_VALUES = ['late', '17', '18', '19', '20', '21'];

export function loadPreferences(): Preferences {
  try {
    const saved: Partial<Record<keyof Preferences, unknown>> =
      JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    return {
      until: UNTIL_VALUES.includes(String(saved.until)) ? String(saved.until) : DEFAULT_PREFERENCES.until,
      free: saved.free === true,
      needs: Array.isArray(saved.needs) ? saved.needs.filter(isNeedId) : [],
      big: saved.big === true,
      simple: saved.simple === true,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Private mode or blocked storage: preferences work until the page is closed.
  }
}

function isNeedId(value: unknown): value is NeedId {
  return NEEDS.some((need) => need.id === value);
}

/** Text without Polish diacritics and punctuation, for simple phrase matching. */
export function plainText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9: ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Phrases in which people describe their needs, e.g. "jestem na wózku".
const STATED_NEEDS: [NeedId, RegExp][] = [
  ['wheelchair', /na wozku|wozek inwalidzki|wozkiem/],
  ['toilet', /(potrzebuj|musz|wazn|zalezy mi).{0,30}toalet/],
  ['stairs', /bez schodow|unikam schod|(nie moge|trudno|ciezko).{0,25}schod/],
  ['seats', /nie moge dlugo (stac|chodzic)|musze .{0,15}usiasc|(potrzebuj|zalezy mi).{0,25}(siedz|usiasc|lawk)/],
  ['quiet', /bez tlumu|nie lubie tlum|(potrzebuj|szukam|chce).{0,20}(cisz|spokoj)|cos spokojn|bez halasu/],
  ['sign', /nie slysze|slabo slysze|jestem (gluch|nieslysz)|(potrzebuj|zalezy mi).{0,25}(napis|migow)/],
  ['kids', /\b(z|ze) (dziec|dzieck|synem|corka|wnuk|wnucz)/],
];

/** Needs mentioned in the message that the user has not selected yet. */
export function detectNewNeeds(message: string, selected: NeedId[]): NeedId[] {
  const text = plainText(message);
  return STATED_NEEDS.filter(([id, pattern]) => pattern.test(text) && !selected.includes(id)).map(
    ([id]) => id,
  );
}

export function untilHour(until: string): number {
  return until === 'late' ? 22 : Number(until);
}

export function untilLabel(hour: number): string {
  return hour >= 22 ? 'bez limitu' : `${hour}:00`;
}
