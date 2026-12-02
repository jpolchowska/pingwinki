'use client';

import Link from 'next/link';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordCard } from '@/components/records/RecordCard';
import { RecordList } from '@/components/records/RecordList';
import buttons from '@/components/ui/buttons.module.css';
import { filterEvents } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { ViewSwitch } from './ViewSwitch';
import styles from './EventsScreen.module.css';

export function EventsScreen() {
  const { records, todayLabel } = useAssistant();
  const { preferences } = usePreferences();
  const events = filterEvents(records, preferences);

  return (
    <>
      <AppHeader title="Wydarzenia" />
      <ScreenBody>
        {!preferences.simple && <ViewSwitch current="list" />}
        <div className={styles.filter}>
          <span>{filterLabel()}</span>
          <Link className={buttons.textLink} href="/preferences">
            Dopasuj
          </Link>
        </div>
        <Link className={buttons.textLink} href="/places">
          Przejdź do miejsc
        </Link>
        {preferences.simple ? (
          events.map((record) => <RecordCard key={record.id} record={record} />)
        ) : (
          <RecordList records={events} />
        )}
      </ScreenBody>
      <BottomNavigation current="events" />
    </>
  );

  function filterLabel() {
    const { until, free } = preferences;
    if (until === 'late' && !free) return todayLabel;
    const time = until === 'late' ? 'Cały dzień' : `Do ${until}:00`;
    return `${time}, ${free ? 'za darmo' : 'wszystkie ceny'}`;
  }
}
