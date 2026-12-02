import type { AssistantRecord } from '../assistant/backend.js';

// Pre-drawn SVG map from OpenStreetMap data. The file was taken unchanged from the previous app.

type Bounds = [west: number, east: number, south: number, north: number];

export interface MapFrame {
  bounds: Bounds;
  size: [width: number, height: number];
  [layer: string]: unknown;
}

export interface AreaFrame extends MapFrame {
  names: [name: string, path: string][];
  /** [x, y, wheelchair] – wheelchair is "yes" when OpenStreetMap marks it as accessible. */
  toilets: [x: number, y: number, wheelchair: string | null][];
  benches: [x: number, y: number][];
}

export interface MapData {
  date: string;
  overview: MapFrame;
  local: Record<string, AreaFrame>;
}

export type AreaId = 'oliwa' | 'przymorze' | 'kokoszki' | 'suchanino' | 'srodmiescie' | 'orunia';

export const AREAS: Record<AreaId, { name: string; dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
  oliwa: { name: 'Oliwa', dx: -19, dy: -4, anchor: 'end' },
  przymorze: { name: 'Przymorze Małe', dx: 19, dy: 14, anchor: 'start' },
  kokoszki: { name: 'Kokoszki', dx: 0, dy: 31, anchor: 'middle' },
  suchanino: { name: 'Suchanino', dx: -4, dy: 31, anchor: 'middle' },
  srodmiescie: { name: 'Śródmieście', dx: 4, dy: -23, anchor: 'middle' },
  orunia: { name: 'Orunia', dx: -19, dy: 5, anchor: 'end' },
};

export function isAreaId(value: string): value is AreaId {
  return value in AREAS;
}

interface Point {
  lat: number;
  lon: number;
}

export function pointOf(record: AssistantRecord): Point | null {
  const { latitude: lat, longitude: lon } = record;
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat: lat as number, lon: lon as number } : null;
}

/** The detailed area that contains the record, or null when the record is outside all of them. */
export function areaOf(record: AssistantRecord, map: MapData): AreaId | null {
  const point = pointOf(record);
  if (!point) return null;
  const match = Object.entries(map.local).find(([id, frame]) => {
    const [west, east, south, north] = frame.bounds;
    const inside = point.lon >= west && point.lon <= east && point.lat >= south && point.lat <= north;
    return inside && isAreaId(id);
  });
  return (match?.[0] as AreaId | undefined) ?? null;
}

export function project(frame: MapFrame, point: Point): [x: number, y: number] {
  const [west, east, south, north] = frame.bounds;
  const [width, height] = frame.size;
  return [
    ((point.lon - west) / (east - west)) * width,
    ((north - point.lat) / (north - south)) * height,
  ];
}

export interface AreaGroup {
  area: AreaId;
  records: AssistantRecord[];
  x: number;
  y: number;
}

/** Records grouped by area, with the group's position on the city map. */
export function groupByArea(records: AssistantRecord[], map: MapData): AreaGroup[] {
  return (Object.keys(AREAS) as AreaId[]).flatMap((area) => {
    const inArea = records.filter((record) => areaOf(record, map) === area);
    if (inArea.length === 0) return [];

    // Every record counts, so a venue with many events pulls the pin towards itself.
    const points = inArea.flatMap((record) => {
      const point = pointOf(record);
      return point ? [project(map.overview, point)] : [];
    });
    const x = points.reduce((sum, [px]) => sum + px, 0) / points.length;
    const y = points.reduce((sum, [, py]) => sum + py, 0) / points.length;
    return [{ area, records: inArea, x, y }];
  });
}

export function uniquePoints(records: AssistantRecord[]): Point[] {
  const seen = new Map<string, Point>();
  for (const record of records) {
    const point = pointOf(record);
    if (point) seen.set(`${point.lat},${point.lon}`, point);
  }
  return [...seen.values()];
}

let mapData: Promise<MapData> | null = null;

/** Loads the 300 KB map only when a map is shown. */
export function loadMapData(): Promise<MapData> {
  mapData ??= import('../components/map/gdansk-map.json').then(
    (module) => module.default as unknown as MapData,
  );
  return mapData;
}
