'use client';

import { useAssistant } from '@/providers/AssistantProvider';
import { RecordsMap } from './RecordsMap';

/** The map under an answer: the answer's results. */
export function AnswerMap({ ids }: { ids: string[] }) {
  const { findRecord } = useAssistant();
  const records = ids.flatMap((id) => findRecord(id) ?? []);
  return <RecordsMap records={records} label="Mapa z wynikami odpowiedzi" height={240} />;
}
