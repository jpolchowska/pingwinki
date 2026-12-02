'use client';

import Link from 'next/link';
import type { AssistantRecord } from '@/assistant/backend.js';
import { Icon } from '@/components/ui/Icon';
import { decodeHtml, formatRecordTime, recordHref } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { CareLine } from './CareLine';
import styles from './RecordList.module.css';

interface RecordListProps {
  records: AssistantRecord[];
  /** Results under an answer: compact, without the line about the user's needs. */
  compact?: boolean;
}

export function RecordList({ records, compact = false }: RecordListProps) {
  const { today } = useAssistant();
  if (records.length === 0) return null;

  return (
    <ul className={`${styles.list} ${compact ? styles.compact : ''}`}>
      {records.map((record) => (
        <li key={record.id}>
          <Link className={styles.row} href={recordHref(record)}>
            <span className={styles.time}>{formatRecordTime(record, today)}</span>
            <span className={styles.body}>
              <strong>{decodeHtml(record.title)}</strong>
              <span className={styles.muted}>{decodeHtml(record.place)}</span>
              <span className={record.price === 'free' ? styles.free : styles.muted}>
                {record.priceText}
              </span>
              {!compact && <CareLine record={record} />}
            </span>
            <Icon name="next" size={18} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
