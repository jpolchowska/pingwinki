'use client';

import Link from 'next/link';
import type { AssistantRecord, DayPlan } from '@/assistant/backend.js';
import buttons from '@/components/ui/buttons.module.css';
import { downloadCalendar, entriesFromDayPlan, entryFromRecord, longDay } from '@/lib/myplan';
import { useAssistant } from '@/providers/AssistantProvider';
import { useMyPlan } from '@/providers/MyPlanProvider';
import styles from './SaveButtons.module.css';

/** Under a day plan from Kokosanka: save the whole plan (with breaks) in „Mój plan”. */
export function SaveDayPlan({ plan }: { plan: DayPlan }) {
  const { findRecord } = useAssistant();
  const { addEntries, has } = useMyPlan();
  const entries = entriesFromDayPlan(plan, findRecord);
  const saved = entries.length > 0 && entries.every((entry) => has(entry.key));

  return (
    <div className={styles.box}>
      {saved ? (
        <p className={styles.done} role="status">
          <span aria-hidden="true">✓</span> Plan jest w Twoim planie na {longDay(plan.date)}.{' '}
          <Link className={buttons.textLink} href={`/plan?dzien=${plan.date}`}>
            Zobacz
          </Link>
        </p>
      ) : (
        <button type="button" className={buttons.secondary} onClick={() => addEntries(entries)}>
          Zapisz ten plan w „Mój plan”
        </button>
      )}
      <button
        type="button"
        className={`${buttons.textLink} ${styles.calendar}`}
        onClick={() => downloadCalendar(entries, `plan-${plan.date}.ics`)}
      >
        Dodaj do kalendarza w telefonie
      </button>
    </div>
  );
}

/** On an event page: save it in „Mój plan” and/or add it to the phone's calendar. */
export function SaveRecord({ record }: { record: AssistantRecord }) {
  const { today } = useAssistant();
  const { addEntries, removeEntry, has } = useMyPlan();
  if (record.kind !== 'event') return null;
  const entry = entryFromRecord(record, today);
  const saved = has(entry.key);

  return (
    <div className={styles.box}>
      {saved ? (
        <p className={styles.done} role="status">
          <span aria-hidden="true">✓</span> Zapisane na {longDay(entry.date)}.{' '}
          <Link className={buttons.textLink} href={`/plan?dzien=${entry.date}`}>
            Mój plan
          </Link>{' '}
          ·{' '}
          <button type="button" className={buttons.textLink} onClick={() => removeEntry(entry.key)}>
            Usuń
          </button>
        </p>
      ) : (
        <button type="button" className={buttons.secondary} onClick={() => addEntries([entry])}>
          Zapisz w „Mój plan”
        </button>
      )}
      <button
        type="button"
        className={`${buttons.textLink} ${styles.calendar}`}
        onClick={() => downloadCalendar([entry], `${entry.date}-wydarzenie.ics`)}
      >
        Dodaj do kalendarza w telefonie
      </button>
    </div>
  );
}
