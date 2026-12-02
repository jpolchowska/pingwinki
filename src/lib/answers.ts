import type { AssistantAnswer, MapPoint } from '../assistant/backend.js';
import type { NeedId } from './preferences.ts';

/** An assistant answer plus what the user did with it on screen. */
export interface Answer extends AssistantAnswer {
  /** Records shown on the map, if the map is open. */
  map?: string[];
  /** Simple mode shows one result at a time; this is its position. */
  pick?: number;
  /** Needs detected in the question, e.g. "jestem na wózku". */
  noted?: NeedId[];
  /** The map shows a day plan: numbered points and the start point. */
  plan?: { origin: MapPoint | null };
  /** A Google Maps link to open with a button, when the browser blocked the agent's new tab. */
  route?: string;
}

const TRAILING_NOTE = ' Na końcu to, co zaczęło się wcześniej i jeszcze trwa.';

export function answerText(answer: Answer, simple: boolean): string {
  return simple ? answer.text.replace(TRAILING_NOTE, '') : answer.text;
}

export function answerIds(answer: Answer): string[] {
  return [...(answer.ids ?? []), ...(answer.more ?? [])];
}
