'use client';

import Link from 'next/link';
import { Icon, type IconName } from '@/components/ui/Icon';
import { usePreferences } from '@/providers/PreferencesProvider';
import styles from './BottomNavigation.module.css';

export type Tab = 'chat' | 'voice' | 'events' | 'plan';

const TABS: { id: Tab; href: string; label: string; icon: IconName }[] = [
  { id: 'chat', href: '/', label: 'Czat', icon: 'chat' },
  { id: 'voice', href: '/voice', label: 'Rozmowa', icon: 'microphone' },
  { id: 'events', href: '/events', label: 'Wydarzenia', icon: 'list' },
  { id: 'plan', href: '/plan', label: 'Mój plan', icon: 'calendar' },
];

export function BottomNavigation({ current }: { current: Tab }) {
  const { preferences } = usePreferences();
  // Simple mode hides the voice tab (chat, events and the plan stay).
  const tabs = preferences.simple ? TABS.filter((tab) => tab.id !== 'voice') : TABS;

  return (
    <nav
      className={styles.tabs}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
      aria-label="Główne menu"
    >
      {tabs.map((tab) => (
        <Link key={tab.id} href={tab.href} aria-current={tab.id === current ? 'page' : undefined}>
          <Icon name={tab.icon} />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
