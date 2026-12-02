'use client';

import type { Point } from '@/lib/map';
import { useAssistant } from '@/providers/AssistantProvider';
import { RecordsMap } from './RecordsMap';

/** The map under an answer: the answer's results, or a day plan in order. */
export function AnswerMap({ ids, plan }: { ids: string[]; plan?: { origin: Point | null } }) {
  const { findRecord } = useAssistant();
  const records = ids.flatMap((id) => findRecord(id) ?? []);
  return (
    <RecordsMap
      records={records}
      plan={plan}
      label={plan ? 'Plan dnia na mapie' : 'Mapa z wynikami odpowiedzi'}
      height={240}
    />
  );
}
