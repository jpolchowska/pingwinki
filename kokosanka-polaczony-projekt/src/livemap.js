// Prawdziwa mapa (Leaflet + kafelki OpenStreetMap) dla całego Gdańska.
// Aplikacja przerysowuje ekran przez innerHTML, więc mapy zapamiętujemy (cache) i wstawiamy z powrotem,
// zamiast tworzyć je od nowa przy każdym „słucham / mówię”.
// Toalety i ławki dociągamy na żywo z OpenStreetMap (Nominatim) wokół miejsca.
// Gdy Leaflet się nie wczyta (brak internetu), zostaje zapasowa mapa SVG podana w `fallback`.

const cache = new Map(); // key -> { box, map }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * @param {object} cfg
 * @param {{id:string,title:string,lat:number,lon:number,href?:string}[]} cfg.points  (title już bezpieczny HTML; href = link zewnętrzny)
 * @param {boolean} [cfg.plan]   numerowane punkty + linia w kolejności planu
 * @param {{lat:number,lon:number}} [cfg.origin]  punkt startu – etykieta „Start”
 * @param {boolean} [cfg.tools]  przyciski „Toalety / Ławki” z OpenStreetMap
 * @param {string} [cfg.fallback] HTML pokazywany, gdy Leaflet niedostępny
 */
export function liveMap({ points, plan = false, origin = null, tools = false, fallback = '' }) {
  if (!points.length) return fallback;
  const data = { points, plan, origin, tools };
  const key = JSON.stringify(data);
  return `<div class="lmap-slot" data-key="${esc(key)}">${fallback}</div>`;
}

export function mountMaps(root) {
  const L = window.L;
  if (!L) return; // zostaje mapa zapasowa
  for (const slot of root.querySelectorAll('.lmap-slot')) {
    const key = slot.dataset.key;
    const known = cache.get(key);
    if (known) {
      slot.replaceWith(known.box);
      known.map.invalidateSize();
      continue;
    }
    const box = create(L, JSON.parse(key));
    slot.replaceWith(box.box);
    box.map.invalidateSize();
    cache.set(key, box);
    if (cache.size > 12) { const [old] = cache.keys(); cache.get(old).map.remove(); cache.delete(old); }
  }
}

function create(L, { points, plan, origin, tools }) {
  const box = document.createElement('div');
  box.className = 'lmap-box';
  const el = document.createElement('div');
  el.className = 'lmap';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', plan ? 'Plan dnia na mapie' : 'Mapa z zaznaczonymi miejscami');
  box.append(el);

  const map = L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);

  const bounds = [];
  if (origin) {
    L.marker([origin.lat, origin.lon], { icon: L.divIcon({ className: 'lpin-start', html: '<span>Start</span>', iconSize: null }), keyboard: false }).addTo(map);
    bounds.push([origin.lat, origin.lon]);
  }
  points.forEach((p, i) => {
    // wydarzenie z bazy → strona szczegółów; miejsce z OpenStreetMap → jego strona w OSM (nowa karta)
    const link = p.href ? `href="${esc(p.href)}" target="_blank" rel="noopener"` : `href="#miejsce/${esc(p.id)}"`;
    const html = `<a ${link} aria-label="${plan ? `${i + 1}. ` : ''}${p.title}">${plan ? i + 1 : ''}</a>`;
    L.marker([p.lat, p.lon], { icon: L.divIcon({ className: `lpin${plan ? ' num' : ''}`, html, iconSize: plan ? [30, 30] : [20, 20] }), keyboard: false })
      .bindTooltip(p.title, { direction: 'top', offset: [0, -14] }).addTo(map);
    bounds.push([p.lat, p.lon]);
  });
  if (plan && bounds.length > 1) L.polyline(bounds, { color: '#E09A2B', weight: 4, dashArray: '8 8', interactive: false }).addTo(map);

  if (bounds.length === 1) map.setView(bounds[0], tools ? 17 : 15);
  else map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });

  if (plan) box.insertAdjacentHTML('beforeend', `<p class="credit">Numery to kolejność planu${origin ? ', „Start” to punkt startu' : ''}. Linia pokazuje kolejność, nie trasę przejazdu.</p>`);
  if (tools) addFacilities(L, map, box, points[0]);
  return { box, map };
}

// ---- Toalety i ławki wokół miejsca (OpenStreetMap / Nominatim) ----
const LAYERS = [['toilets', 'Toalety'], ['bench', 'Ławki']];

function addFacilities(L, map, box, center) {
  const bar = document.createElement('div');
  bar.className = 'layers';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Pokaż na mapie');
  const status = document.createElement('p');
  status.className = 'found-text';
  status.setAttribute('role', 'status');
  box.append(bar, status);

  const groups = {}, found = {};
  const report = () => {
    const parts = [];
    if (found.toilets) parts.push(`${found.toilets.length} ${found.toilets.length === 1 ? 'toaleta' : 'toalet(y)'}${found.toilets.some(t => t.wc === 'yes') ? `, w tym ${found.toilets.filter(t => t.wc === 'yes').length} z oznaczeniem dostępu dla wózka (żółta ramka)` : ''}`);
    if (found.bench) parts.push(`${found.bench.length} ${found.bench.length === 1 ? 'ławka' : 'ławek/ławki'}`);
    status.innerHTML = parts.length
      ? `W promieniu ok. 500 m: ${parts.join('; ')}. Dane: autorzy OpenStreetMap. Brak punktu nie znaczy, że go nie ma.`
      : '';
  };

  for (const [kind, label] of LAYERS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', async () => {
      const on = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(on));
      if (!on) { groups[kind]?.remove(); delete found[kind]; report(); return; }
      if (!groups[kind]) {
        status.textContent = 'Szukam w OpenStreetMap…';
        const list = await nearby(kind, center).catch(() => null);
        if (!list) { status.textContent = 'OpenStreetMap chwilowo nie odpowiada. Spróbuj za chwilę.'; button.setAttribute('aria-pressed', 'false'); return; }
        groups[kind] = L.layerGroup(list.map(x => L.marker([x.lat, x.lon], {
          icon: L.divIcon({ className: kind === 'toilets' ? `lwc${x.wc === 'yes' ? ' easy' : ''}` : 'lbench', html: kind === 'toilets' ? 'WC' : '', iconSize: kind === 'toilets' ? [26, 20] : [10, 10] }),
          keyboard: false,
        }).bindTooltip(kind === 'toilets' ? `Toaleta${x.wc === 'yes' ? ' – dostęp dla wózka' : x.wc === 'limited' ? ' – częściowo dostępna dla wózka' : ''}` : 'Ławka')));
        groups[kind].found = list;
      }
      groups[kind].addTo(map);
      found[kind] = groups[kind].found;
      report();
    });
    bar.append(button);
  }
  // Toalety włączone od razu – to najczęstsze pytanie osób starszych i rodziców.
  bar.querySelector('button').click();
}

async function nearby(kind, { lat, lon }, radius = 500) {
  const dLat = radius / 111320, dLon = radius / (111320 * Math.cos(lat * Math.PI / 180));
  const url = new URL('https://nominatim.openstreetmap.org/search');
  Object.entries({
    format: 'jsonv2', q: kind, bounded: '1', limit: '40', extratags: '1',
    viewbox: [lon - dLon, lat + dLat, lon + dLon, lat - dLat].join(','),
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return (await res.json()).map(h => ({ lat: Number(h.lat), lon: Number(h.lon), wc: h.extratags?.wheelchair }));
}
