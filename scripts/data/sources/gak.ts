import * as cheerio from 'cheerio';
import type { Place } from '../../../src/lib/data/schema.ts';
import { addDays, addYearFromPublication } from '../lib/dates.ts';
import { buildEvent, type BuildResult } from '../lib/event.ts';
import { htmlLines, readLabeledLines } from '../lib/fields.ts';
import { fetchText } from '../lib/http.ts';
import { ResultList, type Collector } from './types.ts';

// Gdański Archipelag Kultury: posts from the public WordPress API. Event posts have
// "Kiedy:" and "Gdzie:" lines; posts without them are news and are skipped silently.

const API_URL = 'https://gak.gda.pl/wp-json/wp/v2/posts';
const PER_PAGE = 100;
const MAX_PAGES = 5;
/** Events are announced weeks ahead, so posts published long ago are not read. */
const LOOKBACK_DAYS = 150;
const LABELS = ['Kiedy', 'Gdzie', 'Miejsce', 'Wstęp', 'Bilety', 'Cena', 'Dla kogo', 'Zapisy', 'Udogodnienia'];

export interface GakPost {
  id: number;
  date: string;
  link: string;
  title: { rendered: string };
  content: { rendered: string };
}

export const gak: Collector = {
  sourceId: 'gak',
  async collect({ today, places }) {
    const oldest = addDays(today, -LOOKBACK_DAYS);
    const results = new ResultList('gak');

    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = `${API_URL}?per_page=${PER_PAGE}&page=${page}&_fields=id,date,link,title,content`;
      let posts: GakPost[];
      try {
        posts = JSON.parse(await fetchText(url));
      } catch (error) {
        // WordPress answers 400 after the last page.
        if (page > 1 && /HTTP 400/.test(String(error))) break;
        throw error;
      }
      if (posts.length === 0) break;

      const fetchedAt = new Date().toISOString();
      for (const post of posts) {
        const result = parseGakPost(post, places, fetchedAt);
        if (result) results.add(post.link, result);
      }
      if (posts.every((post) => post.date.slice(0, 10) < oldest)) break;
    }
    return results.result();
  },
};

/** null = not an event post (no "Kiedy:" and no "Gdzie:"). */
export function parseGakPost(post: GakPost, places: Place[], fetchedAt: string): BuildResult | null {
  const fields = readLabeledLines(htmlLines(post.content.rendered), LABELS);
  const place = fields.Gdzie ?? fields.Miejsce;
  if (!fields.Kiedy && !place) return null;

  return buildEvent(
    {
      sourceId: 'gak',
      sourceEventId: String(post.id),
      url: post.link,
      title: cheerio.load(post.title.rendered).text(),
      // Some posts give "19 grudnia" without a year: see the agreed rule in addYearFromPublication.
      whenText: fields.Kiedy && addYearFromPublication(fields.Kiedy, post.date),
      placeText: place,
      priceText: fields['Wstęp'] ?? fields.Bilety ?? fields.Cena,
      registrationText: fields.Zapisy,
      audience: fields['Dla kogo'],
      accessibilityText: fields.Udogodnienia,
    },
    places,
    fetchedAt,
    // GAK is Gdańsk's city culture institution; its venues are in Gdańsk.
    { allowUnlinked: true },
  );
}
