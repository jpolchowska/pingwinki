'use client';

import { Icon } from '@/components/ui/Icon';
import { usePreferences } from '@/providers/PreferencesProvider';
import { useGoBack } from '@/providers/NavigationProvider';
import styles from './AppHeader.module.css';

type AppHeaderProps =
  | { title: string; backHref?: never }
  /** Screens opened from a list have "Wróć" instead of a title. */
  | { backHref: string; title?: never };

export function AppHeader({ title, backHref }: AppHeaderProps) {
  return (
    <header className={`${styles.header} ${backHref ? styles.withBack : ''}`}>
      {backHref ? <BackButton fallbackHref={backHref} /> : <h1 tabIndex={-1}>{title}</h1>}
      <TextSizeButton />
    </header>
  );
}

function BackButton({ fallbackHref }: { fallbackHref: string }) {
  const goBack = useGoBack();
  return (
    <button type="button" className={styles.back} onClick={() => goBack(fallbackHref)}>
      <Icon name="back" size={22} />
      Wróć
    </button>
  );
}

function TextSizeButton() {
  const { preferences, updatePreferences } = usePreferences();
  return (
    <button
      type="button"
      className={styles.textSize}
      aria-pressed={preferences.big}
      onClick={() => updatePreferences({ big: !preferences.big })}
    >
      <b aria-hidden="true">Aa</b>
      {/* With big text on, the words are replaced by a left arrow ("back to small letters"),
          so the name and the button fit in one line. Screen readers still hear "Duże litery" with its state. */}
      {preferences.big && (
        <svg className={styles.arrow} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M20 12H5M12 5l-7 7 7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <span className={preferences.big ? 'visually-hidden' : undefined}>Duże litery</span>
    </button>
  );
}
