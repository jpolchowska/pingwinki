import type { MapFrame } from '@/lib/map';
import styles from './Map.module.css';

/** Draws the named SVG layers of a map frame, in order. */
export function MapLayers({ frame, names }: { frame: MapFrame; names: string[] }) {
  return names.map((name) =>
    typeof frame[name] === 'string' ? (
      <path key={name} className={styles[name]} d={frame[name] as string} />
    ) : null,
  );
}

export function MapCredit({ x, y }: { x: number; y: number }) {
  return (
    <text className={styles.osm} x={x - 8} y={y - 7} textAnchor="end">
      © OpenStreetMap
    </text>
  );
}
