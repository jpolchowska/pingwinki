// Narzędzia klienta dla agenta ElevenLabs (te same nazwy i parametry co w panelu agenta).
// Agent dostaje wyniki z katalogu wydarzeń i z rozkładów cyklicznych.
import { isMassCategory } from './recurring-masses.js';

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

const openTab = url => {
  const tab = window.open(url, '_blank', 'noopener');
  return tab !== null;
};

/**
 * @param {object} deps
 * @param {Array} deps.events  rekordy z events.json (już bez minionych)
 * @param {Map}   deps.places  id miejsca -> rekord z places.json
 * @param {(ids: string[], opts: {map: boolean}) => void} deps.onShow  pokazuje wyniki w aplikacji
 * @param {(origin: {lat:number, lon:number}, name: string) => void} [deps.onOrigin]
 */
export function createTools({ events, places, onShow, onOrigin, massEvents, shownMasses, onMassHits }) {
  const state = { origin: null, originName: '', lastHits: [] };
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
      const cats = String(p.kategorie ?? '').split(',').map(fold).map(s => s.trim()).filter(Boolean);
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
        return `Brak wydarzeń w bazie dla tych warunków (od ${from} do ${to}).` +
          (unknownPrice ? ` ${unknownPrice} wydarzeń pominięto, bo źródło nie podaje ceny.` : '') +
          ' Powiedz to szczerze i zaproponuj zmianę warunków (inny dzień, godziny, budżet).';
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
      onShow?.([e.id], { map: true });
      return openTab(directions(dest, state.origin))
        ? `Otworzono nawigację Google Maps (komunikacja miejska) do: ${e.venue ?? e.title}. Szczegóły trasy użytkownik widzi w Google Maps – nie podawaj ich z pamięci.`
        : 'Przeglądarka zablokowała nowe okno. Powiedz, żeby nacisnął przycisk „Wyznacz trasę” przy wydarzeniu na ekranie.';
    },

    prowadz_do_miejsca: async ({ miejsce = '' } = {}) => {
      return openTab(directions(`${miejsce}, Gdańsk`, state.origin))
        ? `Otworzono nawigację Google Maps do: ${miejsce}. Szczegóły trasy użytkownik widzi w Google Maps – nie podawaj ich z pamięci.`
        : 'Przeglądarka zablokowała nowe okno z mapą.';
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
