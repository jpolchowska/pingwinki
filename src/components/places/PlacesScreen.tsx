'use client';

import Link from 'next/link';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordList } from '@/components/records/RecordList';
import buttons from '@/components/ui/buttons.module.css';
import { useAssistant } from '@/providers/AssistantProvider';

export function PlacesScreen() {
  const { records } = useAssistant();
  const places = records.filter((record) => record.kind === 'place');

  return (
    <>
      <AppHeader title="Miejsca" />
      <ScreenBody>
        <Link className={buttons.textLink} href="/events">
          Wróć do wydarzeń
        </Link>
        <RecordList records={places} />
      </ScreenBody>
      <BottomNavigation current="events" />
    </>
  );
}
