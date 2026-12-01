import type { AssistantRecord } from '@/assistant/backend.js';
import { Icon } from '@/components/ui/Icon';
import { decodeHtml, formatRecordTime } from '@/lib/records';
import styles from './EventResults.module.css';

interface EventResultsProps {
  records: AssistantRecord[];
  today: string;
}

export function EventResults({ records, today }: EventResultsProps) {
  return (
    <ul className={styles.list}>
      {records.map((record) => (
        <li key={record.id}>
          <EventResult record={record} today={today} />
        </li>
      ))}
    </ul>
  );
}

function EventResult({ record, today }: { record: AssistantRecord; today: string }) {
  const sourceUrl = record.sources[0]?.[1];
  const content = (
    <>
      <span className={styles.time}>{formatRecordTime(record, today)}</span>
      <span className={styles.body}>
        <strong>{decodeHtml(record.title)}</strong>
        <span className={styles.detail}>{decodeHtml(record.place)}</span>
        <span className={record.price === 'free' ? styles.free : styles.detail}>
          {record.priceText}
        </span>
        <span className={sourceUrl ? styles.source : styles.detail}>
          {sourceUrl ? 'Zobacz źródło (nowa karta)' : 'Źródło: brak danych'}
        </span>
      </span>
    </>
  );

  if (!sourceUrl) return <div className={styles.event}>{content}</div>;

  return (
    <a
      className={styles.event}
      href={decodeHtml(sourceUrl)}
      target="_blank"
      rel="noopener noreferrer"
    >
      {content}
      <Icon name="next" size={18} />
    </a>
  );
}
