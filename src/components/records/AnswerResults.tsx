'use client';

import { AnswerMap } from '@/components/map/AnswerMap';
import { NearbyMap } from '@/components/map/NearbyMap';
import { SaveDayPlan } from '@/components/plan/SaveButtons';
import buttons from '@/components/ui/buttons.module.css';
import { answerIds, type Answer } from '@/lib/answers';
import { useAssistant } from '@/providers/AssistantProvider';
import { RecordList } from './RecordList';
import styles from './AnswerResults.module.css';

interface AnswerResultsProps {
  answer: Answer;
  onChange: (changes: Partial<Answer>) => void;
}

/**
 * Results under an answer: a route button, places from OpenStreetMap,
 * and a list of events with an optional map.
 */
export function AnswerResults({ answer, onChange }: AnswerResultsProps) {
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
      <ResultList answer={answer} onChange={onChange} />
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
