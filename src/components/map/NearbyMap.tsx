'use client';

import type { NearbyResult } from '@/assistant/backend.js';
import buttons from '@/components/ui/buttons.module.css';
import type { PlaceGroup } from '@/lib/map';
import { distanceLabel, pointRouteUrl } from '@/lib/records';
import { PlacesMap } from './PlacesMap';
import styles from './RecordsMap.module.css';

/**
 * Places the agent found with szukaj_w_poblizu (cafés, restaurants, toilets…).
 * Main action: „Prowadź” – Google Maps by public transport from the start point (same as for events).
 * The small „źródło” link is the OpenStreetMap page – the source of the data (required: every place links to its source).
 */
export function NearbyMap({ nearby }: { nearby: NearbyResult }) {
  const groups: PlaceGroup[] = nearby.points.map((point) => ({
    key: point.id,
    point,
    name: point.title,
    records: [],
  }));
  const byKey = new Map(nearby.points.map((point) => [point.id, point]));

  return (
    <>
      <PlacesMap
        groups={groups}
        origin={nearby.origin}
        label="Mapa z miejscami w pobliżu"
        height={240}
        linksFor={(group) => {
          const point = byKey.get(group.key);
          return point
            ? [
                { href: pointRouteUrl(point, nearby.origin), label: 'Prowadź (Google Maps)', external: true },
                { href: point.href, label: 'Źródło: OpenStreetMap', external: true },
              ]
            : [];
        }}
      />
      <ul className={styles.nearbyList}>
        {nearby.points.map((point) => (
          <li key={point.id}>
            <span className={styles.nearbyName}>
              <strong>{point.title}</strong>
              {nearby.origin && <span>{distanceLabel(nearby.origin, point)} od startu</span>}
              <a className={styles.source} href={point.href} target="_blank" rel="noopener noreferrer">
                źródło: OpenStreetMap
              </a>
            </span>
            <a
              className={`${buttons.secondary} ${styles.go}`}
              href={pointRouteUrl(point, nearby.origin)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Prowadź do: ${point.title}`}
            >
              Prowadź
            </a>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        „Prowadź” otwiera trasę komunikacją w Google Maps. Dane o miejscach pochodzą z OpenStreetMap – bez cen, godziny
        otwarcia tylko jeśli są w źródle.
      </p>
    </>
  );
}
