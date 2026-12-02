'use client';

import type { AssistantRecord } from '@/assistant/backend.js';
import { groupByPosition, pointOf, type PlaceGroup, type Point } from '@/lib/map';
import { decodeHtml, formatRecordTime, plural, recordHref } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { PlacesMap } from './PlacesMap';
import styles from './RecordsMap.module.css';

interface RecordsMapProps {
  records: AssistantRecord[];
  label?: string;
  height?: number;
  /** A day plan: records in plan order, numbered, with the start point. */
  plan?: { origin: Point | null };
  /** Toilets and benches from OpenStreetMap around the place. */
  facilities?: boolean;
}

const MAX_POPUP_LINKS = 3;

/** A map of records. Records without a known position are counted below the map, never guessed. */
export function RecordsMap({
  records,
  label = 'Mapa Gdańska z zaznaczonymi miejscami',
  height,
  plan,
  facilities,
}: RecordsMapProps) {
  const { today } = useAssistant();
  // In a plan every stop keeps its own number, even two stops in one building.
  const groups = plan ? planStops(records) : groupByPosition(records, placeName);
  const withoutPosition = records.length - groups.reduce((sum, group) => sum + group.records.length, 0);

  return (
    <>
      <PlacesMap
        groups={groups}
        label={label}
        height={height}
        origin={plan?.origin}
        numbered={Boolean(plan)}
        facilities={facilities}
        linksFor={(group) => [
          ...group.records.slice(0, MAX_POPUP_LINKS).map((record) => ({
            href: recordHref(record),
            label: `${formatRecordTime(record, today)} – ${decodeHtml(record.title)}`,
          })),
          ...(group.records.length > MAX_POPUP_LINKS
            ? [{ href: '/map', label: `i jeszcze ${group.records.length - MAX_POPUP_LINKS} (lista pod mapą)` }]
            : []),
        ]}
      />
      {withoutPosition > 0 && (
        <p className={styles.note}>
          Bez położenia na mapie: {plural(withoutPosition, 'pozycja', 'pozycje', 'pozycji')} (źródło nie podaje
          adresu, który mogliśmy sprawdzić).
        </p>
      )}
    </>
  );
}

function planStops(records: AssistantRecord[]): PlaceGroup[] {
  return records.flatMap((record, index) => {
    const point = pointOf(record);
    return point ? [{ key: `${index}:${record.id}`, point, name: placeName(record), records: [record] }] : [];
  });
}

/** "Instytut Kultury Miejskiej · Targ Rakowy 11, Gdańsk" → the part before the dot. */
export function placeName(record: AssistantRecord): string {
  return decodeHtml(record.place).split(' · ')[0] ?? decodeHtml(record.place);
}
