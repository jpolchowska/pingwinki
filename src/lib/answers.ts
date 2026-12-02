import type { AssistantAnswer, AssistantRecord } from '../assistant/backend.js';
import type { NeedId } from './preferences.ts';
import { decodeHtml, formatRecordTime } from './records.ts';

/** An assistant answer plus what the user did with it on screen. */
export interface Answer extends AssistantAnswer {
  /** Records shown on the map, if the map is open. */
  map?: string[];
  /** Simple mode shows one result at a time; this is its position. */
  pick?: number;
  /** Needs detected in the question, e.g. "jestem na wózku". */
  noted?: NeedId[];
}

const TRAILING_NOTE = ' Na końcu to, co zaczęło się wcześniej i jeszcze trwa.';

export function answerText(answer: Answer, simple: boolean): string {
  return simple ? answer.text.replace(TRAILING_NOTE, '') : answer.text;
}

export function answerIds(answer: Answer): string[] {
  return [...(answer.ids ?? []), ...(answer.more ?? [])];
}

/** Text read aloud by the browser: the answer and, for several results, their titles and times. */
export function spokenAnswer(
  answer: Answer,
  simple: boolean,
  findRecord: (id: string) => AssistantRecord | undefined,
  today: string,
): string {
  const ids = answer.ids ?? [];
  if (ids.length < 2) return answerText(answer, simple);

  const titles = ids
    .slice(0, simple ? 1 : 3)
    .flatMap((id) => findRecord(id) ?? [])
    .map((record) => `${decodeHtml(record.title)}, ${formatRecordTime(record, today)}.`);
  return [answerText(answer, simple), ...titles].join(' ');
}
