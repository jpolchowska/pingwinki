import { emptyAccessibility, type GdanskEvent } from '../../../src/lib/data/schema.ts';
import { removeContactData } from './text.ts';

/** Accessibility facts stated in the source text. Anything not stated stays null (brak danych). */
export function parseAccessibility(rawText: string | null | undefined): GdanskEvent['accessibility'] {
  const accessibility = { ...emptyAccessibility(), rawText: rawText ? removeContactData(rawText) : null };
  if (!rawText) return accessibility;

  const text = rawText.toLowerCase();
  if (/pętl\p{L}* indukcyjn/u.test(text)) accessibility.inductionLoop = 'yes';
  if (/(?<!\p{L})pjm(?!\p{L})|język\p{L}* migow/u.test(text)) accessibility.signLanguage = 'yes';
  if (/(?<!\p{L})parter(?!\p{L})/u.test(text)) accessibility.groundFloor = 'yes';
  if (/audiodeskrypc/u.test(text)) accessibility.audioDescription = 'yes';
  if (/słuchawk\p{L}* wyciszając/u.test(text)) accessibility.quietSupport = 'yes';
  return accessibility;
}
