'use client';

import { areaOf } from '@/lib/map';
import { useAssistant } from '@/providers/AssistantProvider';
import { AreaMap } from './AreaMap';
import { CityMap } from './CityMap';
import { useMapData } from './useMapData';

/** Map under an answer: a detailed area when all results are in one area, otherwise the city. */
export function AnswerMap({ ids }: { ids: string[] }) {
  const { findRecord } = useAssistant();
  const map = useMapData();
  if (!map) return null;

  const mapped = ids.flatMap((id) => findRecord(id) ?? []).filter((record) => areaOf(record, map));
  const areas = new Set(mapped.map((record) => areaOf(record, map)));
  const [onlyArea] = areas;

  return mapped.length > 0 && areas.size === 1 && onlyArea ? (
    <AreaMap area={onlyArea} records={mapped} />
  ) : (
    <CityMap map={map} records={mapped} />
  );
}
