'use client';

import { useEffect, useRef, useState } from 'react';
import type { Point } from '@/lib/map';
import styles from './PlacesMap.module.css';

// Toilets and benches around a place, live from OpenStreetMap (Nominatim search).
// Ported from the team's previous app (livemap.js).

type Kind = 'toilets' | 'bench';

interface Facility {
  lat: number;
  lon: number;
  /** OpenStreetMap "wheelchair" tag: yes, limited, no or missing. */
  wheelchair?: string;
}

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'toilets', label: 'Toalety' },
  { kind: 'bench', label: 'Ławki' },
];
const RADIUS_M = 500;

export function FacilitiesLayer({ map, center }: { map: import('leaflet').Map; center: Point }) {
  // Toilets are on from the start: the most common question of older people and parents.
  const [shown, setShown] = useState<Record<Kind, boolean>>({ toilets: true, bench: false });
  const [found, setFound] = useState<Partial<Record<Kind, Facility[]>>>({});
  const [status, setStatus] = useState('');
  const layersRef = useRef<Partial<Record<Kind, import('leaflet').LayerGroup>>>({});

  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then(async (L) => {
      for (const { kind } of KINDS) {
        const layer = layersRef.current[kind];
        if (!shown[kind]) {
          layer?.remove();
          continue;
        }
        if (layer) {
          layer.addTo(map);
          continue;
        }
        setStatus('Szukam w OpenStreetMap…');
        const list = await searchNearby(kind, center).catch(() => null);
        if (cancelled) return;
        if (!list) {
          setStatus('OpenStreetMap chwilowo nie odpowiada. Spróbuj za chwilę.');
          setShown((current) => ({ ...current, [kind]: false }));
          continue;
        }
        layersRef.current[kind] = L.layerGroup(list.map((item) => markerFor(L, kind, item))).addTo(map);
        setFound((current) => ({ ...current, [kind]: list }));
        setStatus('');
      }
    });
    return () => {
      cancelled = true;
    };
    // center is read by value, so a new object with the same position does not search again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, center.lat, center.lon, shown]);

  // The map is removed with its layers, so only forget them here.
  useEffect(() => () => void (layersRef.current = {}), [map]);

  const toilets = shown.toilets ? found.toilets : undefined;
  const benches = shown.bench ? found.bench : undefined;
  const parts = [
    toilets &&
      `${toilets.length} ${toilets.length === 1 ? 'toaleta' : 'toalet(y)'}${
        toilets.some((t) => t.wheelchair === 'yes')
          ? `, w tym ${toilets.filter((t) => t.wheelchair === 'yes').length} z oznaczeniem dostępu dla wózka (żółta ramka)`
          : ''
      }`,
    benches && `${benches.length} ${benches.length === 1 ? 'ławka' : 'ławek/ławki'}`,
  ].filter(Boolean);

  return (
    <>
      <div className={styles.layers} role="group" aria-label="Pokaż na mapie">
        {KINDS.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={shown[kind]}
            onClick={() => setShown((current) => ({ ...current, [kind]: !current[kind] }))}
          >
            {label}
          </button>
        ))}
      </div>
      <p className={styles.note} role="status">
        {status ||
          (parts.length > 0
            ? `W promieniu ok. ${RADIUS_M} m: ${parts.join('; ')}. Dane: autorzy OpenStreetMap. Brak punktu nie znaczy, że go nie ma.`
            : '')}
      </p>
    </>
  );
}

function markerFor(L: typeof import('leaflet'), kind: Kind, item: Facility) {
  const easy = item.wheelchair === 'yes';
  const icon =
    kind === 'toilets'
      ? L.divIcon({ className: `${styles.toilet} ${easy ? styles.easy : ''}`, html: 'WC', iconSize: [26, 20] })
      : L.divIcon({ className: styles.bench, html: '', iconSize: [10, 10] });
  const tooltip =
    kind === 'toilets'
      ? `Toaleta${easy ? ' – dostęp dla wózka' : item.wheelchair === 'limited' ? ' – częściowo dostępna dla wózka' : ''}`
      : 'Ławka';
  return L.marker([item.lat, item.lon], { icon, keyboard: false }).bindTooltip(tooltip);
}

async function searchNearby(kind: Kind, { lat, lon }: Point): Promise<Facility[]> {
  const dLat = RADIUS_M / 111320;
  const dLon = RADIUS_M / (111320 * Math.cos((lat * Math.PI) / 180));
  const url = new URL('https://nominatim.openstreetmap.org/search');
  const params = {
    format: 'jsonv2',
    q: kind,
    bounded: '1',
    limit: '40',
    extratags: '1',
    viewbox: [lon - dLon, lat + dLat, lon + dLon, lat - dLat].join(','),
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const results = (await response.json()) as { lat: string; lon: string; extratags?: { wheelchair?: string } }[];
  return results.map((result) => ({
    lat: Number(result.lat),
    lon: Number(result.lon),
    wheelchair: result.extratags?.wheelchair,
  }));
}
