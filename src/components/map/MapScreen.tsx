'use client';

import Link from 'next/link';
import { ViewSwitch } from '@/components/events/ViewSwitch';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordList } from '@/components/records/RecordList';
import { Icon } from '@/components/ui/Icon';
import buttons from '@/components/ui/buttons.module.css';
import { AREAS, groupByArea, type AreaId } from '@/lib/map';
import { filterEvents, plural } from '@/lib/records';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { AreaMap } from './AreaMap';
import { CityMap } from './CityMap';
import { useMapData } from './useMapData';
import styles from './MapScreen.module.css';
import mapStyles from './Map.module.css';

/** Events on the city map, or in one area when an area is chosen. */
export function MapScreen({ area }: { area?: AreaId }) {
  const { records } = useAssistant();
  const { preferences, updatePreferences } = usePreferences();
  const map = useMapData();
  const events = filterEvents(records, preferences);
  const groups = map ? groupByArea(events, map) : [];
  const chosen = area ? groups.find((group) => group.area === area) : undefined;

  return (
    <>
      <AppHeader title="Wydarzenia" />
      <ScreenBody>
        <ViewSwitch current="map" />
        <div className={mapStyles.layers}>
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

        {map && chosen && (
          <>
            <div className={styles.areaHeading}>
              <h2>{AREAS[chosen.area].name}</h2>
              <Link className={buttons.textLink} href="/map">
                Całe miasto
              </Link>
            </div>
            <AreaMap area={chosen.area} records={chosen.records} withTools />
            <RecordList records={chosen.records} />
          </>
        )}

        {map && !chosen && (
          <>
            <CityMap map={map} records={events} />
            <ul className={styles.areas}>
              {groups.map((group) => {
                const firstStart = group.records[0]?.start;
                return (
                  <li key={group.area}>
                    <Link href={`/map/${group.area}`}>
                      <span className={styles.areaBody}>
                        <strong>{AREAS[group.area].name}</strong>
                        <span className={styles.muted}>
                          {plural(group.records.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')}
                          {firstStart ? `, od ${firstStart}` : ''}
                        </span>
                      </span>
                      <Icon name="next" size={18} />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className={mapStyles.credit}>
              Dane mapy:{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                autorzy OpenStreetMap
              </a>
              , stan z {map.date}.
            </p>
          </>
        )}
      </ScreenBody>
      <BottomNavigation current="events" />
    </>
  );
}
