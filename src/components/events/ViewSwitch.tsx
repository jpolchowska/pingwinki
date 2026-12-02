import Link from 'next/link';
import styles from './ViewSwitch.module.css';

/** Switches the events screen between the list and the map. */
export function ViewSwitch({ current }: { current: 'list' | 'map' }) {
  return (
    <nav className={styles.switch} aria-label="Widok wydarzeń">
      <Link href="/events" replace aria-current={current === 'list' ? 'true' : undefined}>
        Lista
      </Link>
      <Link href="/map" replace aria-current={current === 'map' ? 'true' : undefined}>
        Mapa
      </Link>
    </nav>
  );
}
