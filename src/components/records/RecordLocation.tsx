'use client';

import Link from 'next/link';
import { AppHeader } from '@/components/layout/AppHeader';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { AreaMap } from '@/components/map/AreaMap';
import { useMapData } from '@/components/map/useMapData';
import buttons from '@/components/ui/buttons.module.css';
import { areaOf } from '@/lib/map';
import { decodeHtml, recordHref, transitRouteUrl } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { RecordNotFound } from './RecordNotFound';
import styles from './RecordDetails.module.css';

/** Where a record is: a map of its area and a route link. */
export function RecordLocation({ id, backHref }: { id: string; backHref: string }) {
  const { assistant, findRecord } = useAssistant();
  const map = useMapData();
  const record = findRecord(id);

  if (!assistant) return <AppHeader backHref={backHref} />;
  if (!record) return <RecordNotFound backHref={backHref} />;
  const area = map ? areaOf(record, map) : null;

  return (
    <>
      <AppHeader backHref={backHref} />
      <ScreenBody variant="details">
        <h1 className={styles.title} tabIndex={-1}>
          {decodeHtml(record.title)}
        </h1>
        <p className={styles.about}>{decodeHtml(record.place)}</p>
        {area && <AreaMap area={area} records={[record]} />}
        <div className={styles.buttons}>
          <a className={buttons.primary} href={transitRouteUrl(record)} target="_blank" rel="noopener noreferrer">
            Wyznacz trasę
          </a>
          <Link className={buttons.secondary} href={recordHref(record)}>
            Szczegóły
          </Link>
        </div>
      </ScreenBody>
    </>
  );
}
