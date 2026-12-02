'use client';

import { AnswerMap } from '@/components/map/AnswerMap';
import { RecordsMap } from '@/components/map/RecordsMap';
import buttons from '@/components/ui/buttons.module.css';
import { answerIds, type Answer } from '@/lib/answers';
import { pointOf } from '@/lib/map';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { RecordCard } from './RecordCard';
import { RecordList } from './RecordList';
import styles from './AnswerResults.module.css';

interface AnswerResultsProps {
  answer: Answer;
  onChange: (changes: Partial<Answer>) => void;
}

/** Results under an answer: a list (or one card in simple mode) and an optional map. */
export function AnswerResults({ answer, onChange }: AnswerResultsProps) {
  const { preferences } = usePreferences();
  return preferences.simple ? (
    <SingleResult answer={answer} onChange={onChange} />
  ) : (
    <ResultList answer={answer} onChange={onChange} />
  );
}

function ResultList({ answer, onChange }: AnswerResultsProps) {
  const { findRecord } = useAssistant();
  const records = (answer.ids ?? []).flatMap((id) => findRecord(id) ?? []);

  return (
    <>
      {answer.map && <AnswerMap ids={answer.map} />}
      <RecordList records={records} compact />
      {answer.ids && !answer.map && (
        <button
          type="button"
          className={`${buttons.textLink} ${styles.alignStart}`}
          onClick={() => onChange({ map: answerIds(answer) })}
        >
          Pokaż na mapie
        </button>
      )}
    </>
  );
}

function SingleResult({ answer, onChange }: AnswerResultsProps) {
  const { findRecord } = useAssistant();
  const records = answerIds(answer).flatMap((id) => findRecord(id) ?? []);

  if (records.length === 0) return answer.map ? <AnswerMap ids={answer.map} /> : null;

  const position = (answer.pick ?? 0) % records.length;
  const record = records[position]!;
  const onMap = records.length === 1 && pointOf(record) !== null;

  return (
    <>
      <RecordCard record={record} />
      {answer.map && onMap && <RecordsMap records={records} label="Mapa z miejscem wydarzenia" height={220} />}
      {records.length > 1 && (
        <button
          type="button"
          className={`${buttons.secondary} ${styles.next}`}
          onClick={() => onChange({ pick: position + 1 })}
        >
          Pokaż inną ({position + 1} z {records.length})
        </button>
      )}
    </>
  );
}
