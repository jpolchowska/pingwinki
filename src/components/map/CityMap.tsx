'use client';

import Link from 'next/link';
import type { AssistantRecord } from '@/assistant/backend.js';
import { AREAS, groupByArea, type MapData } from '@/lib/map';
import { plural } from '@/lib/records';
import { MapCredit, MapLayers } from './MapLayers';
import styles from './Map.module.css';

const CITY_LAYERS = ['sea', 'green', 'water', 'stream', 'rail', 'major'];

/** The whole city with one pin per area that has results. */
export function CityMap({ map, records }: { map: MapData; records: AssistantRecord[] }) {
  const [width, height] = map.overview.size;
  const groups = groupByArea(records, map);

  return (
    <div className={styles.map}>
      <svg viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Mapa Gdańska z zaznaczonymi miejscami">
        <g aria-hidden="true">
          <rect className={styles.ground} width={width} height={height} />
          <MapLayers frame={map.overview} names={CITY_LAYERS} />
          <text className={styles.bay} x="300" y="34" textAnchor="middle">
            Zatoka Gdańska
          </text>
          <MapCredit x={width} y={height} />
        </g>
        {groups.map(({ area, records: inArea, x, y }) => {
          const label = AREAS[area];
          return (
            <Link
              key={area}
              className={styles.pin}
              href={`/map/${area}`}
              aria-label={`${label.name}: ${plural(inArea.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')}`}
            >
              <circle className={styles.hit} cx={x} cy={y} r="22" />
              <circle className={styles.dot} cx={x} cy={y} r={inArea.length > 1 ? 14 : 10} />
              {inArea.length > 1 ? (
                <text className={styles.count} x={x} y={y} dy=".35em" textAnchor="middle">
                  {inArea.length}
                </text>
              ) : (
                <circle className={styles.core} cx={x} cy={y} r="3.5" />
              )}
              <text className={styles.name} x={x + label.dx} y={y + label.dy} textAnchor={label.anchor}>
                {label.name}
              </text>
            </Link>
          );
        })}
      </svg>
    </div>
  );
}
