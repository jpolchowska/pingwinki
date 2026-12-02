import type { AssistantRecord } from '../assistant/backend.js';

export interface Point {
  lat: number;
  lon: number;
}

/** Gdańsk city centre, used only to centre an empty map. */
export const GDANSK_CENTER: Point = { lat: 54.372, lon: 18.638 };

export function pointOf(record: AssistantRecord): Point | null {
  const { latitude: lat, longitude: lon } = record;
  return typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon)
    ? { lat, lon }
    : null;
}

export interface PlaceGroup {
  key: string;
  point: Point;
  /** The place name as the record gives it. */
  name: string;
  records: AssistantRecord[];
}

/** Records at the same position form one map marker, e.g. all events in one library. */
export function groupByPosition(records: AssistantRecord[], placeName: (record: AssistantRecord) => string): PlaceGroup[] {
  const groups = new Map<string, PlaceGroup>();
  for (const record of records) {
    const point = pointOf(record);
    if (!point) continue;
    const key = `${point.lat.toFixed(5)},${point.lon.toFixed(5)}`;
    const group = groups.get(key) ?? { key, point, name: placeName(record), records: [] };
    group.records.push(record);
    groups.set(key, group);
  }
  return [...groups.values()];
}
