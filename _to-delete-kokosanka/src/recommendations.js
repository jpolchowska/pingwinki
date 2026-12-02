import { asksAboutMass } from './recurring-masses.js';

const monthNames = 'stycznia lutego marca kwietnia maja czerwca lipca sierpnia wrzesnia pazdziernika listopada grudnia'.split(' ');
const accessFields = { stairs: 'stepFreeEntrance', wheelchair: 'wheelchair', toilet: 'accessibleToilet', lift: 'elevator', audio: 'audioDescription' };

function dayAfter(date) {
  const midnight = new Date(date + 'T00:00:00Z');
  midnight.setUTCDate(midnight.getUTCDate() + 1);
  return midnight.toISOString().slice(0, 10);
}

export function recommendationRequest(question, prefs, today) {
  const q = question.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
  const requested = /polec|propon|szukam|chce|chcial|pokaz|znajdz|co (jest|sie dzieje|moge|mozna|robic)|jakie .*wydarz|jakie imprez|gdzie (moge|mozna|pojsc|isc)/.test(q);
  const mass = asksAboutMass(question);
  if (!requested && !mass) return null;
  const namedDay = q.match(new RegExp(`\\b(\\d{1,2})\\s+(${monthNames.join('|')})(?:\\s+(20\\d{2}))?\\b`));
  const date = q.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0] ??
    (namedDay ? `${namedDay[3] ?? today.slice(0, 4)}-${String(monthNames.indexOf(namedDay[2]) + 1).padStart(2, '0')}-${namedDay[1].padStart(2, '0')}` :
      /\bjutro\b/.test(q) ? dayAfter(today) : /\b(dzis|dzisiaj|wigilie|wigilia)\b/.test(q)
        ? /wigili/.test(q) ? today.slice(0, 4) + '-12-24' : today : null);
  const budget = q.match(/\b(\d+(?:[,.]\d+)?)\s*(?:zl\b|pln\b|zlot)/)?.[1];
  const maxPrice = prefs.free || /\b(za darmo|bezplatn\w*|darmow\w*)\b/.test(q) ? 0 :
    budget === undefined ? null : Number(budget.replace(',', '.'));
  const needs = new Set(prefs.needs.filter(need => need in accessFields));
  if (/bez schodow|wejscie bezprogowe/.test(q)) needs.add('stairs');
  if (/na wozku|dla wozka|wozkiem/.test(q)) needs.add('wheelchair');
  if (/dostosowan\w* toalet|toalet\w* dostosowan/.test(q)) needs.add('toilet');
  if (/\bwind\w*\b/.test(q) && !/bez windy/.test(q)) needs.add('lift');
  if (/audiodeskrypc/.test(q)) needs.add('audio');
  const before = prefs.until === 'late' ? null : Number(prefs.until);
  const hour = q.match(/\b(?:okolo|o)\s+(\d{1,2})(?::\d{2})?(?:\s+lub\s+(\d{1,2}))?\b/);
  const exactTime = mass ? q.match(/\bo\s+(\d{1,2}):(\d{2})\b/) : null;
  const from = q.match(/\b(?:po|od)\s+(\d{1,2})(?::(\d{2}))?\b/);
  return {
    date, maxPrice, needs: [...needs], before,
    around: hour ? [Number(hour[1]), Number(hour[2] ?? hour[1])] : null,
    exactMinutes: exactTime ? Number(exactTime[1]) * 60 + Number(exactTime[2]) : null,
    from: from ? Number(from[1]) * 60 + Number(from[2] ?? 0) : null,
    ramp: /podjazd|ramp[aeąęy]/.test(q),
    indoor: /pod dachem|w budynku|przy deszczu|(?:bo|jesli|gdy) pada/.test(q),
  };
}

export function selectCandidates(request, events, places, eventDay, clock, dateOnly) {
  if (!request || !(request.date || request.maxPrice !== null || request.needs.length ||
    request.ramp || request.indoor || request.before !== null || request.around || request.from !== null)) return null;
  return events.filter(event => {
    if (!event.startTime || (request.date && eventDay(event) !== request.date)) return false;
    if (request.maxPrice !== null && (event.pricePLN == null || event.pricePLN > request.maxPrice)) return false;
    if (request.indoor && event.indoor !== true) return false;
    if (request.before !== null || request.around || request.from !== null) {
      if (dateOnly(event)) return false;
      const [hour, minute] = clock.format(new Date(event.startTime)).split(':').map(Number);
      if (request.exactMinutes != null && hour * 60 + minute !== request.exactMinutes) return false;
      if (request.before !== null && hour >= request.before) return false;
      if (request.around && (hour < request.around[0] || hour > request.around[1])) return false;
      if (request.from !== null && hour * 60 + minute < request.from) return false;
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
