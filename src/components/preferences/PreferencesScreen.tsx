'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppHeader } from '@/components/layout/AppHeader';
import { ScreenBody } from '@/components/layout/ScreenBody';
import buttons from '@/components/ui/buttons.module.css';
import { NEEDS, untilHour, untilLabel, type NeedId } from '@/lib/preferences';
import { useConversation } from '@/providers/ConversationProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import styles from './PreferencesScreen.module.css';

export function PreferencesScreen() {
  const { preferences, updatePreferences } = usePreferences();
  const { restart } = useConversation();
  const router = useRouter();
  const hour = untilHour(preferences.until);

  const toggleNeed = (id: NeedId, checked: boolean) => {
    const needs = checked
      ? [...new Set([...preferences.needs, id])]
      : preferences.needs.filter((need) => need !== id);
    updatePreferences({ needs });
  };

  return (
    <>
      <AppHeader backHref="/" />
      <ScreenBody>
        <h1 className="visually-hidden" tabIndex={-1}>
          Dla mnie
        </h1>

        <div className={styles.panel}>
          <div className={styles.timeHeading}>
            <label htmlFor="until">Do której masz czas?</label>
            <output htmlFor="until">{untilLabel(hour)}</output>
          </div>
          <input
            id="until"
            className={styles.range}
            type="range"
            min="17"
            max="22"
            step="1"
            value={hour}
            aria-valuetext={untilLabel(hour)}
            onChange={(event) => {
              const value = Number(event.target.value);
              updatePreferences({ until: value >= 22 ? 'late' : String(value) });
            }}
          />
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={preferences.free}
              onChange={(event) => updatePreferences({ free: event.target.checked })}
            />
            Pokazuj tylko to, co za darmo
          </label>
        </div>

        <h2 className={styles.needsTitle}>Czego mam dopilnować?</h2>
        <p className={styles.needsHint}>Zaznacz, jeśli chcesz. Czat uwzględni te preferencje w odpowiedziach.</p>
        <fieldset className={styles.panel}>
          <legend className="visually-hidden">Czego dopilnować</legend>
          {NEEDS.map((need) => (
            <label key={need.id} className={styles.check}>
              <input
                type="checkbox"
                checked={preferences.needs.includes(need.id)}
                onChange={(event) => toggleNeed(need.id, event.target.checked)}
              />
              {need.tile}
            </label>
          ))}
        </fieldset>

        <Link className={`${buttons.primary} ${styles.done}`} href="/">
          Gotowe
        </Link>
        <button
          type="button"
          className={buttons.textLink}
          onClick={() => {
            restart();
            router.push('/');
          }}
        >
          Wyczyść wszystko
        </button>
        <Link className={buttons.textLink} href="/bezwzrokowy">
          Tryb bezwzrokowy
        </Link>
      </ScreenBody>
    </>
  );
}
