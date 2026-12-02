'use client';

import { useState } from 'react';
import type { AssistantRecord } from '@/assistant/backend.js';
import { AREAS, project, uniquePoints, type AreaId } from '@/lib/map';
import { plural } from '@/lib/records';
import { MapCredit, MapLayers } from './MapLayers';
import { useMapData } from './useMapData';
import styles from './Map.module.css';

const AREA_LAYERS = ['sea', 'green', 'water', 'stream', 'building', 'path', 'service', 'street', 'major', 'rail'];

interface AreaMapProps {
  area: AreaId;
  records: AssistantRecord[];
  /** Shows toilet and bench layers with a short summary. */
  withTools?: boolean;
}

/** A detailed map of one area with markers for the records. */
export function AreaMap({ area, records, withTools = false }: AreaMapProps) {
  const map = useMapData();
  const [layers, setLayers] = useState({ toilets: true, benches: false });
  if (!map) return null;

  const frame = map.local[area];
  if (!frame) return null;
  const [width, height] = frame.size;
  const accessibleToilets = frame.toilets.filter(([, , wheelchair]) => wheelchair === 'yes').length;

  const svg = (
    <div className={styles.map}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Mapa okolicy: ${AREAS[area].name}`}>
        <rect className={styles.ground} width={width} height={height} />
        <MapLayers frame={frame} names={AREA_LAYERS} />
        {frame.names.map(([name, path], index) => (
          <g key={`${name}-${index}`}>
            <path id={`road-${area}-${index}`} d={path} fill="none" />
            <text className={styles.road}>
              <textPath href={`#road-${area}-${index}`} startOffset="50%" textAnchor="middle">
                {name}
              </textPath>
            </text>
          </g>
        ))}
        {withTools &&
          layers.benches &&
          frame.benches.map(([x, y], index) => (
            <circle key={index} className={styles.bench} cx={x} cy={y} r="3.2" />
          ))}
        {withTools &&
          layers.toilets &&
          frame.toilets.map(([x, y, wheelchair], index) => (
            <g
              key={index}
              className={`${styles.toilet} ${wheelchair === 'yes' ? styles.accessible : ''}`}
              transform={`translate(${x} ${y})`}
            >
              <rect x="-11" y="-9" width="22" height="18" rx="5" />
              <text dy=".35em" textAnchor="middle">
                WC
              </text>
            </g>
          ))}
        {uniquePoints(records).map((point) => {
          const [x, y] = project(frame, point);
          return (
            <g key={`${point.lat},${point.lon}`}>
              <path className={styles.marker} d={`M${x} ${y}c-3-7-12-12-12-21a12 12 0 1124 0c0 9-9 14-12 21z`} />
              <circle className={styles.core} cx={x} cy={y - 21} r="4.5" />
            </g>
          );
        })}
        <MapCredit x={width} y={height} />
      </svg>
    </div>
  );

  if (!withTools) return svg;

  const toiletSummary =
    frame.toilets.length > 0
      ? `${plural(frame.toilets.length, 'toaleta', 'toalety', 'toalet')}${
          accessibleToilets > 0
            ? `, w tym ${accessibleToilets} z oznaczeniem dostępu dla wózka (żółta ramka)`
            : ', bez potwierdzonego dostępu dla wózka'
        }`
      : 'brak oznaczonych toalet';
  const benchSummary =
    frame.benches.length > 0 ? plural(frame.benches.length, 'ławka', 'ławki', 'ławek') : 'brak oznaczonych ławek';

  return (
    <>
      {svg}
      <div className={styles.layers} role="group" aria-label="Pokaż na mapie">
        <button
          type="button"
          aria-pressed={layers.toilets}
          onClick={() => setLayers({ ...layers, toilets: !layers.toilets })}
        >
          Toalety
        </button>
        <button
          type="button"
          aria-pressed={layers.benches}
          onClick={() => setLayers({ ...layers, benches: !layers.benches })}
        >
          Ławki
        </button>
      </div>
      <p>
        Na tym fragmencie mapy: {toiletSummary}; {benchSummary}.
      </p>
      <p className={styles.credit}>
        Dane:{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          autorzy OpenStreetMap
        </a>
        , stan z {map.date}. Brak punktu nie znaczy, że go nie ma.
      </p>
    </>
  );
}
