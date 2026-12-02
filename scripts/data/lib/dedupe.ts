import type { GdanskEvent } from '../../../src/lib/data/schema.ts';
import { foldText } from './text.ts';

/**
 * Merges the same event published by different sources. Two events are the same only when the
 * title, the first date and the first start time are identical (ignoring case and punctuation).
 * When in doubt they stay separate: a missed duplicate is better than merging two events.
 * The first event keeps its facts; the other sources are added to its source list.
 */
export function mergeDuplicates(events: GdanskEvent[]): GdanskEvent[] {
  const byKey = new Map<string, GdanskEvent>();
  const result: GdanskEvent[] = [];

  for (const event of events) {
    const key = duplicateKey(event);
    const existing = key ? byKey.get(key) : undefined;
    const sameSource = existing?.sources.some((s) => s.sourceId === event.sources[0]?.sourceId);
    if (!existing || sameSource) {
      if (key && !existing) byKey.set(key, event);
      result.push(event);
      continue;
    }
    existing.sources.push(...event.sources);
  }
  return result;
}

function duplicateKey(event: GdanskEvent): string | null {
  const first = event.when.sessions[0];
  if (!first?.startTime) return null;
  const title = foldText(event.title).replace(/[^a-z0-9]+/g, ' ').trim();
  return `${first.date} ${first.startTime} ${title}`;
}
