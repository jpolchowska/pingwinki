import { Conversation } from '@elevenlabs/client';
import { kokosankaEnglish, kokosankaIdentity, kokosankaOpening, kokosankaProgress } from './tozsamosc-kokosanki.js';
import eventData from './data/events.json';
import placeData from './data/places.json';
import recreation from './data/recreation.json';
import { asksAboutWeather, weatherContext } from './weather.js';
import { recommendationRequest, selectCandidates } from './recommendations.js';
import { createTools, DISTRICTS, todayInGdansk, nowInGdansk } from './tools.js';
import { asksAboutMass, massEvents, massSearch } from './recurring-masses.js';
import { asksToReadPlan, planContext, planInstruction, readPlan, rememberPlan, trackVoicePlan } from './plan-dnia.js';
import { readPreferences } from './preferences.js';

const zone = 'Europe/Warsaw';
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const displayDay = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeZone: zone });
const displayDayEnglish = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: zone });
const clock = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: zone });
export const today = day.format(new Date());
export const todayLabel = displayDay.format(new Date());
const money = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const allPlaces = [...placeData.places, ...recreation];
const places = new Map(allPlaces.map(place => [place.id, place]));
const labels = {
  wheelchair: ['wheelchair', 'Wjazd wózkiem'],
  stepFreeEntrance: ['stairs', 'Wejście bez schodów'],
  elevator: ['lift', 'Winda'],
  accessibleToilet: ['toilet', 'Toaleta dostosowana'],
  audioDescription: ['audio', 'Audiodeskrypcja'],
};
const html = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const source = value => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? html(url.href) : null;
  } catch { return null; }
};

function accessRows(access, venueAccess) {
  const rows = {};
  for (const [field, [key, label]] of Object.entries(labels)) {
    const own = access?.[field];
    const venue = venueAccess?.[field];
    const flag = own ?? venue;
    if (flag === true || flag === false) {
      rows[key] = [label, `${flag ? 'Tak' : 'Nie'}${own == null && venue != null ? ' (informacja o obiekcie)' : ''}.`];
    }
  }
  if (access?.accessibilityNotes) rows.notes = ['Opis dostępności', html(access.accessibilityNotes)];
  if (venueAccess?.accessibilityNotes && !access?.accessibilityNotes?.includes(venueAccess.accessibilityNotes)) {
    rows.venue = ['Dostępność obiektu', html(venueAccess.accessibilityNotes)];
  }
  return rows;
}

const dateOnly = record => !record.endTime && record.startTime?.includes('T00:00:00');
const eventDay = record => record.startTime ? day.format(new Date(record.startTime)) : null;
const events = eventData.events.filter(record => !record.startTime ||
  day.format(new Date(record.endTime ?? record.startTime)) >= today);
const partyEvents = events.filter(event => event.startTime && (
  ['muzyka', 'imprezy'].includes(event.category) ||
  /sylwester|koncert|dj set|\bdj\b|festiwal muzyczny|rock|drizzly grizzly|b90/i.test(
    [event.title, event.venue].join(' '),
  )
)).map(event => ({ id: event.id, title: event.title }));
const partyPlaces = allPlaces.filter(place => ['klub', 'muzyka', 'imprezy'].includes(place.category))
  .map(({ id, name, address, sourceUrl }) => ({ id, name, address, source: sourceUrl }));

function partyContext(question) {
  if (!/\b(imprez\p{L}*|potancz\p{L}*|potańcz\p{L}*|dyskotek\p{L}*|sylwestr\p{L}*|sylwester|klub\p{L}*|kwadratow\p{L}*)\b/iu.test(question) ||
      /sportow|mecz|siatków|\bbieg/i.test(question)) return '';
  return [
    'W tym pytaniu „imprezy” oznaczają wyjścia muzyczne, klubowe lub taneczne. Przy ogólnym pytaniu o imprezy podaj jedno pasujące wydarzenie z terminem oraz jedno miejsce z listy klubów do sprawdzenia, na przykład Klub Kwadratowa. Przy pytaniu o klub lub gdzie można pójść na imprezę zacznij od konkretnego miejsca. Jeśli brakuje wydarzenia w podanym terminie, powiedz to i możesz podać odnośnik do grafiku jako miejsce do sprawdzenia, bez obiecywania imprezy. Jeśli wskazano konkretny klub, odpowiedz o nim. Pomiń sport i niezwiązane wydarzenia. Przy prośbie o taniec nie potwierdzaj możliwości tańca bez danych. Uwzględnij filtry i podaj maksymalnie trzy propozycje. Dodaj identyfikatory zarówno wydarzeń, jak i poleconych miejsc w wierszu REKOMENDACJE.',
    JSON.stringify({ events: partyEvents, clubs: partyPlaces }),
  ].join('\n');
}

function normalize(record, kind) {
  const venue = kind === 'event' ? places.get(record.venueId) : undefined;
  const name = kind === 'place' ? record.name : record.title;
  const address = record.address ?? venue?.address;
  const location = [kind === 'event' ? record.venue : null, address].filter(Boolean).join(' · ');
  const links = [...new Set([record.sourceUrl, record.accessibilitySourceUrl, venue?.accessibilitySourceUrl])]
    .map(source).filter(Boolean).map((url, i) => [i ? 'dostępność' : 'organizator', url]);
  return {
    id: record.id, kind, title: html(name), place: html(location || 'Adres: brak danych'),
    date: eventDay(record),
    dayLabel: record.startTime ? displayDay.format(new Date(record.startTime)) : null,
    start: record.startTime && !dateOnly(record) ? clock.format(new Date(record.startTime)) : '',
    end: record.endTime ? clock.format(new Date(record.endTime)) : '',
    price: record.pricePLN === 0 ? 'free' : record.pricePLN == null ? 'unknown' : 'paid',
    priceText: record.pricePLN == null ? 'Cena: brak danych' : record.pricePLN === 0 ? 'Za darmo' : money.format(record.pricePLN),
    about: html(record.description || ''), tags: [], access: accessRows(record.accessibility, venue?.accessibility),
    map: address ?? [name, 'Gdańsk'].join(', '),
    latitude: record.latitude ?? venue?.latitude, longitude: record.longitude ?? venue?.longitude,
    sources: links,
  };
}

export const records = [...events.map(record => normalize(record, 'event')), ...allPlaces.map(record => normalize(record, 'place'))];
const byId = new Map(records.map(record => [record.id, record]));
const shownMasses = new Map();
function registerMasses(events) {
  for (const event of events) {
    if (shownMasses.has(event.id)) continue;
    shownMasses.set(event.id, event);
    const record = normalize(event, 'event');
    byId.set(record.id, record);
    records.push(record);
  }
}
const preferences = {
  toilet: 'dostosowana toaleta', stairs: 'wejście bez schodów', seats: 'miejsce do siedzenia',
  wheelchair: 'dostęp dla wózka', quiet: 'mało hałasu i tłumu', sign: 'napisy lub język migowy', kids: 'oferta dla dzieci',
};
const context = JSON.stringify({
  events: events.filter(e => e.startTime).map(e => ({
    id: e.id, title: e.title, start: dateOnly(e) ? e.startTime.slice(0, 10) : e.startTime,
    venueId: e.venueId, price: e.pricePLN, category: e.category, indoor: e.indoor,
    venue: e.venue, address: e.address, description: e.description, access: e.accessibility, source: e.sourceUrl,
  })),
  places: allPlaces.map(p => ({
    id: p.id, name: p.name, category: p.category, description: p.description,
    address: p.address, access: p.accessibility, source: p.accessibilitySourceUrl ?? p.sourceUrl,
  })),
});

const agentId = import.meta.env.VITE_ELEVENLABS_AGENT_ID || 'agent_5401m8rvfzntf51bep1sy6bxxqj1';
let session;
let sessionLanguage;
let pending;
let generation = 0;

// ---- Narzędzia agenta (src/tools.js), wspólne dla czatu i rozmowy głosowej ----
let showListener = () => {};
export const onAgentShow = fn => { showListener = fn; };
let toolsBusy = 0;
const agentTools = createTools({
  events, places, massEvents, shownMasses, onMassHits: registerMasses,
  onShow: (ids, opts) => showListener(ids, opts),
});
const clientTools = Object.fromEntries(Object.entries(agentTools.tools).map(([name, fn]) => [name, async params => {
  toolsBusy++;
  try { return await fn(params ?? {}); } finally { toolsBusy--; }
}]));
const dateContext = () => `Dzisiaj jest ${todayInGdansk()}, godzina ${nowInGdansk()} (czas Gdańska).`;
const massInstruction = 'Pytania o msze i roraty sprawdzaj narzędziem szukaj_wydarzen z kategorią msza lub roraty i datą podaną przez rozmówcę. Podawaj godziny z wyników.';

// ---- Rozmowa głosowa: głos, język i przerywanie ustawione w panelu ElevenLabs ----
export function connectVoice(options) {
  return Conversation.startSession({ agentId, clientTools, ...options });
}

export function voiceContext() {
  return [dateContext(), massInstruction, planInstruction, planContext(),
    'Preferencje użytkownika: ' + JSON.stringify(readPreferences())].filter(Boolean).join('\n');
}

let voice;
export const voiceActive = () => Boolean(voice);
export async function startVoice({ onStatus, onMode, onUser, onAgent, onEnd }) {
  if (voice) return voice.ready;
  const active = {};
  const plan = trackVoicePlan();
  voice = active;
  active.ready = connectVoice({
    onConnect: () => { if (voice === active) onStatus?.('connected'); },
    onStatusChange: ({ status }) => { if (voice === active) onStatus?.(status); },
    onModeChange: ({ mode }) => {
      if (voice !== active) return;
      if (mode === 'listening') plan.finish();
      onMode?.(mode);
    },
    onMessage: ({ role, source, message }) => {
      if (voice !== active) return;
      const text = String(message ?? '').replace(/\[[\p{L} _-]+\]\s*/gu, '').trim();
      if (!text) return;
      if ((role ?? source) === 'user') {
        plan.prompt(text);
        onUser?.(text);
      } else {
        if (!kokosankaOpening.test(text) && !kokosankaProgress.test(text)) plan.reply(text);
        onAgent?.(text);
      }
    },
    onDisconnect: () => {
      if (voice !== active) return;
      voice = undefined;
      plan.finish();
      onEnd?.();
    },
    onError: () => {},
  }).then(async connection => {
    if (voice !== active) {
      await connection.endSession();
      return;
    }
    active.connection = connection;
    connection.sendContextualUpdate(voiceContext());
    return connection;
  }).catch(async error => {
    if (voice !== active) return;
    await stopVoice();
    throw error;
  });
  active.finishPlan = plan.finish;
  return active.ready;
}
export async function stopVoice() {
  const current = voice;
  voice = undefined;
  current?.finishPlan();
  await current?.connection?.endSession().catch(() => {});
}
const unavailable = { text: 'Nie udało się połączyć z Kokosanką. Spróbuj ponownie albo sprawdź listę wydarzeń.' };

function localAnswer(question, prefs, guard, weather, request, language) {
  if (language === 'en') {
    if (!request && asksAboutWeather(question, language)) {
      return { text: weather?.current && !/\b(tomorrow|weekend|forecast)\b/i.test(question)
        ? `Gdańsk now: ${weather.current.temperature_2m}°C. Source: Open-Meteo.`
        : 'The forecast for that time is unavailable.' };
    }
    return { text: 'Could not connect to Kokosanka. Please try again.' };
  }
  const q = question.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
  const lead = 'Agent jest chwilowo niedostępny. Sprawdziłem lokalną bazę. ';
  if (/spacer/.test(q) && /\b(ps[a-z]*|psem)\b/.test(q)) {
    return { text: 'Nie ma w naszej bazie potwierdzonych spacerów z psem dla osób bez własnego psa.' };
  }
  if (!request && asksAboutWeather(question)) {
    const current = weather?.current;
    if (current && !/jutro|weekend|pojutrze/.test(q)) return {
      text: `Gdańsk teraz: ${current.temperature_2m}°C. Źródło: Open-Meteo.`,
    };
    return { text: 'Nie udało się pobrać prognozy dla podanego terminu.' };
  }
  const families = /dziec|rodzin|maluch|wnuk/.test(q);
  const music = /imprez|koncert|muzyk/.test(q);
  const evening = /wieczor/.test(q);
  if (families || music || evening || (request && /co (jest|sie dzieje|moge|mozna)|wydarze/.test(q))) {
    const pool = guard ? [...guard.ids.values()] : events.filter(event => event.startTime);
    const selected = pool.filter(event => {
      const description = [event.title, event.description].join(' ');
      if (families && (!/familijn|dla dzieci|dla rodzin|dziecięc/i.test(description) ||
          (event.category === 'kosciol' && !/msz|kosciol/.test(q)))) return false;
      if (music && !partyEvents.some(entry => entry.id === event.id)) return false;
      return !evening || (!dateOnly(event) && Number(clock.format(new Date(event.startTime)).slice(0, 2)) >= 18);
    }).sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).slice(0, prefs.simple ? 1 : 3);
    if (selected.length) return checkSelection({ ids: selected.map(e => e.id) }, {
      ids: new Map(selected.map(e => [e.id, e])), simple: prefs.simple, lead: lead + (guard?.lead ?? ''),
    });
    return { text: lead + (guard?.lead ?? '') + 'Nie znalazłem wydarzenia, które spełnia wszystkie te warunki.' };
  }
  const knownPlace = allPlaces.find(place => place.name.toLowerCase().split(/\s*\(/)[0].length > 5 &&
    question.toLowerCase().includes(place.name.toLowerCase().split(/\s*\(/)[0]));
  if (knownPlace && !guard) return {
    text: lead + [knownPlace.name, knownPlace.address, knownPlace.accessibility?.accessibilityNotes].filter(Boolean).join(' · '),
    ids: [knownPlace.id],
  };
  return unavailable;
}

function parseAnswer(message) {
  const marker = /(?:^|\n)\s*REKOMENDACJE:\s*([^\n]*)\s*$/i.exec(message);
  let ids = [...new Set(marker?.[1].split(',').map(id => id.trim()) ?? [])].filter(id => byId.has(id));
  // Agent korzystał z narzędzia szukaj_wydarzen zamiast znacznika: pokaż wyniki narzędzia.
  if (!ids.length) ids = agentTools.state.lastHits.map(event => event.id).filter(id => byId.has(id));
  return { text: marker ? message.slice(0, marker.index).trim() : message, ids: ids.slice(0, 3), more: ids.slice(3) };
}

function checkSelection(answer, guard) {
  if (!guard) return answer;
  const english = guard.language === 'en';
  const ids = [...(answer.ids ?? []), ...(answer.more ?? [])].filter(id => guard.ids.has(id))
    .slice(0, guard.simple ? 1 : 3);
  if (!ids.length) return { text: guard.lead + (english
    ? 'I could not find an event that meets all these requirements.'
    : 'Nie znalazłem wydarzenia, które spełnia wszystkie te warunki.') };
  const formatDay = english ? displayDayEnglish : displayDay;
  const lines = ids.map(id => {
    const event = guard.ids.get(id);
    const start = new Date(event.startTime);
    const time = dateOnly(event) ? (english ? 'check the start time' : 'godzina do sprawdzenia')
      : (english ? 'at ' : 'godz. ') + clock.format(start);
    const end = event.endTime ? new Date(event.endTime) : null;
    const when = end && day.format(start) !== day.format(end)
      ? english
        ? `From ${formatDay.format(start)}, ${time} to ${formatDay.format(end)} at ${clock.format(end)}. Check the organiser’s schedule for daily hours.`
        : `od ${formatDay.format(start)}, ${time} do ${formatDay.format(end)}, godz. ${clock.format(end)}. Godziny w poszczególne dni sprawdź w źródle`
      : formatDay.format(start) + ', ' + time;
    const price = event.pricePLN == null ? (english ? 'Price unknown' : 'Cena: brak danych')
      : event.pricePLN === 0 ? (english ? 'Free' : 'Za darmo')
      : english ? `${event.pricePLN} PLN` : money.format(event.pricePLN);
    const venue = [event.churchId ? null : event.venue, event.address].filter(Boolean).join(', ');
    return [event.title, when, venue, price].filter(Boolean).join(' · ');
  });
  return { text: guard.lead + lines.join('\n\n'), ids };
}

function answerAboutMass(question, prefs, language) {
  const date = todayInGdansk();
  const request = recommendationRequest(question, prefs, date, language);
  const search = massSearch(question, date, request.date, Object.keys(DISTRICTS));
  const matches = massEvents(search.from, search.through).filter(event => {
    const localHour = Number(event.startTime.slice(11, 13));
    return (!search.churchIds || search.churchIds.has(event.churchId)) &&
      (!search.roraty || event.title.startsWith('Roraty')) &&
      (!search.evening || localHour >= 18) && (!search.morning || localHour < 12);
  });
  const candidates = selectCandidates(request, matches, places, eventDay, clock, dateOnly) ?? matches;
  const limit = prefs.simple ? 1 : 3;
  const selected = search.churchIds?.size === 1 ? candidates.slice(0, limit) :
    candidates.filter((event, index) => candidates.findIndex(other => other.churchId === event.churchId) === index).slice(0, limit);
  if (!selected.length) return { text: language === 'en'
    ? 'No confirmed Mass matches these filters. Check the latest parish announcements.'
    : 'W bazie nie ma potwierdzonej mszy, która spełnia te warunki. Sprawdź bieżące ogłoszenia parafii.' };
  registerMasses(selected);
  return checkSelection({ ids: selected.map(e => e.id) }, {
    ids: new Map(selected.map(e => [e.id, e])), simple: prefs.simple, language,
    lead: language === 'en' ? 'According to the confirmed parish schedule:\n\n' : 'Według potwierdzonego rozkładu parafii:\n\n',
  });
}

function finish(answer) {
  if (!pending) return;
  const request = pending;
  pending = undefined;
  clearTimeout(request.timer);
  clearTimeout(request.settle);
  const result = answer === unavailable
    ? localAnswer(request.question, request.prefs, request.guard, request.weather, request.filters, request.language)
    : checkSelection(answer, request.guard);
  if (answer !== unavailable) rememberPlan(request.question, result);
  request.resolve(result);
}

function disconnect() {
  generation++;
  const previous = session;
  session = undefined;
  finish(unavailable);
  return previous?.endSession().catch(() => {});
}

export function resetAgent() {
  return disconnect();
}

export async function askAgent(question, prefs, language = 'pl') {
  if (pending) return { text: language === 'en' ? 'Wait for the reply to your previous question.' : 'Poczekaj chwilę na odpowiedź na poprzednie pytanie.' };
  const plan = asksToReadPlan(question) && readPlan();
  if (plan) return { ...plan, ids: plan.ids.filter(id => byId.has(id)) };
  if (asksAboutMass(question)) return answerAboutMass(question, prefs, language);
  if (session && sessionLanguage !== language) disconnect();
  const token = generation;
  return new Promise(resolve => {
    pending = { resolve, question, prefs, language, timer: setTimeout(disconnect, 30000), parts: [] };
    agentTools.state.lastHits = [];
    void (async () => {
      try {
        const request = recommendationRequest(question, prefs, today, language);
        const weatherAsked = asksAboutWeather(question, language);
        const weather = weatherAsked || request
          ? await weatherContext(today) : null;
        if (token !== generation) return;
        pending.weather = weather;
        pending.filters = request;
        if (request) {
          const date = request.date ?? today;
          const hours = weather?.nextHours?.filter(h => {
            const hour = Number(h.time.slice(11, 13));
            return h.time.startsWith(date) && (!request.around ||
              (hour >= Math.floor(request.around[0] / 60) && hour <= Math.floor(request.around[1] / 60)));
          });
          const dayForecast = weather?.forecast?.find(day => day.date === date);
          const rain = hours?.length
            ? hours.some(h => h.rainProbability >= 60 || h.code >= 51)
            : Boolean(dayForecast && (dayForecast.rainProbability >= 60 || dayForecast.code >= 51));
          if (rain) {
            request.indoor = true;
            request.date ??= date;
          }
          const candidates = selectCandidates(request, events, places, eventDay, clock, dateOnly);
          if (candidates) {
            pending.guard = {
              ids: new Map(candidates.map(event => [event.id, event])), simple: prefs.simple, language,
              lead: !rain ? '' : language === 'en'
                ? 'Rain is forecast, so I looked for indoor activities. '
                : 'Prognoza zapowiada opady, więc sprawdzam propozycje pod dachem. ',
            };
            if (!candidates.length) {
              finish({ ids: [] });
              return;
            }
          }
        }
        if (!session) {
          const connection = await Conversation.startSession({
            agentId, textOnly: true, connectionType: 'websocket', clientTools,
            onMessage: ({ role, message }) => {
              if (token !== generation || role !== 'agent' || !message.trim() || !pending ||
                kokosankaOpening.test(message) || kokosankaProgress.test(message)) return;
              // Agent może najpierw powiedzieć „sprawdzam…”, wywołać narzędzie i dopiero potem odpowiedzieć.
              // Zbieramy wypowiedzi i kończymy, gdy agent ucichnie, a żadne narzędzie nie pracuje.
              const request = pending;
              if (!request.sent) return; // powitanie agenta (first message) przed pytaniem
              request.parts.push(message.trim());
              const settle = () => {
                if (pending !== request) return;
                if (toolsBusy) { request.settle = setTimeout(settle, 400); return; }
                finish(parseAnswer(request.parts.join('\n')));
              };
              clearTimeout(request.settle);
              request.settle = setTimeout(settle, 1500);
            },
            onDisconnect: () => { if (token === generation) disconnect(); },
            onError: () => { if (token === generation) disconnect(); },
          });
          if (token !== generation) {
            await connection.endSession();
            return;
          }
          session = connection;
          sessionLanguage = language;
          session.sendContextualUpdate([
            kokosankaIdentity,
            `Baza aplikacji jest dostępna. ${dateContext()}`,
            'Rozmawiaj po polsku, krótko i konkretnie. Rekomenduj pozycje wyłącznie z danych aplikacji. Jeśli nic nie spełnia warunków, powiedz to wprost. Zamiennik tylko na prośbę. Dla kilku aktywności podaj plan w podanej kolejności, np. Park Kuźniczki i Joga Park. Przy pytaniu o spacer z psem bez własnego psa brak potwierdzonej oferty. Puppy Yoga nie jest spacerem.',
            'Uwzględnij filtry ceny i potrzeby dostępności. null oznacza brak danych, false oznacza potwierdzony brak, a true potwierdza udogodnienie. Wejście bez schodów nie oznacza podjazdu: podjazd potwierdzaj tylko z opisu. Warunki obiektu nie potwierdzają warunków konkretnego wydarzenia. Nie zgaduj godzin, adresu, ceny ani dostępności. Podaj źródło.',
            'Gdy polecasz pozycję lub odpowiadasz o konkretnej pozycji, zakończ osobną linią REKOMENDACJE: id1,id2. Użyj dokładnych identyfikatorów z danych. Bez dopasowania pomiń tę linię.',
            'Rozróżniaj imprezy taneczne i klubowe od koncertów. Podaj konkretne pasujące pozycje z datą i miejscem. Jeśli pytanie dotyczy konkretnej nocy, trzymaj się tego terminu. Przy braku terminu szukaj w nadchodzących datach. Pomiń archiwalne wzmianki bez terminu.',
            'Informacje o pogodzie podawaj tylko na podstawie prognozy przekazanej dla bieżącego pytania. Nie zakładaj pogody na podstawie pory roku.',
            context,
          ].join('\n'));
        }
        session.sendContextualUpdate(`Preferencje na tę odpowiedź: ${prefs.simple ? 'tryb prosty, jedna propozycja lub krótki plan' : 'widok podstawowy'}, ${prefs.free ? 'tylko bezpłatne' : 'bez filtra ceny'}, ${prefs.until === 'late' ? 'bez limitu godziny' : 'do godziny ' + prefs.until + ':00'}. Potrzeby: ${prefs.needs.map(id => preferences[id]).filter(Boolean).join(', ') || 'brak'}.`);
        const parties = partyContext(question);
        if (parties) session.sendContextualUpdate(parties);
        if (weatherAsked && weather?.context) session.sendContextualUpdate(weather.context);
        if (pending.guard) {
          session.sendContextualUpdate(`Dla bieżącej wiadomości obowiązuje ścisły filtr aplikacji. Poleć wyłącznie pasujące pozycje z tej listy ID: ${JSON.stringify([...pending.guard.ids.keys()])}. Wybierz adekwatne do rodzaju aktywności, użyj REKOMENDACJE: id1,id2. Jeśli żadna kandydatura nie pasuje do intencji, pomiń REKOMENDACJE. Nie zamieniaj prośby o konkretną aktywność na inną.`);
        } else {
          session.sendContextualUpdate('W bieżącym pytaniu nie narzucono listy dopuszczalnych ID. Nie używaj filtrów z wcześniejszej wiadomości, chyba że rozmówca do nich nawiązuje.');
        }
        if (language === 'en') session.sendContextualUpdate(kokosankaEnglish);
        session.sendContextualUpdate([planInstruction, planContext()].filter(Boolean).join('\n'));
        pending.sent = true;
        session.sendUserMessage(question);
      } catch {
        if (token === generation) disconnect();
      }
    })();
  });
}
