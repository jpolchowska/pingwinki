'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { isScreenReaderModeSaved, SCREEN_READER_PATH } from '@/lib/screenReaderMode';
import styles from './ScreenReaderEntry.module.css';

/**
 * The first thing a screen reader reads on the home screen: a link to the screen reader mode.
 * It is invisible on screen (it shows only when focused with a keyboard), so the home screen
 * looks the same for everyone else. Someone who chose the mode before goes straight to it.
 */
export function ScreenReaderEntry() {
  const router = useRouter();

  useEffect(() => {
    if (isScreenReaderModeSaved()) router.replace(SCREEN_READER_PATH);
  }, [router]);

  return (
    <Link className={styles.skip} href={SCREEN_READER_PATH}>
      Tryb dla osób niewidomych: rozmowa głosowa z Kokosanką
    </Link>
  );
}
