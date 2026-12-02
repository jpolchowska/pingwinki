'use client';

import Link from 'next/link';
import type { AssistantRecord } from '@/assistant/backend.js';
import buttons from '@/components/ui/buttons.module.css';
import { decodeHtml, formatRecordTime, recordHref } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { CareLine } from './CareLine';
import styles from './RecordCard.module.css';

/** Large card used in simple mode instead of a list row. */
export function RecordCard({ record }: { record: AssistantRecord }) {
  const { today } = useAssistant();

  return (
    <article className={styles.card}>
      <h2>{decodeHtml(record.title)}</h2>
      <p>{formatRecordTime(record, today)}</p>
      <p>{decodeHtml(record.place)}</p>
      <p className={styles.price}>{record.priceText}</p>
      <CareLine record={record} />
      <div className={styles.actions}>
        <Link className={buttons.primary} href={recordHref(record, 'location')}>
          Pokaż na mapie
        </Link>
        <Link className={`${buttons.secondary} ${styles.tall}`} href={recordHref(record)}>
          Szczegóły
        </Link>
      </div>
    </article>
  );
}
