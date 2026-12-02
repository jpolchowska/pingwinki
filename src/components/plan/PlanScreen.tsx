'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import list from '@/components/records/RecordList.module.css';
import buttons from '@/components/ui/buttons.module.css';
import { Icon } from '@/components/ui/Icon';
import { addDays, dayMonth, downloadCalendar, longDay, monthTitle, newTask, startOfWeek, taskFromText, type PlanEntry } from '@/lib/myplan';
import { useAssistant } from '@/providers/AssistantProvider';
import { useMyPlan } from '@/providers/MyPlanProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import styles from './PlanScreen.module.css';

type View = 'day' | 'week' | 'month';
const VIEWS: [View, string][] = [
  ['day', 'Dzień'],
  ['week', 'Tydzień'],
  ['month', 'Miesiąc'],
];

/** „Mój plan” – built like the events screen: the same switch, the same white list. */
export function PlanScreen() {
  const { today } = useAssistant();
  const { entries, addEntries, removeEntry } = useMyPlan();
  const { preferences } = usePreferences();
  const [view, setView] = useState<View>('day');
  const [day, setDay] = useState('');
  const [task, setTask] = useState('');

  // /plan?dzien=2026-12-05 opens that day (link „Zobacz” after saving).
  useEffect(() => {
    const picked = new URLSearchParams(window.location.search).get('dzien');
    if (picked && /^\d{4}-\d{2}-\d{2}$/.test(picked)) setDay(picked);
  }, []);

  const current = day || today;
  const shown: View = preferences.simple ? 'day' : view;
  const [from, to] = useMemo(() => {
    if (!current) return ['', ''];
    if (shown === 'day') return [current, current];
    if (shown === 'week') return [startOfWeek(current), addDays(startOfWeek(current), 6)];
    const month = current.slice(0, 7);
    return [`${month}-01`, addDays(`${nextMonth(month)}-01`, -1)];
  }, [current, shown]);
  const visible = entries.filter((entry) => entry.date >= from && entry.date <= to);

  if (!today) {
    return (
      <>
        <AppHeader title="Mój plan" />
        <ScreenBody>{null}</ScreenBody>
        <BottomNavigation current="plan" />
      </>
    );
  }

  const move = (direction: 1 | -1) => {
    if (shown === 'day') setDay(addDays(current, direction));
    else if (shown === 'week') setDay(addDays(current, 7 * direction));
    else setDay(`${direction > 0 ? nextMonth(current.slice(0, 7)) : prevMonth(current.slice(0, 7))}-01`);
  };
  const label =
    shown === 'day'
      ? `${current === today ? 'Dziś, ' : current === addDays(today, 1) ? 'Jutro, ' : ''}${longDay(current)}`
      : shown === 'week'
        ? `${dayMonth(from)} – ${dayMonth(to)}`
        : monthTitle(from);

  const add = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const { title, start } = taskFromText(task);
    if (!title) return;
    addEntries([newTask(current, title, start)]);
    setTask('');
  };

  return (
    <>
      <AppHeader title="Mój plan" />
      <ScreenBody>
        {!preferences.simple && (
          <nav className={styles.switch} aria-label="Widok planu">
            {VIEWS.map(([id, name]) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
                {name}
              </button>
            ))}
          </nav>
        )}

        <div className={styles.dateRow}>
          <button type="button" onClick={() => move(-1)} aria-label="Wcześniej">
            <Icon name="back" size={20} />
          </button>
          <span>{label}</span>
          <button type="button" onClick={() => move(1)} aria-label="Później">
            <Icon name="next" size={20} />
          </button>
        </div>

        {visible.length > 0 ? (
          <ul className={list.list}>
            {visible.map((entry, index) => (
              <li key={entry.key}>
                {shown !== 'day' && entry.date !== visible[index - 1]?.date && <p className={styles.dayName}>{longDay(entry.date)}</p>}
                <Row entry={entry} onRemove={() => removeEntry(entry.key)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>
            {shown === 'day' ? 'Na ten dzień nic jeszcze nie zapisano.' : 'Nic jeszcze nie zapisano.'}{' '}
            <Link className={buttons.textLink} href="/">
              Zapytaj Kokosankę
            </Link>{' '}
            albo{' '}
            <Link className={buttons.textLink} href="/events">
              zobacz wydarzenia
            </Link>
            .
          </p>
        )}

        {shown === 'day' && (
          <form className={styles.add} onSubmit={add}>
            <label className="visually-hidden" htmlFor="task">
              Dopisz coś do planu
            </label>
            <input id="task" value={task} onChange={(e) => setTask(e.target.value)} placeholder="Dopisz coś, np. apteka o 15" autoComplete="off" />
            <button type="submit" className={buttons.secondary} disabled={!task.trim()}>
              Dodaj
            </button>
          </form>
        )}

        {visible.length > 0 && (
          <button type="button" className={`${buttons.textLink} ${styles.export}`} onClick={() => downloadCalendar(visible, `moj-plan-${from}.ics`)}>
            Dodaj do kalendarza w telefonie
          </button>
        )}
      </ScreenBody>
      <BottomNavigation current="plan" />
    </>
  );
}

/** One row, like a row on the events list: time, title, place. */
function Row({ entry, onRemove }: { entry: PlanEntry; onRemove: () => void }) {
  const time = entry.start ? `${entry.start}${entry.end ? `–${entry.end}` : ''}` : 'W ciągu dnia';
  const body = (
    <>
      <span className={list.time}>{time}</span>
      <span className={list.body}>
        <strong>{entry.title}</strong>
        {entry.place && <span className={list.muted}>{entry.place}</span>}
      </span>
    </>
  );
  return (
    <div className={styles.row}>
      {entry.recordId ? (
        <Link className={list.row} href={`/events/${encodeURIComponent(entry.recordId)}`}>
          {body}
        </Link>
      ) : (
        <div className={list.row}>{body}</div>
      )}
      <button type="button" className={styles.remove} onClick={onRemove} aria-label={`Usuń z planu: ${entry.title}`}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

function nextMonth(month: string) {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7);
}

function prevMonth(month: string) {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, m - 2, 1)).toISOString().slice(0, 7);
}
