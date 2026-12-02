'use client';

import { AnswerMap } from '@/components/map/AnswerMap';
import { NearbyMap } from '@/components/map/NearbyMap';
import { SaveDayPlan } from '@/components/plan/SaveButtons';
import buttons from '@/components/ui/buttons.module.css';
import { answerIds, type Answer } from '@/lib/answers';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { RecordCard } from './RecordCard';
import { RecordList } from './RecordList';
import styles from './AnswerResults.module.css';

interface AnswerResultsProps {
  answer: Answer;
  onChange: (changes: Partial<Answer>) => void;
}

/**
 * Results under an answer: a route button, places from OpenStreetMap,
 * and a list of events (or one card in simple mode) with an optional map.
 */
export function AnswerResults({ answer, onChange }: AnswerResultsProps) {
  const { preferences } = usePreferences();
  return (
    <>
      {answer.route && (
        <a
          className={`${buttons.primary} ${styles.route}`}
          href={answer.route}
          target="_blank"
          rel="noopener noreferrer"
        >
          Otwórz trasę w Google Maps
        </a>
      )}
      {answer.nearby && answer.nearby.points.length > 0 && <NearbyMap nearby={answer.nearby} />}
      {preferences.simple ? (
        <SingleResult answer={answer} onChange={onChange} />
      ) : (
        <ResultList answer={answer} onChange={onChange} />
      )}
      {answer.dayPlan && answer.dayPlan.items.length > 0 && <SaveDayPlan plan={answer.dayPlan} />}
    </>
  );
}

function ResultList({ answer, onChange }: AnswerResultsProps) {
  const { findRecord } = useAssistant();
  const records = (answer.ids ?? []).flatMap((id) => findRecord(id) ?? []);

  return (
    <>
      {answer.map && <AnswerMap ids={answer.map} plan={answer.plan} />}
      <RecordList records={records} compact />
      {answer.ids && answer.ids.length > 0 && !answer.map && (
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

  if (records.length === 0) return answer.map ? <AnswerMap ids={answer.map} plan={answer.plan} /> : null;

  const position = (answer.pick ?? 0) % records.length;
  const record = records[position]!;

  // As in the team's app: the map with all results (or the plan) above the card.
  return (
    <>
      {answer.map && <AnswerMap ids={answer.map} plan={answer.plan} />}
      <RecordCard record={record} />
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
