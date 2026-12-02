import type { GdanskEvent, Place } from '../../../src/lib/data/schema.ts';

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
  /** How many event pages were opened. */
  checked: number;
}

export interface Collector {
  sourceId: string;
  collect(context: CollectContext): Promise<CollectResult>;
}
