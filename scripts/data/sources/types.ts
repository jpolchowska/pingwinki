import type { GdanskEvent, Place } from '../../../src/lib/data/schema.ts';
import type { BuildResult } from '../lib/event.ts';

export interface CollectContext {
  /** First day to keep, in Gdańsk time (YYYY-MM-DD). */
  today: string;
  /** Last day to keep (YYYY-MM-DD). */
  until: string;
  places: Place[];
}

export interface Rejection {
  sourceId: string;
  url: string;
  /** rejected = not saved; warning = saved, but something was left empty. */
  level: 'rejected' | 'warning';
  title: string;
  reason: string;
  whenText: string | null;
  placeText: string | null;
}

export interface CollectResult {
  events: GdanskEvent[];
  rejected: Rejection[];
  /** How many event pages were read. */
  checked: number;
}

export interface Collector {
  sourceId: string;
  collect(context: CollectContext): Promise<CollectResult>;
}

/** Sorts build results into saved events and the review list. */
export class ResultList {
  readonly events: GdanskEvent[] = [];
  readonly rejected: Rejection[] = [];
  checked = 0;
  private readonly sourceId: string;

  constructor(sourceId: string) {
    this.sourceId = sourceId;
  }

  add(url: string, result: BuildResult): void {
    this.checked += 1;
    if (!result.ok) {
      this.rejected.push({ sourceId: this.sourceId, url, ...result.rejection });
      return;
    }
    this.events.push(result.event);
    if (result.warning) {
      this.rejected.push({
        sourceId: this.sourceId,
        url,
        level: 'warning',
        title: result.event.title,
        reason: result.warning,
        whenText: result.event.when.rawText,
        placeText: result.event.where.rawText,
      });
    }
  }

  result(): CollectResult {
    return { events: this.events, rejected: this.rejected, checked: this.checked };
  }
}
