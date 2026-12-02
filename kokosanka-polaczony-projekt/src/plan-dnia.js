const key = 'gdansk-app-day-plan';
const heading = /^(?:\*{1,2})?(?:plan dnia|zaktualizowany plan(?: dnia)?|day plan|updated (?:day )?plan)\b[:*\s-]*/im;
const alternative = /\bplan(?:u)? b\b/i;
export const planInstruction = 'Jeśli tworzysz lub aktualizujesz konkretny plan dnia, zacznij odpowiedź od „Plan dnia” (po angielsku „Day plan”). Następnie wymień wszystkie aktywności w kolejności z godzinami, jeśli są znane. Plan B nazwij „Plan B”. Nie używaj tych nagłówków przy dopytywaniu o szczegóły.';

export function hasPlanHeading(text) {
  return heading.test(text ?? '');
}

export function readPlan() {
  try {
    const plan = JSON.parse(localStorage.getItem(key));
    if (typeof plan?.text === 'string' && plan.text.trim()) {
      return { text: plan.text, ids: Array.isArray(plan.ids) ? plan.ids.filter(id => typeof id === 'string') : [] };
    }
  } catch { /* Pamięć lokalna może być niedostępna. */ }
  return null;
}

export function clearPlan() {
  try { localStorage.removeItem(key); } catch { /* Pamięć lokalna może być niedostępna. */ }
}

export function asksToReadPlan(question) {
  const text = question.toLowerCase().replace(/^reply in english\.\s*/i, '').trim();
  return /^(?:plan(?: dnia)?|mój plan|my plan|day plan)[.!?]*$/i.test(text) ||
    /^(?:(?:odczytaj|przeczytaj|pokaż|podaj|przypomnij)\s+(?:(?:mój|aktualny|dzisiejszy)\s+)*plan(?: dnia)?|(?:read|show|tell me|remind me of)\s+(?:me\s+)?(?:(?:my|the|current|today's)\s+)+(?:day )?plan)[.!?]*$/i.test(text);
}

export function rememberPlan(question, answer) {
  const text = answer?.text?.trim();
  if (!text || alternative.test(question) || alternative.test(text.split('\n')[0]) ||
      (asksToReadPlan(question) && readPlan())) return false;
  const requested = /\b(?:plan(?:u|ie|em)?|harmonogram\w*|itinerary|schedule)\b/i.test(question);
  const times = text.match(/\b\d{1,2}:\d{2}\b/g) ?? [];
  const items = text.match(/^\s*(?:\d+[.)]|[-•])\s+\S/gm) ?? [];
  const hasSchedule = times.length >= 2 || items.length >= 2;
  if ((!hasPlanHeading(text) && !(requested && hasSchedule)) ||
      text.replace(heading, '').trim().length < 12 ||
      (text.endsWith('?') && !hasSchedule)) return false;
  try {
    localStorage.setItem(key, JSON.stringify({ text, ids: answer.ids ?? [] }));
    return true;
  } catch {
    return false;
  }
}

export function planContext() {
  const plan = readPlan();
  return plan ? 'Zapisany plan dnia użytkownika: ' + JSON.stringify(plan) : '';
}

export function trackVoicePlan() {
  let question = '';
  let parts = [];
  return {
    prompt(text) {
      question = text;
      parts = [];
    },
    reply(text) {
      if (question) parts.push(text);
    },
    finish() {
      if (!parts.length || !rememberPlan(question, { text: parts.join('\n') })) return;
      question = '';
      parts = [];
    },
  };
}
