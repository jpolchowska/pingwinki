'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './PhoneFrame.module.css';

const FRAME_WIDTH = 414;
const FRAME_HEIGHT = 868;
const FRAME_MARGIN = 24;
const CLOCK_REFRESH_MS = 15_000;

// Real phones use the full screen (see the CSS). Larger screens show the app in a phone frame.
export function PhoneFrame({ children }: { children: ReactNode }) {
  const holderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fitToWindow = () => {
      const scale = Math.min(
        1,
        (window.innerHeight - FRAME_MARGIN) / FRAME_HEIGHT,
        (window.innerWidth - FRAME_MARGIN) / FRAME_WIDTH,
      );
      holderRef.current?.style.setProperty('--frame-scale', String(scale));
    };

    fitToWindow();
    window.addEventListener('resize', fitToWindow);
    return () => window.removeEventListener('resize', fitToWindow);
  }, []);

  return (
    <div ref={holderRef} className={styles.holder}>
      <div className={styles.device}>
        <div className={styles.screen}>
          <StatusBar />
          <div className={styles.island} aria-hidden="true" />
          <div className={styles.app}>{children}</div>
          <div className={styles.homeBar} aria-hidden="true">
            <i />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  const [time, setTime] = useState('');

  useEffect(() => {
    const showTime = () => {
      setTime(
        new Date().toLocaleTimeString('pl-PL', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Europe/Warsaw',
        }),
      );
    };

    showTime();
    const timer = setInterval(showTime, CLOCK_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={styles.statusBar} aria-hidden="true">
      <span>{time}</span>
      <svg width="72" height="14" viewBox="0 0 72 14" fill="currentColor">
        <path d="M0 9h3v4H0zM5 7h3v6H5zM10 4h3v9h-3zM15 1h3v12h-3z" />
        <path d="M31 13l-3-3.4a4.5 4.5 0 016 0zM25 6.6a9 9 0 0112 0l-1.7 2a6.3 6.3 0 00-8.6 0zM22 3.2a13.4 13.4 0 0118 0l-1.6 1.9a11 11 0 00-14.8 0z" />
        <rect x="46" y="1.5" width="22" height="11" rx="3" fill="none" stroke="currentColor" opacity=".45" />
        <rect x="48" y="3.5" width="16" height="7" rx="1.5" />
        <path d="M69.5 5v4a2.2 2.2 0 000-4z" opacity=".45" />
      </svg>
    </div>
  );
}
