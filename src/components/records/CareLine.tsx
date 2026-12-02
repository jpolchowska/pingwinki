'use client';

import type { AssistantRecord } from '@/assistant/backend.js';
import { NEEDS } from '@/lib/preferences';
import { factsForNeed } from '@/lib/records';
import { usePreferences } from '@/providers/PreferencesProvider';
import styles from './CareLine.module.css';

/** One line telling which of the user's needs the record has information about. */
export function CareLine({ record }: { record: AssistantRecord }) {
  const { preferences } = usePreferences();
  const chosen = NEEDS.filter((need) => preferences.needs.includes(need.id));
  if (chosen.length === 0) return null;

  const topic = (need: (typeof NEEDS)[number]) => need.topic.toLowerCase();
  const known = chosen.filter((need) => factsForNeed(record, need).length > 0).map(topic);
  const unknown = chosen.filter((need) => factsForNeed(record, need).length === 0);

  return (
    <span className={styles.careLine}>
      {known.length > 0
        ? `Informacje: ${known.join(', ')}.${unknown.length > 0 ? ' Reszta: brak danych.' : ''}`
        : 'Twoje potrzeby: brak danych.'}
    </span>
  );
}
