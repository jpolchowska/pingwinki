// Narzędzia klienta dla agenta ElevenLabs (te same nazwy i parametry co w panelu agenta).
// Agent dostaje wyniki z katalogu wydarzeń i z rozkładów cyklicznych.
import { isMassCategory } from './recurring-masses.js';

import { weatherContext } from './weather.js';

const zone = 'Europe/Warsaw';
const dayFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: zone });
const clockFmt = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: zone });
const labelFmt = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zone });
const money = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });

export const todayInGdansk = () => dayFmt.format(new Date());
export const nowInGdansk = () => clockFmt.format(new Date());

const isDateOnly = e => !e.endTime && e.startTime?.includes('T00:00:00');
const dayOf = iso => dayFmt.format(new Date(iso));
const minutes = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const addDays = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const directions = (destination, origin) => {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('travelmode', 'transit');
  url.searchParams.set('destination', typeof destination === 'string' ? destination : `${destination.lat},${destination.lon}`);
  if (origin) url.searchParams.set('origin', `${origin.lat},${origin.lon}`);
  return url.href;
};

// Dzielnice Gdańska (współrzędne z OpenStreetMap / Photon) – działa od razu, bez internetu.
export const DISTRICTS = {
  'aniolki': [54.3665, 18.6291], 'bretowo': [54.3741, 18.5677], 'brzezno': [54.4073, 18.6373],
  'chelm': [54.338, 18.6187], 'jasien': [54.3401, 18.56], 'kokoszki': [54.3548, 18.4912],
  'krakowiec': [54.3604, 18.7357], 'letnica': [54.3896, 18.6518], 'matarnia': [54.3763, 18.5084],
  'mlyniska': [54.3783, 18.6331], 'nowy port': [54.3999, 18.6688], 'oliwa': [54.4088, 18.5568],
  'olszynka': [54.3366, 18.6709], 'orunia gorna': [54.3129, 18.6083], 'orunia': [54.3243, 18.6345],
  'osowa': [54.4301, 18.4699], 'piecki': [54.3578, 18.5803], 'migowo': [54.3578, 18.5803], 'morena': [54.3578, 18.5803],
  'przerobka': [54.3576, 18.6836], 'przymorze': [54.4007, 18.5766], 'rudniki': [54.35, 18.6983],
  'siedlce': [54.3487, 18.6161], 'stogi': [54.3611, 18.7128], 'strzyza': [54.3869, 18.5829],
  'suchanino': [54.3558, 18.6072], 'stare miasto': [54.3544, 18.6501], 'glowne miasto': [54.3485, 18.6535],
  'srodmiescie': [54.3485, 18.6535], 'centrum': [54.3485, 18.6535], 'ujescisko': [54.331, 18.5844], 'lostowice': [54.331, 18.5844],
  'vii dwor': [54.3881, 18.5712], 'wrzeszcz': [54.3818, 18.6055], 'wyspa sobieszewska': [54.3343, 18.8785],
  'sobieszewo': [54.3343, 18.8785], 'wzgorze mickiewicza': [54.3434, 18.6083], 'zaspa': [54.3923, 18.5916],
  'zabianka': [54.4208, 18.5685], 'jelitkowo': [54.4204, 18.5831], 'kielpinek': [54.3532, 18.5279],
  'dolne miasto': [54.3422, 18.6609], 'biskupia gorka': [54.3462, 18.6413],
};

async function geocodeInGdansk(place, knownPlaces = []) {
  const key = fold(place).replace(/^(na|w|we|z|ze|od)\s+/, '').trim();
  // najdłuższe dopasowanie wygrywa („orunia górna” przed „orunia”)
  const names = Object.keys(DISTRICTS).sort((a, b) => b.length - a.length);
  const stem = s => s.split(' ').map(w => w.slice(0, Math.max(4, w.length - 2))).join(' '); // „oruni” ≈ „orunia”
  const district = names.find(name => key.includes(name)) ?? names.find(name => key.includes(stem(name)));
  if (district) return { lat: DISTRICTS[district][0], lon: DISTRICTS[district][1] };
  const venue = knownPlaces.find(p => p.latitude != null && key.length > 3 && fold(p.name).includes(key));
  if (venue) return { lat: venue.latitude, lon: venue.longitude };
  try {
    const url = new URL('https://photon.komoot.io/api/');
    Object.entries({ q: `${place} Gdańsk`, limit: '1', bbox: '18.40,54.27,18.95,54.45' }).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const hit = (await res.json()).features?.[0];
    if (hit) return { lat: hit.geometry.coordinates[1], lon: hit.geometry.coordinates[0] };
  } catch {}
  const ask = async q => {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    Object.entries({ format: 'json', limit: '1', countrycodes: 'pl', viewbox: '18.40,54.45,18.95,54.27', bounded: '1', q })
      .forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url, { headers: { 'Accept-Language': 'pl' }, signal: AbortSignal.timeout(6000) });
    const [hit] = await res.json();
    return hit ? { lat: Number(hit.lat), lon: Number(hit.lon) } : null;
  };
  try { return await ask(`${place}, Gdańsk`) ?? await ask(place); } catch { return null; }
}

const myLocation = () => new Promise(resolve => {
  if (!navigator.geolocation) return resolve(null);
  navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
    () => resolve(null), { timeout: 8000 });
});

// ---- Pogoda (Open-Meteo przez weather.js) ----
const sky = code => code === 0 ? 'bezchmurnie' : code <= 3 ? 'pochmurno' : code <= 48 ? 'mgła' : code <= 57 ? 'mżawka'
  : code <= 67 ? 'deszcz' : code <= 77 ? 'śnieg' : code <= 82 ? 'przelotny deszcz' : code <= 86 ? 'przelotny śnieg' : 'burza';
const degrees = t => {
  const n = Math.round(t), a = Math.abs(n), word = a === 1 ? 'stopień' : [2, 3, 4].includes(a % 10) && ![12, 13, 14].includes(a % 100) ? 'stopnie' : 'stopni';
  return `${n < 0 ? 'minus ' : ''}${a} ${word}`;
};

/** Czy w danym dniu i godzinach ma padać. null = brak danych. */
export async function rainExpected(date, fromMin = 0, toMin = 24 * 60) {
  const w = await weatherContext(todayInGdansk());
  if (!w.current) return null;
  const hours = w.nextHours.filter(h => h.time.startsWith(date) && minutes(h.time.slice(11, 16)) >= fromMin && minutes(h.time.slice(11, 16)) <= toMin);
  if (hours.length) return hours.some(h => h.rainProbability >= 60 || h.code >= 51);
  const day = w.forecast.find(d => d.date === date);
  return day ? day.rainProbability >= 60 || day.code >= 51 : null;
}

/** Jedno zdanie do powitania, np. „W Gdańsku jest teraz 3 stopnie, pochmurno.” Pusty tekst, gdy brak danych. */
export async function weatherGreeting() {
  try {
    const w = await weatherContext(todayInGdansk());
    if (!w.current) return '';
    const rain = w.nextHours.slice(0, 6).some(h => h.rainProbability >= 60 || h.code >= 51);
    return `W Gdańsku jest teraz ${degrees(w.current.temperature_2m)}, ${sky(w.current.weather_code)}` +
      (rain ? ', a w najbliższych godzinach może padać, więc chętnie poszukam czegoś pod dachem.' : '.');
  } catch { return ''; }
}

// Słowa, których używają ludzie (i agent) -> kategorie z events.json.
const CATEGORY_WORDS = {
  muzyka: ['muzyk', 'koncert', 'jazz', 'rock', 'chor', 'piosenk', 'music', 'concert'],
  kultura: ['kultur', 'sztuk', 'wystaw', 'muze', 'galeri', 'zwiedz', 'histori'],
  teatr: ['teatr', 'spektakl', 'przedstawien', 'theatre', 'theater'],
  kino: ['kino', 'film', 'seans', 'cinema', 'movie'],
  sport: ['sport', 'ruch', 'bieg', 'rower', 'basen', 'plywan', 'fitness', 'trening', 'gimnast', 'joga', 'yoga', 'mors'],
  warsztaty: ['warsztat', 'rekodziel', 'tworz', 'workshop', 'craft', 'zajec'],
  dzieci: ['dziec', 'rodzin', 'malu', 'kids', 'family'],
  seniorzy: ['senior', '60+', 'emeryt'],
  imprezy: ['impre', 'potancz', 'tanc', 'klub', 'party', 'dj'],
  nauka: ['nauk', 'wyklad', 'science', 'lecture'],
  spoleczne: ['spoleczn', 'sasiedz', 'wolontar', 'spotkan', 'poznac ludzi', 'ludzi'],
  networking: ['networking', 'poznac ludzi', 'ludzi'],
  kosciol: ['kosci', 'msza', 'religi', 'church'],
  szkolenie: ['szkoleni', 'kurs', 'training'],
};
const categoriesFor = word => {
  const w = fold(word).trim();
  if (!w) return [];
  const hits = Object.entries(CATEGORY_WORDS).filter(([cat, words]) => w.includes(cat) || words.some(x => w.includes(x))).map(([cat]) => cat);
  return hits.length ? hits : [w];
};

// Miejsca z OpenStreetMap (Overpass API) dla szukaj_w_poblizu.
// q = słowo kategorii dla Nominatim, filter = to samo dla Overpass (zapas).
const NEARBY_KINDS = [
  { key: 'kawiarnia', q: 'cafe', words: ['kaw', 'cafe', 'coffee', 'herbat', 'ciast', 'desser'], filter: '["amenity"="cafe"]' },
  { key: 'jedzenie', q: 'restaurant', words: ['jedz', 'obiad', 'restaur', 'zjesc', 'lunch', 'kolacj', 'bar', 'pizz', 'food', 'gloda'], filter: '["amenity"~"^(restaurant|fast_food|food_court)$"]' },
  { key: 'toaleta', q: 'toilets', words: ['toalet', 'wc', 'ubikac', 'toilet'], filter: '["amenity"="toilets"]' },
  { key: 'ławka', q: 'bench', words: ['lawk', 'usiasc', 'odpocz', 'bench'], filter: '["amenity"="bench"]' },
  { key: 'apteka', q: 'pharmacy', words: ['aptek', 'lek', 'pharmac'], filter: '["amenity"="pharmacy"]' },
  { key: 'plac zabaw', q: 'playground', words: ['plac zabaw', 'zabaw', 'playground', 'hustaw'], filter: '["leisure"="playground"]' },
  { key: 'muzeum', q: 'museum', words: ['muze', 'museum'], filter: '["tourism"="museum"]' },
  { key: 'biblioteka', q: 'library', words: ['bibliot', 'ksiaz', 'library'], filter: '["amenity"="library"]' },
  { key: 'park', q: 'park', words: ['park', 'spacer', 'ogrod', 'zielen', 'las', 'walk'], filter: '["leisure"~"^(park|garden)$"]["name"]' },
];

// Konkretne miejsce po nazwie (uczelnia, dworzec, park naukowy…) – nazwa i adres z OpenStreetMap.
async function findPlace(name) {
  if (!String(name).trim()) return null;
  const url = new URL('https://nominatim.openstreetmap.org/search');
  Object.entries({
    format: 'jsonv2', q: `${name}, Gdańsk`, limit: '1', addressdetails: '1', countrycodes: 'pl',
    viewbox: '18.40,54.45,18.95,54.27', bounded: '1',
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers: { 'Accept-Language': 'pl' }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const [hit] = await res.json();
  if (!hit) return null;
  const a = hit.address ?? {};
  return {
    name: hit.name || name,
    address: [[a.road, a.house_number].filter(Boolean).join(' '), a.suburb ?? a.quarter ?? a.city_district].filter(Boolean).join(', '),
    lat: Number(hit.lat), lon: Number(hit.lon),
    link: `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,
  };
}

// Główne źródło: Nominatim (OpenStreetMap). Szybkie, podaje godziny otwarcia i dostęp dla wózka.
async function nominatimNearby(kind, { lat, lon }, radius) {
  const dLat = radius / 111320, dLon = radius / (111320 * Math.cos(lat * Math.PI / 180));
  const url = new URL('https://nominatim.openstreetmap.org/search');
  Object.entries({
    format: 'jsonv2', q: kind.q, bounded: '1', limit: '15', extratags: '1', addressdetails: '1',
    viewbox: [lon - dLon, lat + dLat, lon + dLon, lat - dLat].join(','),
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { headers: { 'Accept-Language': 'pl' }, signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return (await res.json()).map(h => ({
    name: h.name || null, lat: Number(h.lat), lon: Number(h.lon),
    street: [h.address?.road, h.address?.house_number].filter(Boolean).join(' '),
    hours: h.extratags?.opening_hours, wheelchair: h.extratags?.wheelchair,
    link: `https://www.openstreetmap.org/${h.osm_type}/${h.osm_id}`,
  }));
}

// Zapas: Overpass API (bywa przeciążone).
async function overpassNearby(kind, { lat, lon }, radius) {
  const query = `[out:json][timeout:8];nwr${kind.filter}(around:${radius},${lat},${lon});out center tags 40;`;
  for (const endpoint of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    try {
      const res = await fetch(endpoint, { method: 'POST', body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      return ((await res.json()).elements ?? []).map(el => {
        const t = el.tags ?? {};
        return {
          name: t.name || null, lat: el.lat ?? el.center?.lat, lon: el.lon ?? el.center?.lon,
          street: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '),
          hours: t.opening_hours, wheelchair: t.wheelchair, link: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        };
      });
    } catch {}
  }
  return null;
}

const openTab = url => {
  // Bez 'noopener' w window.open: z nim przeglądarka zawsze zwraca null, nawet gdy karta się otworzyła.
  const tab = window.open(url, '_blank');
  if (!tab) return false; // naprawdę zablokowane
  try { tab.opener = null; } catch {}
  return true;
};

/**
 * @param {object} deps
 * @param {Array} deps.events  rekordy z events.json (już bez minionych)
 * @param {Map}   deps.places  id miejsca -> rekord z places.json
 * @param {(ids: string[], opts: {map: boolean}) => void} deps.onShow  pokazuje wyniki w aplikacji
 * @param {(origin: {lat:number, lon:number}, name: string) => void} [deps.onOrigin]
 */
export function createTools({ events, places, onShow, onOrigin, massEvents, shownMasses, onMassHits }) {
  const state = { origin: null, originName: '', lastHits: [], lastNearby: [], lastRoute: null, lastPlan: null };
  const byId = id => {
    const key = String(id).trim();
    return shownMasses?.get(key) ?? events.find(e => e.id === key);
  };
  const pointOf = e => {
    const venue = places.get(e.venueId);
    const lat = e.latitude ?? venue?.latitude, lon = e.longitude ?? venue?.longitude;
    return lat != null && lon != null ? { lat, lon } : null;
  };
  const addressOf = e => e.address ?? places.get(e.venueId)?.address ?? null;

  function describe(e) {
    const venue = places.get(e.venueId);
    const access = { ...(venue?.accessibility ?? {}), ...Object.fromEntries(Object.entries(e.accessibility ?? {}).filter(([, v]) => v != null)) };
    const flag = v => v === true ? 'tak' : v === false ? 'nie' : 'brak danych';
    const start = new Date(e.startTime), end = e.endTime ? new Date(e.endTime) : null;
    const when = end && end - start > 24 * 3600e3
      ? `trwa od ${labelFmt.format(start)} do ${labelFmt.format(end)}; godziny w danym dniu: brak danych, sprawdź w źródle`
      : isDateOnly(e) ? `${labelFmt.format(start)}, godzina: brak danych`
      : `${labelFmt.format(start)}, ${clockFmt.format(start)}${end ? `–${clockFmt.format(end)}` : ''}`;
    const p = pointOf(e);
    const distance = state.origin && p ? `${km(state.origin, p).toFixed(1).replace('.', ',')} km od punktu startu` : state.origin ? 'brak danych' : 'nie ustawiono punktu startu';
    return [
      `id: ${e.id}`,
      `co: ${e.title}`,
      `kategoria: ${e.category}`,
      `kiedy: ${when}`,
      `gdzie: ${[e.venue, addressOf(e)].filter(Boolean).join(', ') || 'brak danych'}`,
      `cena: ${e.pricePLN == null ? 'brak danych' : e.pricePLN === 0 ? 'za darmo' : money.format(e.pricePLN)}`,
      `odległość: ${distance}`,
      `pod dachem: ${flag(e.indoor)}`,
      `dostępność: wózek ${flag(access.wheelchair)}, wejście bez schodów ${flag(access.stepFreeEntrance)}, winda ${flag(access.elevator)}, toaleta dostosowana ${flag(access.accessibleToilet)}${access.accessibilityNotes ? `; uwagi: ${access.accessibilityNotes}` : ''}`,
      `opis: ${e.description || 'brak'}`,
    ].join(' | ');
  }

  // ---- Plan dnia: liczy kod, nie model (nic się nie nakłada, nic nie jest wymyślone) ----
  const DEFAULT_LEN = 90; // min – gdy źródło nie podaje godziny końca
  const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const ceil5 = m => Math.max(5, Math.ceil(m / 5) * 5);
  const startMinOf = e => minutes(clockFmt.format(new Date(e.startTime)));
  const priceText = e => e.pricePLN == null ? 'cena: brak danych' : e.pricePLN === 0 ? 'za darmo' : money.format(e.pricePLN);
  // Szacunek z odległości: pieszo do 1,2 km, dalej komunikacja (10 min dojście/czekanie + ~18 km/h).
  function travel(a, b) {
    if (!a || !b) return null;
    const d = km(a, b);
    return d < 1.2
      ? { mode: 'pieszo', min: ceil5(d * 1.3 / 4.5 * 60), d }
      : { mode: 'komunikacją miejską', min: ceil5(10 + d * 1.3 / 18 * 60), d };
  }

  function buildPlan(opt) {
    const date = opt.data;
    const nowMin = date === todayInGdansk() ? ceil5(minutes(nowInGdansk())) : 0;
    const fromMin = Math.max(opt.od, nowMin), toMin = opt.do;
    const cats = [...new Set(String(opt.zainteresowania ?? '').split(',').map(s => s.trim()).filter(Boolean).flatMap(categoriesFor))];
    const matches = e => cats.some(c => fold(e.category).includes(c) || fold(e.title).includes(c));
    let unknownPrice = 0;
    // Wydarzenie wielodniowe (np. wystawa) trwające w tym dniu = punkt „elastyczny”: wizyta ok. 1 h w dowolnej porze.
    const isFlex = e => e.endTime && new Date(e.endTime) - new Date(e.startTime) > 12 * 3600e3 &&
      dayOf(e.startTime) <= date && dayOf(e.endTime) > date;
    const pool = events.filter(e => {
      if (!e.startTime || isDateOnly(e)) return false;
      if (!isFlex(e) && (dayOf(e.startTime) !== date || (e.endTime && new Date(e.endTime) - new Date(e.startTime) > 12 * 3600e3))) return false;
      if (opt.excluded.includes(e.id)) return false;
      if (opt.pod_dachem && e.indoor !== true) return false;
      // Przy budżecie 0 zł tylko potwierdzone darmowe. Przy większym budżecie nieznana cena zostaje, ale z ostrzeżeniem.
      if (opt.budzet === 0 && e.pricePLN == null) { unknownPrice++; return false; }
      if (opt.max_km && state.origin) { const p = pointOf(e); if (!p || km(state.origin, p) > opt.max_km) return false; }
      return true;
    });

    const items = [];
    let t = fromMin, pos = state.origin, spent = 0, hadBreak = !opt.przerwy;
    const evCount = () => items.filter(i => i.type === 'event').length;
    while (evCount() < 4) {
      const flexUsed = items.filter(i => i.flex).length;
      const options = pool.filter(e => !items.some(i => i.e === e)).map(e => {
        const tr = travel(pos, pointOf(e));
        const arrive = t + (tr?.min ?? 20);
        const flex = isFlex(e);
        if (flex && flexUsed >= 2) return null;
        // punkt elastyczny: zaczynamy po dojeździe, tylko w rozsądnych godzinach 10–17 (godziny otwarcia: brak danych)
        const s = flex ? ceil5(arrive) : startMinOf(e);
        if (flex && (s < 10 * 60 || s > 17 * 60)) return null;
        const end = flex ? s + 60 : e.endTime ? minutes(clockFmt.format(new Date(e.endTime))) : s + DEFAULT_LEN;
        if (s < arrive || end > toMin || end <= s) return null;
        if (opt.budzet != null && spent + (e.pricePLN ?? 0) > opt.budzet) return null;
        const score = (s - arrive) + (tr?.min ?? 20) * 1.5 - (matches(e) ? 120 : 0) + (flex ? 40 : 0) + (e.pricePLN == null ? 20 : 0);
        return { e, s, end, tr, arrive, flex, score };
      }).filter(Boolean).sort((a, b) => a.score - b.score);
      const pick = options[0];
      if (!pick) break;
      const gap = pick.s - pick.arrive;
      const lunchTime = t >= 11 * 60 + 30 && t <= 15 * 60;
      if (!hadBreak && gap >= 45 && (lunchTime || evCount() > 0)) {
        const lunch = t >= 11 * 60 + 30 && t <= 15 * 60;
        items.push({ type: 'break', start: t, end: t + Math.min(60, gap - 5), label: lunch ? 'przerwa na obiad' : 'przerwa na kawę i odpoczynek' });
        hadBreak = true;
      }
      items.push({ type: 'event', ...pick });
      t = pick.end;
      pos = pointOf(pick.e) ?? pos;
      spent += pick.e.pricePLN ?? 0;
    }

    // Plan B na deszcz: zamiennik pod dachem o podobnej porze dla punktów na zewnątrz / bez danych.
    const planB = opt.pod_dachem ? [] : items.filter(i => i.type === 'event' && i.e.indoor !== true).map(i => {
      const alt = events.find(e => e.indoor === true && e.startTime && !isDateOnly(e) && dayOf(e.startTime) === date &&
        !items.some(x => x.e === e) && Math.abs(startMinOf(e) - i.s) <= 60 &&
        (opt.budzet == null || (e.pricePLN != null && spent - (i.e.pricePLN ?? 0) + e.pricePLN <= opt.budzet)));
      return { from: i.e, alt };
    });
    return { items, spent, unknownPrice, planB, fromMin, toMin, cats };
  }

  function planText(opt, plan, changed = '') {
    const evs = plan.items.filter(i => i.type === 'event');
    const head = `Plan dnia: ${labelFmt.format(new Date(`${opt.data}T12:00:00Z`))}, ${hhmm(plan.fromMin)}–${hhmm(plan.toMin)}, start: ${state.originName || 'nie ustawiono (odległości nieznane)'}` +
      `${opt.budzet != null ? `, budżet ${opt.budzet} zł` : ''}${opt.pod_dachem ? ', tylko pod dachem' : ''}${opt.max_km ? `, do ${opt.max_km} km od startu` : ''}.`;
    if (!evs.length) {
      return [changed, head, 'Nie da się ułożyć planu: w bazie nie ma wydarzeń z godziną, które mieszczą się w tych warunkach.',
        plan.unknownPrice ? `Pominięto ${plan.unknownPrice} wydarzeń bez podanej ceny.` : '',
        'Powiedz to szczerze i zaproponuj zmianę: inne godziny, inny dzień, większy budżet albo szukaj_wydarzen z dni = 7.'].filter(Boolean).join('\n');
    }
    let n = 0;
    const lines = plan.items.map(i => {
      if (i.type === 'break') return `☕ ${hhmm(i.start)}–${hhmm(i.end)} ${i.label} (miejsce w pobliżu mogę znaleźć przez szukaj_w_poblizu)`;
      n++;
      const tr = i.tr ? `dojazd: ok. ${i.tr.min} min ${i.tr.mode}, ${i.tr.d.toFixed(1).replace('.', ',')} km (szacunek)` : 'dojazd: brak danych';
      const note = i.flex
        ? ` (wizyta ok. 1 h; wydarzenie trwa do ${labelFmt.format(new Date(i.e.endTime))}, godziny otwarcia w tym dniu: brak danych – sprawdź w źródle)`
        : i.e.endTime ? '' : ' (koniec: brak danych w źródle, w planie przyjęto ok. 1,5 h)';
      return `${n}. ${hhmm(i.s)}–${hhmm(i.end)}${note} | ${i.e.title} | ` +
        `${[i.e.venue, addressOf(i.e)].filter(Boolean).join(', ') || 'miejsce: brak danych'} | ${priceText(i.e)} | ${tr} | pod dachem: ${i.e.indoor === true ? 'tak' : i.e.indoor === false ? 'nie' : 'brak danych'} | id: ${i.e.id}`;
    });
    const b = plan.planB.map(x => x.alt
      ? `Plan B: zamiast „${x.from.title}” → „${x.alt.title}”, ${clockFmt.format(new Date(x.alt.startTime))}, ${x.alt.venue ?? 'miejsce: brak danych'}, ${priceText(x.alt)} (id: ${x.alt.id})`
      : `Plan B: dla „${x.from.title}” brak zamiennika pod dachem o tej porze.`);
    return [
      changed, head, ...lines,
      `Koszt razem: ${money.format(plan.spent)}${evs.some(i => i.e.pricePLN == null) ? ' + punkty z nieznaną ceną (źródło nie podaje ceny – powiedz, żeby sprawdzić przed wyjściem)' : ''}.`,
      plan.unknownPrice ? `Pominięto ${plan.unknownPrice} wydarzeń, bo źródło nie podaje ceny.` : '',
      ...b,
      'Plan jest już na ekranie i na mapie. Opowiedz go krótko, godziny mów naturalnie. Czas dojazdu to szacunek z odległości – nie podawaj numerów linii; dokładną trasę otworzy prowadz_do.',
    ].filter(Boolean).join('\n');
  }

  function runPlan(opt, changed) {
    const plan = buildPlan(opt);
    state.plan = { opt, plan };
    const ids = plan.items.filter(i => i.type === 'event').map(i => i.e.id);
    state.lastHits = plan.items.filter(i => i.type === 'event').map(i => i.e);
    // Plan z ZAPLANOWANYMI godzinami (z przerwami) – do zapisania w „Mój plan” i w kalendarzu telefonu.
    state.lastPlan = ids.length ? {
      date: opt.data,
      items: plan.items.map(i => i.type === 'event'
        ? { id: i.e.id, title: i.e.title, start: hhmm(i.s), end: hhmm(i.end) }
        : { id: null, title: i.label[0].toUpperCase() + i.label.slice(1), start: hhmm(i.start), end: hhmm(i.end) }),
    } : null;
    // plan: true → na mapie numerowane punkty i linia od startu w kolejności planu
    if (ids.length) onShow?.(ids, { map: true, plan: true, origin: state.origin, dayPlan: state.lastPlan });
    return planText(opt, plan, changed);
  }

  const tools = {
    ustaw_start: async ({ miejsce = '' } = {}) => {
      const here = /moja lokalizacja|tutaj|gdzie jestem|my location|here/i.test(miejsce);
      const point = here ? await myLocation() : await geocodeInGdansk(miejsce, [...places.values()]);
      if (!point) return `Nie udało się znaleźć miejsca "${miejsce}". Poproś o nazwę dzielnicy, ulicy albo przystanku.`;
      state.origin = point;
      state.originName = miejsce;
      onOrigin?.(point, miejsce);
      return `Ustawiono punkt startu: ${miejsce}. Odległości w wynikach będą liczone od tego miejsca.`;
    },

    szukaj_wydarzen: async (p = {}) => {
      const from = /^\d{4}-\d{2}-\d{2}$/.test(p.data ?? '') ? p.data : todayInGdansk();
      const to = addDays(from, Math.max(1, Math.min(14, Number(p.dni) || 1)) - 1);
      const budget = p.budzet_max === '' || p.budzet_max == null ? null : Number(p.budzet_max);
      const words = String(Array.isArray(p.kategorie) ? p.kategorie.join(',') : p.kategorie ?? '').split(',').map(s => s.trim()).filter(Boolean);
      const cats = [...new Set(words.flatMap(categoriesFor))];
      const massCategories = cats.filter(isMassCategory);
      const datePool = massCategories.length ? [...events, ...(massEvents?.(from, to) ?? [])] : events;
      const fromMin = p.od_godziny ? minutes(p.od_godziny) : null;
      const toMin = p.do_godziny ? minutes(p.do_godziny) : null;
      const nowMin = minutes(nowInGdansk());
      let unknownPrice = 0;

      let hits = datePool.filter(e => {
        if (!e.startTime) return false;
        const first = dayOf(e.startTime), last = e.endTime ? dayOf(e.endTime) : first;
        if (first > to || last < from) return false;
        const multiDay = e.endTime && new Date(e.endTime) - new Date(e.startTime) > 24 * 3600e3;
        if (!isDateOnly(e) && !multiDay) {
          const startMin = minutes(clockFmt.format(new Date(e.startTime)));
          if (first === todayInGdansk() && startMin < nowMin - 30 && !e.endTime) return false; // już się zaczęło
          if (fromMin != null && startMin < fromMin) return false;
          if (toMin != null && startMin > toMin) return false;
        }
        if (p.tylko_pod_dachem === true || p.tylko_pod_dachem === 'true') { if (e.indoor !== true) return false; }
        if (cats.length && !cats.some(c => {
          if (e.churchId) return isMassCategory(c) && (!c.startsWith('rorat') || fold(e.title).startsWith('roraty'));
          return fold(e.category).includes(c) || fold(e.title).includes(c);
        })) return false;
        if (budget != null && !Number.isNaN(budget)) {
          if (e.pricePLN == null) { unknownPrice++; return false; }
          if (e.pricePLN > budget) return false;
        }
        return true;
      });

      const total = hits.length;
      hits = hits.map(e => ({ e, d: state.origin && pointOf(e) ? km(state.origin, pointOf(e)) : null }))
        .sort((a, b) => state.origin
          ? (a.d ?? 999) - (b.d ?? 999) || a.e.startTime.localeCompare(b.e.startTime)
          : a.e.startTime.localeCompare(b.e.startTime))
        .slice(0, 5).map(x => x.e);
      state.lastHits = hits;
      onMassHits?.(hits.filter(e => e.churchId));
      onShow?.(hits.map(e => e.id), { map: false });

      if (!hits.length) {
        // Podpowiedź dla agenta: czy w najbliższym tygodniu jest coś z tej kategorii.
        let later = '';
        if (cats.length && from === to) {
          const soon = events.filter(e => e.startTime && dayOf(e.startTime) > to && dayOf(e.startTime) <= addDays(from, 7) &&
            cats.some(c => fold(e.category).includes(c) || fold(e.title).includes(c)));
          if (soon.length) later = ` W ciągu 7 dni pasuje ${soon.length} wydarzeń, najbliższe: ${labelFmt.format(new Date(soon.sort((a, b) => a.startTime.localeCompare(b.startTime))[0].startTime))}. Możesz zaproponować szukanie z parametrem dni = 7.`;
        }
        return `Brak wydarzeń w bazie dla tych warunków (od ${from} do ${to}).` +
          (unknownPrice ? ` ${unknownPrice} wydarzeń pominięto, bo źródło nie podaje ceny.` : '') + later +
          ' Powiedz to szczerze i zaproponuj zmianę warunków (inny dzień, godziny, budżet, kategoria).';
      }
      return [
        `Znaleziono ${total} wydarzeń, oto ${hits.length} najlepiej pasujących${state.origin ? ' (najbliższe punktu startu)' : ''}. Wyniki są już widoczne na ekranie.`,
        unknownPrice ? `Pominięto ${unknownPrice} wydarzeń bez podanej ceny.` : '',
        'Podawaj wyłącznie te dane. „brak danych” oznacza, że źródło tego nie podaje.',
        ...hits.map(describe),
      ].filter(Boolean).join('\n');
    },

    pokaz_na_mapie: async ({ ids = '' } = {}) => {
      const picked = String(ids).split(',').map(byId).filter(Boolean);
      if (!picked.length) return 'Nie znaleziono tych wydarzeń w bazie.';
      onShow?.(picked.map(e => e.id), { map: true });
      return `Pokazano na mapie: ${picked.map(e => e.title).join('; ')}.`;
    },

    prowadz_do: async ({ id = '' } = {}) => {
      const e = byId(id);
      if (!e) return 'Nie znaleziono tego wydarzenia w bazie.';
      const dest = pointOf(e) ?? addressOf(e);
      if (!dest) return 'Brak adresu w źródle – nie mogę wyznaczyć trasy. Zaproponuj otwarcie strony źródłowej.';
      const url = directions(dest, state.origin);
      const opened = openTab(url);
      // Gdy przeglądarka zablokuje okno, na ekranie pojawia się duży przycisk „Otwórz trasę” (kliknięcie zawsze działa).
      if (!opened) state.lastRoute = url; // czat: przycisk „Otwórz trasę” pod odpowiedzią
      onShow?.([e.id], { map: true, route: opened ? undefined : url });
      return opened
        ? `Otworzono nawigację Google Maps (komunikacja miejska) do: ${e.venue ?? e.title}. Szczegóły trasy użytkownik widzi w Google Maps – nie podawaj ich z pamięci.`
        : 'Przeglądarka nie pozwoliła otworzyć okna sama. Na ekranie jest teraz duży przycisk „Otwórz trasę w Google Maps” – powiedz, żeby go nacisnął.';
    },

    prowadz_do_miejsca: async ({ miejsce = '' } = {}) => {
      // Najpierw szukamy miejsca w OpenStreetMap: adres podajemy tylko ze źródła, nigdy z pamięci modelu.
      const place = await findPlace(miejsce).catch(() => null);
      const url = directions(place ? { lat: place.lat, lon: place.lon } : `${miejsce}, Gdańsk`, state.origin);
      const opened = openTab(url);
      state.lastRoute = url;
      // Przycisk zawsze: w czacie przeglądarka zwykle blokuje samodzielne otwieranie okien.
      onShow?.([], { route: url });
      const where = place
        ? `Miejsce według OpenStreetMap: ${place.name}${place.address ? `, ${place.address}` : ''} (źródło: ${place.link}). Podaj tylko ten adres – jeśli brak ulicy, powiedz, że źródło jej nie podaje.`
        : `Nie znalazłam „${miejsce}” w OpenStreetMap. NIE podawaj adresu z pamięci – trasa w Google Maps szuka tylko po nazwie.`;
      return `${where} ${opened ? 'Otworzono nawigację Google Maps (komunikacja miejska).' : 'Przeglądarka nie otworzyła okna sama.'} Na ekranie jest przycisk „Otwórz trasę w Google Maps”. Szczegółów trasy (linie, przystanki, czas) nie podawaj z pamięci.`;
    },

    szukaj_w_poblizu: async (p = {}) => {
      const asked = String(p.rodzaj ?? p.typ ?? p.co ?? p.kategoria ?? p.zapytanie ?? '');
      const kind = NEARBY_KINDS.find(k => fold(asked).includes(fold(k.key)) || k.words.some(w => fold(asked).includes(w)));
      if (!kind) return `Nie umiem szukać „${asked}”. Mogę znaleźć: ${NEARBY_KINDS.map(k => k.key).join(', ')}.`;
      if (p.miejsce) await tools.ustaw_start({ miejsce: p.miejsce });
      if (!state.origin) return 'Nie znam punktu startu. Zapytaj użytkownika, gdzie jest (dzielnica, ulica, przystanek), i wywołaj ustaw_start albo podaj parametr miejsce.';
      const radius = Math.max(200, Math.min(3000, Number(p.promien_m) || 1000));
      let places = null;
      try { places = await nominatimNearby(kind, state.origin, radius); } catch {}
      if (!places?.length) places = await overpassNearby(kind, state.origin, radius) ?? places;
      if (places === null) return 'OpenStreetMap chwilowo nie odpowiada. Powiedz to i zaproponuj spróbowanie za chwilę.';
      const found = places.filter(x => Number.isFinite(x.lat) && (x.name || ['toaleta', 'ławka', 'plac zabaw'].includes(kind.key)))
        .map(x => ({ ...x, d: km(state.origin, x) }))
        .sort((a, b) => a.d - b.d).slice(0, 5);
      if (!found.length) return `W promieniu ${radius} m od punktu startu OpenStreetMap nie ma miejsc typu „${kind.key}”. Zaproponuj większy promień (promien_m).`;
      // na mapę: znalezione miejsca + punkt startu (link do OpenStreetMap)
      state.lastNearby = found.map(x => ({ id: x.link, title: x.name ?? kind.key, lat: x.lat, lon: x.lon, href: x.link }));
      onShow?.([], { nearby: state.lastNearby, origin: state.origin });
      return [
        `Znaleziono ${found.length} miejsc typu „${kind.key}” w OpenStreetMap (najbliższe punktu startu: ${state.originName || 'ustawiony punkt'}). OpenStreetMap nie podaje cen – nie podawaj ich.`,
        ...found.map(x => [
          `co: ${x.name ?? kind.key}`,
          `odległość: ${x.d < 1 ? `${Math.round(x.d * 1000)} m` : `${x.d.toFixed(1).replace('.', ',')} km`}`,
          `adres: ${x.street || 'brak danych'}`,
          `godziny otwarcia: ${x.hours ?? 'brak danych'}`,
          `wózek: ${{ yes: 'tak', no: 'nie', limited: 'częściowo' }[x.wheelchair] ?? 'brak danych'}`,
          `źródło: ${x.link}`,
        ].join(' | ')),
      ].join('\n');
    },

    uloz_plan_dnia: async (p = {}) => {
      if (p.miejsce) await tools.ustaw_start({ miejsce: p.miejsce });
      const hour = v => v == null || v === '' ? null : /^\d{1,2}$/.test(String(v).trim()) ? Number(v) * 60 : minutes(v);
      const budget = p.budzet ?? p.budzet_max;
      const opt = {
        data: /^\d{4}-\d{2}-\d{2}$/.test(p.data ?? '') ? p.data : todayInGdansk(),
        od: hour(p.od ?? p.od_godziny) ?? 10 * 60,
        do: Math.min(hour(p.do ?? p.do_godziny) ?? 22 * 60, 23 * 60 + 59),
        budzet: budget === '' || budget == null || Number.isNaN(Number(budget)) ? null : Number(budget),
        zainteresowania: Array.isArray(p.zainteresowania) ? p.zainteresowania.join(',') : p.zainteresowania ?? '',
        pod_dachem: p.pod_dachem === true || p.pod_dachem === 'true' || p.tylko_pod_dachem === true || p.tylko_pod_dachem === 'true',
        max_km: Number(p.max_km) || null,
        przerwy: p.przerwy !== false && p.przerwy !== 'false',
        excluded: [],
      };
      // Plan B z pogody: gdy prognoza zapowiada opady w tych godzinach, układamy plan pod dachem.
      if (!opt.pod_dachem) {
        const rain = await rainExpected(opt.data, opt.od, opt.do).catch(() => null);
        if (rain) {
          const indoor = { ...opt, pod_dachem: true };
          if (buildPlan(indoor).items.some(i => i.type === 'event')) {
            return runPlan(indoor, 'Prognoza (Open-Meteo) zapowiada opady, więc plan jest tylko pod dachem. Powiedz to użytkownikowi.');
          }
          return runPlan(opt, 'Prognoza (Open-Meteo) zapowiada opady, ale pod dachem nic nie pasuje do warunków – uprzedź o deszczu i wspomnij o planie B.');
        }
      }
      return runPlan(opt);
    },

    sprawdz_pogode: async (p = {}) => {
      const w = await weatherContext(todayInGdansk());
      if (!w.current) return 'Prognoza pogody jest teraz niedostępna. Powiedz to wprost i nie zgaduj pogody.';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(p.data ?? '') ? p.data : todayInGdansk();
      const day = w.forecast.find(d => d.date === date);
      const hours = w.nextHours.filter(h => h.time.startsWith(date)).filter((_, i) => i % 3 === 0).slice(0, 6);
      const rain = await rainExpected(date);
      return [
        'Pogoda dla Gdańska z Open-Meteo (to prognoza, nie pewność).',
        date === todayInGdansk() ? `Teraz: ${degrees(w.current.temperature_2m)}, ${sky(w.current.weather_code)}, wiatr ${Math.round(w.current.wind_speed_10m)} km/h.` : '',
        hours.length ? `Kolejne godziny: ${hours.map(h => `${h.time.slice(11, 16)} ${Math.round(h.temperatureC)}°C, ${sky(h.code)}, szansa opadów ${h.rainProbability ?? 'brak danych'}%`).join('; ')}.` : '',
        day ? `Cały dzień ${date}: od ${Math.round(day.minC)} do ${Math.round(day.maxC)}°C, ${sky(day.code)}, szansa opadów do ${day.rainProbability ?? 'brak danych'}%.` : `Brak prognozy na ${date} (prognoza sięga 7 dni).`,
        rain ? 'Wniosek: może padać – proponuj aktywności pod dachem (tylko_pod_dachem = true) i parasol.' : '',
        'Radę, w co się ubrać, opieraj tylko na tych liczbach (temperatura, wiatr, opady). Krótko i praktycznie.',
      ].filter(Boolean).join('\n');
    },

    zmien_plan: async (p = {}) => {
      if (!state.plan) return 'Nie ma jeszcze planu. Najpierw wywołaj uloz_plan_dnia.';
      const opt = { ...state.plan.opt, excluded: [...state.plan.opt.excluded] };
      const { plan } = state.plan;
      const cmd = fold(p.polecenie ?? '');
      const changes = [];
      const evs = plan.items.filter(i => i.type === 'event');
      const num = Number(p.punkt) || Number(/(\d+)/.exec(cmd.replace(/\d{1,2}[:.]\d{2}/g, ''))?.[1]) || null;

      if (/bliz|blisk|niedalek|krotsz.*dojazd|closer/.test(cmd)) {
        if (!state.origin) return 'Nie znam punktu startu, więc nie wiem, co jest bliżej. Zapytaj, skąd rusza, i wywołaj ustaw_start.';
        const far = Math.max(...evs.map(i => { const q = pointOf(i.e); return q ? km(state.origin, q) : 0; }), 2);
        opt.max_km = Math.max(1, Math.round((opt.max_km ? opt.max_km : far) * 0.6 * 10) / 10);
        changes.push(`tylko do ${opt.max_km} km od startu`);
      }
      if (/bez wieczor|wczesniej skoncz|bez nocy|no evening/.test(cmd)) { opt.do = Math.min(opt.do, 18 * 60); changes.push('koniec najpóźniej o 18:00'); }
      const until = /\bdo (\d{1,2})(?:[:.](\d{2}))?/.exec(cmd);
      if (until && !/do \d+ (zl|km)/.test(cmd)) { opt.do = Number(until[1]) * 60 + Number(until[2] ?? 0); changes.push(`koniec do ${hhmm(opt.do)}`); }
      const since = /\bod (\d{1,2})(?:[:.](\d{2}))?/.exec(cmd);
      if (since) { opt.od = Number(since[1]) * 60 + Number(since[2] ?? 0); changes.push(`start od ${hhmm(opt.od)}`); }
      if (/pozniej zacz|pozniej wyj|later/.test(cmd)) { opt.od += 60; changes.push(`start godzinę później (${hhmm(opt.od)})`); }
      if (/darmo|darmow|bez kasy|nie mam pieniedzy|free/.test(cmd)) { opt.budzet = 0; changes.push('tylko za darmo'); }
      else if (/tani|mniej wyda|cheaper/.test(cmd)) { opt.budzet = Math.max(0, Math.floor(plan.spent / 2)); changes.push(`budżet ${opt.budzet} zł`); }
      const money_ = /(\d+)\s*zl/.exec(cmd);
      if (money_) { opt.budzet = Number(money_[1]); changes.push(`budżet ${opt.budzet} zł`); }
      if (/dach|pada|deszcz|rain|indoor|w srodku/.test(cmd)) { opt.pod_dachem = true; changes.push('tylko pod dachem'); }
      if (/bez przerw/.test(cmd)) { opt.przerwy = false; changes.push('bez przerw'); }
      if (/wymien|zamien|inne zamiast|nie chce|odpada|nie pasuje|zamiast|usun|replace/.test(cmd) || p.punkt) {
        const target = num && evs[num - 1];
        if (!target) return `Nie wiem, który punkt zmienić. Plan ma punkty 1–${evs.length}. Dopytaj użytkownika.`;
        opt.excluded.push(target.e.id);
        changes.push(`bez „${target.e.title}”`);
      }
      const likes = Object.keys(CATEGORY_WORDS).filter(c => categoriesFor(cmd).includes(c));
      if (likes.length && /wiecej|chce|lubie|wole|dodaj|more/.test(cmd)) { opt.zainteresowania = likes.join(','); changes.push(`więcej: ${likes.join(', ')}`); }

      if (!changes.length) return 'Nie rozumiem tej zmiany. Umiem: „bliżej”, „bez wieczoru”, „do 17”, „od 14”, „taniej”, „za darmo”, „pod dachem”, „wymień punkt 2”, „więcej muzyki”, „bez przerw”.';
      return runPlan(opt, `Zmieniono plan: ${changes.join(', ')}.`);
    },

    otworz_zrodlo: async ({ id = '' } = {}) => {
      const e = byId(id);
      if (!e) return 'Nie znaleziono tego wydarzenia w bazie.';
      return openTab(e.sourceUrl)
        ? 'Otworzono stronę źródłową wydarzenia.'
        : 'Przeglądarka zablokowała nowe okno. Link do źródła jest na ekranie przy wydarzeniu.';
    },
  };

  return { tools, state };
}
