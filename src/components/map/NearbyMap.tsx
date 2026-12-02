'use client';

import type { NearbyResult } from '@/assistant/backend.js';
import type { PlaceGroup } from '@/lib/map';
import { PlacesMap } from './PlacesMap';
import styles from './RecordsMap.module.css';

/** Places the agent found with szukaj_w_poblizu (cafés, toilets…). They link to OpenStreetMap. */
export function NearbyMap({ nearby }: { nearby: NearbyResult }) {
  const groups: PlaceGroup[] = nearby.points.map((point) => ({
    key: point.id,
    point,
    name: point.title,
    records: [],
  }));
  const hrefs = new Map(nearby.points.map((point) => [point.id, point.href]));

  return (
    <>
      <PlacesMap
        groups={groups}
        origin={nearby.origin}
        label="Mapa z miejscami w pobliżu"
        height={240}
        linksFor={(group) => [
          { href: hrefs.get(group.key) ?? group.key, label: 'Zobacz w OpenStreetMap', external: true },
        ]}
      />
      <ul className={styles.nearby}>
        {nearby.points.map((point) => (
          <li key={point.id}>
            <a href={point.href} target="_blank" rel="noopener noreferrer">
              {point.title}
            </a>
          </li>
        ))}
      </ul>
      <p className={styles.note}>Miejsca z OpenStreetMap. Kliknij nazwę, żeby zobaczyć szczegóły.</p>
    </>
  );
}
