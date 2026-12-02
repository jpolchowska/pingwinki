import type { Price } from '../../../src/lib/data/schema.ts';
import { cleanText } from './text.ts';

const AMOUNTS = /(\d+(?:[.,]\d{1,2})?(?:\s*\/\s*\d+(?:[.,]\d{1,2})?)*)\s*(?:zł|pln)(?!\p{L})/giu;
const FREE_WORDS = /(?<!\p{L})(wolny|bezpłatn\p{L}*|za darmo|darmow\p{L}*)(?!\p{L})/iu;

/**
 * Reads a price from source text. Amounts win over words; tags are used only when the text says
 * nothing. "bilety" alone does not mean paid, because free tickets also exist.
 */
export function parsePrice(rawText: string | null, tags: { free?: boolean; paid?: boolean } = {}): Price {
  const text = rawText ? cleanText(rawText) : null;

  if (text) {
    const amounts = [...text.matchAll(AMOUNTS)].flatMap((match) =>
      match[1]!.split('/').map((value) => Number(value.trim().replace(',', '.'))),
    );
    if (amounts.length > 0) {
      const min = Math.min(...amounts);
      const max = Math.max(...amounts);
      if (max === 0) return free(text);
      return { type: 'paid', min, max, currency: 'PLN', rawText: text };
    }
    if (FREE_WORDS.test(text)) return free(text);
  }

  if (tags.free && !tags.paid) return free(text ?? 'wydarzenia bezpłatne');
  if (tags.paid && !tags.free) {
    return { type: 'paid', min: null, max: null, currency: 'PLN', rawText: text ?? 'wydarzenia płatne' };
  }
  return { type: 'unknown', min: null, max: null, currency: 'PLN', rawText: text };
}

function free(rawText: string): Price {
  return { type: 'free', min: 0, max: 0, currency: 'PLN', rawText };
}
