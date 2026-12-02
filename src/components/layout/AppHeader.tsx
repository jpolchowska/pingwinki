'use client';

import { usePathname, useRouter } from 'next/navigation';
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
      {!backHref && <SimpleModeSwitch />}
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
      Duże litery
    </button>
  );
}

function SimpleModeSwitch() {
  const { preferences, updatePreferences } = usePreferences();
  const pathname = usePathname();
  const router = useRouter();

  const toggle = () => {
    const simple = !preferences.simple;
    updatePreferences({ simple, big: simple });
    // Simple mode has no voice tab and no map.
    if (simple && pathname.startsWith('/voice')) router.push('/');
    if (simple && pathname.startsWith('/map')) router.push('/events');
  };

  return (
    <button
      type="button"
      className={styles.modeSwitch}
      role="switch"
      aria-checked={preferences.simple}
      onClick={toggle}
    >
      Prostszy widok
      <i aria-hidden="true" />
    </button>
  );
}
