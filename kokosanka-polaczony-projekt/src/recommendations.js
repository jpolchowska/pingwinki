import { asksAboutMass } from './recurring-masses.js';

const monthNames = 'stycznia lutego marca kwietnia maja czerwca lipca sierpnia wrzesnia pazdziernika listopada grudnia'.split(' ');
const englishMonths = 'january february march april may june july august september october november december'.split(' ');
const accessFields = { stairs: 'stepFreeEntrance', wheelchair: 'wheelchair', toilet: 'accessibleToilet', lift: 'elevator', audio: 'audioDescription' };

function dayAfter(date) {
  const midnight = new Date(date + 'T00:00:00Z');
  midnight.setUTCDate(midnight.getUTCDate() + 1);
  return midnight.toISOString().slice(0, 10);
}

export function recommendationRequest(question, prefs, today, language) {
  const q = question.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
  const english = language === 'en';
  const requested = english
    ? /\b(recommend|suggest|find|looking for|show me|what can i do|what(?:'s| is) on|what events|where can i go|plan b)\b/.test(q)
    : /polec|propon|szukam|chce|chcial|pokaz|znajdz|co (jest|sie dzieje|moge|mozna|robic)|jakie .*wydarz|jakie imprez|gdzie (moge|mozna|pojsc|isc)/.test(q);
  const mass = asksAboutMass(question);
  if (!requested && !mass) return null;
  const months = english ? englishMonths : monthNames;
  const namedDay = english
    ? q.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${months.join('|')})(?:[ ,]+(20\\d{2}))?\\b`))
    : q.match(new RegExp(`\\b(\\d{1,2})\\s+(${months.join('|')})(?:\\s+(20\\d{2}))?\\b`));
  const monthFirst = english && q.match(new RegExp(`\\b(${months.join('|')}) (\\d{1,2})(?:st|nd|rd|th)?(?:[ ,]+(20\\d{2}))?\\b`));
  const eventDate = namedDay ? [namedDay[1], namedDay[2], namedDay[3]] :
    monthFirst ? [monthFirst[2], monthFirst[1], monthFirst[3]] : null;
  const date = q.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0] ??
    (eventDate ? `${eventDate[2] ?? today.slice(0, 4)}-${String(months.indexOf(eventDate[1]) + 1).padStart(2, '0')}-${eventDate[0].padStart(2, '0')}` :
      (english ? /\btomorrow\b/ : /\bjutro\b/).test(q) ? dayAfter(today) :
        (english ? /\bchristmas eve\b/ : /wigili/).test(q) ? today.slice(0, 4) + '-12-24' :
          (english ? /\btoday\b/ : /\b(dzis|dzisiaj)\b/).test(q) ? today : null);
  const budget = q.match(/\b(\d+(?:[,.]\d+)?)\s*(?:zl\b|pln\b|zlot)/)?.[1];
  const free = english
    ? /\b(free (?:(?:indoor|outdoor) )?(?:events?|activities|things|places|entry|admission)|free of charge|for free)\b/
    : /\b(za darmo|bezplatn\w*|darmow\w*)\b/;
  const maxPrice = prefs.free || free.test(q) ? 0 :
    budget === undefined ? null : Number(budget.replace(',', '.'));
  const needs = new Set(prefs.needs.filter(need => need in accessFields));
  if (/bez schodow|wejscie bezprogowe/.test(q)) needs.add('stairs');
  if (/na wozku|dla wozka|wozkiem/.test(q)) needs.add('wheelchair');
  if (/dostosowan\w* toalet|toalet\w* dostosowan/.test(q)) needs.add('toilet');
  if (/\bwind\w*\b/.test(q) && !/bez windy/.test(q)) needs.add('lift');
  if (/audiodeskrypc/.test(q)) needs.add('audio');
  if (english) {
    if (/\bstep[- ]free\b/.test(q)) needs.add('stairs');
    if (/\bwheelchair\b/.test(q)) needs.add('wheelchair');
    if (/\baccessible (toilet|restroom|bathroom)\b/.test(q)) needs.add('toilet');
    if (/\b(audio description|audio[- ]described)\b/.test(q)) needs.add('audio');
  }
  const before = prefs.until === 'late' ? null : Number(prefs.until);
  const hour = q.match(/\b(?:okolo|o)\s+(\d{1,2})(?::(\d{2}))?(?:\s+lub\s+(\d{1,2})(?::(\d{2}))?)?\b/);
  const exactTime = mass ? q.match(/\bo\s+(\d{1,2}):(\d{2})\b/) : null;
  const from = q.match(/\b(?:po|od)\s+(\d{1,2})(?::(\d{2}))?\b/);
  return {
    date, maxPrice, needs: [...needs], before,
    exactMinutes: exactTime ? Number(exactTime[1]) * 60 + Number(exactTime[2]) : null,
    around: hour ? [
      Number(hour[1]) * 60 + Number(hour[2] ?? 0),
      Number(hour[3] ?? hour[1]) * 60 + Number((hour[3] ? hour[4] : hour[2]) ?? 59),
    ] : null,
    from: from ? Number(from[1]) * 60 + Number(from[2] ?? 0) : null,
    ramp: (english ? /\bramps?\b/ : /podjazd|ramp[aeąęy]/).test(q),
    indoor: (english ? /\b(indoor|indoors|under cover)\b/ : /pod dachem|w budynku|przy deszczu|(?:bo|jesli|gdy) pada/).test(q),
  };
}

export function selectCandidates(request, events, places, eventDay, clock, dateOnly) {
  if (!request || !(request.date || request.maxPrice !== null || request.needs.length ||
    request.ramp || request.indoor || request.before !== null || request.around || request.from !== null)) return null;
  return events.filter(event => {
    if (!event.startTime) return false;
    const firstDay = eventDay(event);
    const lastDay = event.endTime ? eventDay({ startTime: event.endTime }) : firstDay;
    if (request.date && (request.date < firstDay || request.date > lastDay)) return false;
    if (request.maxPrice !== null && (event.pricePLN == null || event.pricePLN > request.maxPrice)) return false;
    if (request.indoor && event.indoor !== true) return false;
    if (request.before !== null || request.around || request.from !== null) {
      if (dateOnly(event) || (request.date && request.date !== firstDay)) return false;
      const [hour, minute] = clock.format(new Date(event.startTime)).split(':').map(Number);
      const start = hour * 60 + minute;
      if (request.exactMinutes != null && start !== request.exactMinutes) return false;
      if (request.before !== null && hour >= request.before) return false;
      if (request.around && (start < request.around[0] || start > request.around[1])) return false;
      if (request.from !== null && start < request.from) return false;
    }
    const venue = places.get(event.venueId);
    if (request.ramp) {
      const notes = [event.accessibility?.accessibilityNotes, venue?.accessibility?.accessibilityNotes].join(' ');
      if (!/podjazd|pochylni[aeę]|ramp[aeąęy]/i.test(notes) ||
          /(?:brak|bez|nie ma|nie potwierdzono)\s+(?:podjazd|pochylni|ramp)/i.test(notes)) return false;
    }
    return request.needs.every(need => {
      const field = accessFields[need];
      return (event.accessibility?.[field] ?? (need !== 'audio' ? venue?.accessibility?.[field] : null)) === true;
    });
  });
}
