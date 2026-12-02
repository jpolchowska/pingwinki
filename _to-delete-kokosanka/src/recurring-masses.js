import data from '../../pingwinki/data/recurring_masses.json' with { type: 'json' };

const churches = data.churches.filter(church => church.verificationStatus === 'verified' && church.recommendationEligible);
const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const holyDays = new Set(['01-01', '01-06', '08-15', '11-01', '12-25']);
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: data.timezone });
const offset = new Intl.DateTimeFormat('en', { timeZone: data.timezone, timeZoneName: 'longOffset' });
const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
const massTerms = /\b(?:msz\w*|rorat\w*|eucharyst\w*|pasterk\w*|mass(?:es)?)\b/;
export const asksAboutMass = question => massTerms.test(fold(question));
export const isMassCategory = category => massTerms.test(category) || /^(?:kosciol\w*|religia)$/.test(category);

export function shiftDate(date, days) {
  const utc = new Date(date + 'T12:00:00Z');
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();
const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) && shiftDate(date, 0) === date;

function scheduleFor(church, date) {
  const monthDay = date.slice(5);
  const holyDay = holyDays.has(monthDay);
  if (holyDay && !church.exceptions.some(rule => rule.when.observance && rule.note?.startsWith('Rozkład niedzielny'))) {
    return new Map();
  }
  const day = holyDay ? 'SU' : weekdays[weekday(date)];
  const year = Number(date.slice(0, 4));
  const dayOfMonth = Number(date.slice(8));
  let times = new Map(church.weeklyMassTimes[day].map(time => [time, null]));

  for (const rule of church.exceptions) {
    const when = rule.when;
    if (when.observance) continue;
    if (rule.days && !rule.days.includes(day)) continue;
    if (when.dateFrom && date < when.dateFrom || when.dateThrough && date > when.dateThrough ||
        when.monthDayFrom && monthDay < when.monthDayFrom || when.monthDayThrough && monthDay > when.monthDayThrough ||
        when.month && Number(date.slice(5, 7)) !== when.month || when.year && year !== when.year ||
        when.dayOfMonthFrom && dayOfMonth < when.dayOfMonthFrom ||
        when.dayOfMonthThrough && dayOfMonth > when.dayOfMonthThrough) continue;

    if (when.liturgicalSeason === 'Adwent') {
      const decemberThird = year + '-12-03';
      if (date < shiftDate(decemberThird, -weekday(decemberThird)) || monthDay > '12-24') continue;
    }
    if (when.season === 'wakacje szkolne') {
      // Letnia przerwa szkolna zaczyna się po pierwszym piątku po 20 czerwca.
      const june21 = year + '-06-21';
      const firstFriday = shiftDate(june21, (5 - weekday(june21) + 7) % 7);
      if (date <= firstFriday || monthDay > '08-31') continue;
    }
    if (when.season === 'okres kolędowy') {
      // Bez dat kolędy nie podajemy godziny zastępczej ani zwykłej godziny wieczornej w styczniu.
      if (monthDay < '01-01' || monthDay > '01-31') continue;
      for (const time of rule.removeTimes) times.delete(time);
      continue;
    }
    if (rule.publishOnlyTimes) {
      times = new Map(rule.publishOnlyTimes.map(time => [time, rule]));
      continue;
    }
    for (const time of rule.removeTimes) times.delete(time);
    for (const time of rule.addTimes) times.set(time, rule);
    for (const time of rule.observanceAt) if (times.has(time)) times.set(time, rule);
  }
  return times;
}

export function massEvents(from, through, now = new Date()) {
  const today = localDay.format(now);
  if (!validDate(from) || !validDate(through)) return [];
  const first = from < today ? today : from;
  const events = [];
  for (let date = first; date <= through && date <= shiftDate(first, 13); date = shiftDate(date, 1)) {
    // Świąteczny porządek w tych dniach wymaga osobnego ogłoszenia.
    if (['12-24', '12-25', '12-26'].includes(date.slice(5))) continue;
    const utcNoon = new Date(date + 'T12:00:00Z');
    const utcOffset = offset.formatToParts(utcNoon).find(part => part.type === 'timeZoneName').value.slice(3);
    for (const church of churches) {
      for (const [time, rule] of scheduleFor(church, date)) {
        const startTime = date + 'T' + time + ':00' + utcOffset;
        if (Date.parse(startTime) < now.getTime()) continue;
        const details = church.massDetails?.find(detail => detail.day === weekdays[weekday(date)] && detail.time === time);
        const description = [
          rule?.label ?? 'Msza święta według stałego rozkładu parafii.',
          details?.subLocation,
          details?.language === 'en' ? 'Msza w języku angielskim.' : null,
          church.district,
          'W święta sprawdź bieżące ogłoszenia parafii.',
        ].filter(Boolean).join(' · ');
        events.push({
          id: 'mass:' + church.id + ':' + date + ':' + time,
          churchId: church.id,
          title: (rule?.label.startsWith('Roraty') ? 'Roraty' : 'Msza święta') + ' – ' + church.name,
          category: 'kosciol',
          startTime,
          venue: church.name,
          address: [church.address.street, church.address.city].join(', '),
          latitude: church.coordinates.latitude,
          longitude: church.coordinates.longitude,
          indoor: true,
          pricePLN: null,
          accessibility: church.accessibilityForBlindPeople ? { accessibilityNotes: church.accessibilityForBlindPeople.note } : null,
          accessibilitySourceUrl: church.accessibilityForBlindPeople?.sourceUrl,
          sourceUrl: rule?.sourceUrl ?? (rule?.when.dateFrom ? church.sourceUrls.latestNotices : church.sourceUrls.schedule),
          description,
        });
      }
    }
  }
  return events.sort((left, right) => left.startTime.localeCompare(right.startTime));
}

export function massSearch(question, today, requestedDate, districts = []) {
  const q = fold(question);
  const namedDay = q.match(/\b(?:w|we|na)\s+(niedziel\w*|poniedzial\w*|wtor\w*|srod\w*|czwart\w*|piat\w*|sobot\w*)/);
  const stems = ['niedziel', 'poniedzial', 'wtor', 'srod', 'czwart', 'piat', 'sobot'];
  const dayIndex = namedDay ? stems.findIndex(stem => namedDay[1].startsWith(stem)) : -1;
  const weekend = !requestedDate && dayIndex === -1 && /\bweekend\b/.test(q);
  const dayAfterTomorrow = /\bpojutrze\b/.test(q) ? shiftDate(today, 2) : null;
  const dayIndexToFind = weekend ? (weekday(today) === 0 ? 0 : 6) : dayIndex;
  const holiday = /\bpasterk\w*|\b(?:boze|bozego) narodzeni\w*/.test(q);
  const decemberDate = today.slice(0, 4) + (/\bpasterk\w*/.test(q) ? '-12-24' : '-12-25');
  const date = requestedDate ?? dayAfterTomorrow ?? (holiday ? decemberDate : dayIndexToFind >= 0
    ? shiftDate(today, (dayIndexToFind - weekday(today) + 7) % 7) : null);

  const words = q.match(/[a-z]+/g) ?? [];
  const stemOf = word => word.slice(0, Math.max(4, word.length - 2));
  const location = new Set(districts.filter(name => q.includes(' ' + name) ||
    (name.length >= 5 && words.some(word => word.startsWith(stemOf(name))))));
  const central = ['centrum', 'stare miasto', 'glowne miasto'];
  const matchingChurches = location.size ? churches.filter(church => {
    const area = fold(church.district);
    return [...location].some(name => area.includes(name) || area === 'srodmiescie' && central.includes(name));
  }) : churches;
  const nameParts = matchingChurches.map(church => {
    const wordsInName = fold(church.name).match(/[a-z]+/g) ?? [];
    const stems = wordsInName.filter(word => word.length >= 4 &&
      !/^(?:kosciol|filialny|bazylika|kaplica|sanktuarium|bozej|swietej|duzy)$/.test(word) &&
      ![...location].some(name => stemOf(name) === stemOf(word)))
      .map(stemOf);
    return [church.id, stems.filter(stem => words.some(word => word.startsWith(stem))).length];
  });
  const strongest = Math.max(0, ...nameParts.map(([, count]) => count));
  const namedChurch = /\bsw\.(?:\s|$)|\b(?:w|we|at)\s+(?:kosciele|parafii|bazylice|kaplicy)\s+\S/.test(q);
  const churchIds = strongest || namedChurch ? new Set(nameParts.filter(([, count]) => count > 0 && count === strongest).map(([id]) => id)) :
    location.size ? new Set(matchingChurches.map(church => church.id)) : null;
  const from = date ?? today;
  return {
    from,
    through: weekend && weekday(from) === 6 ? shiftDate(from, 1) : date ?? shiftDate(today, 6),
    churchIds,
    roraty: /\brorat\w*/.test(q),
    evening: /\bwieczor\w*/.test(q),
    morning: /\b(?:rano|porann\w*)\b/.test(q),
  };
}
