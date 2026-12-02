'use client';

import Link from 'next/link';
import { ViewSwitch } from '@/components/events/ViewSwitch';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordList } from '@/components/records/RecordList';
import buttons from '@/components/ui/buttons.module.css';
import { groupByPosition } from '@/lib/map';
import { filterEvents, plural } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { placeName, RecordsMap } from './RecordsMap';
import styles from './MapScreen.module.css';

/** Events on the map of Gdańsk, and below it the same events grouped by place. */
export function MapScreen() {
  const { records } = useAssistant();
  const { preferences, updatePreferences } = usePreferences();
  const events = filterEvents(records, preferences);
  const groups = groupByPosition(events, placeName);

  return (
    <>
      <AppHeader title="Wydarzenia" />
      <ScreenBody>
        <ViewSwitch current="map" />
        <div className={styles.filters}>
          <button
            type="button"
            aria-pressed={preferences.free}
            onClick={() => updatePreferences({ free: !preferences.free })}
          >
            Za darmo
          </button>
          <Link className={`${buttons.textLink} ${styles.pushRight}`} href="/preferences">
            Dopasuj
          </Link>
        </div>

        <RecordsMap records={events} />

        {groups.map((group) => (
          <section key={group.key} className={styles.place}>
            <h2>
              {group.name}{' '}
              <span className={styles.count}>
                ({plural(group.records.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')})
              </span>
            </h2>
            <RecordList records={group.records} />
          </section>
        ))}
      </ScreenBody>
      <BottomNavigation current="events" />
    </>
  );
}
