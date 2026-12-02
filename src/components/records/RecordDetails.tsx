'use client';

import { useEffect, useState } from 'react';
import type { AssistantRecord } from '@/assistant/backend.js';
import { AppHeader } from '@/components/layout/AppHeader';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordsMap } from '@/components/map/RecordsMap';
import { SaveRecord } from '@/components/plan/SaveButtons';
import buttons from '@/components/ui/buttons.module.css';
import { pointOf } from '@/lib/map';
import { NEEDS } from '@/lib/preferences';
import { decodeHtml, factsForNeed, formatRecordTime, transitRouteUrl } from '@/lib/records';
import { canSpeak, speak, stopSpeaking } from '@/lib/speech';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import { RecordNotFound } from './RecordNotFound';
import styles from './RecordDetails.module.css';

// Topics the screen reports as "brak danych" when the record has no fact about them.
const MISSING_TOPICS: Record<string, string> = {
  wheelchair: 'wjeździe wózkiem',
  lift: 'windzie',
  audio: 'audiodeskrypcji',
  toilet: 'toalecie',
  surface: 'nawierzchni',
  stairs: 'schodach i windach',
  seats: 'miejscach do siedzenia',
  sign: 'języku migowym i napisach',
  quiet: 'tłumie i hałasie',
};

export function RecordDetails({ id, backHref }: { id: string; backHref: string }) {
  const { assistant, findRecord } = useAssistant();
  const record = findRecord(id);

  if (!assistant) return <AppHeader backHref={backHref} />;
  if (!record) return <RecordNotFound backHref={backHref} />;
  return <Details record={record} backHref={backHref} />;
}

function Details({ record, backHref }: { record: AssistantRecord; backHref: string }) {
  const { assistant, today } = useAssistant();
  const { preferences } = usePreferences();
  const [reading, setReading] = useState(false);
  const [readProblem, setReadProblem] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [speechAvailable, setSpeechAvailable] = useState(false);

  useEffect(() => {
    setSpeechAvailable(canSpeak());
    return () => stopSpeaking();
  }, []);

  const title = decodeHtml(record.title);
  const facts: [string, string][] = [
    ['Kiedy', formatRecordTime(record, today)],
    ['Gdzie', decodeHtml(record.place)],
    ['Cena', record.priceText],
  ];
  const accessRows = Object.values(record.access).flatMap((row) => (row ? [row] : []));
  const missing = Object.entries(MISSING_TOPICS)
    .filter(([key]) => !record.access[key])
    .map(([, topic]) => topic);
  const missingText =
    missing.length > 1 ? `${missing.slice(0, -1).join(', ')} oraz ${missing.at(-1)}` : missing[0];
  const onMap = pointOf(record) !== null;

  const chosen = NEEDS.filter((need) => preferences.needs.includes(need.id));
  const unsure = chosen.filter((need) => factsForNeed(record, need).length === 0);
  const question = `Dzień dobry, chcę dziś przyjść na „${title}”${record.start ? ` (${record.start})` : ''}. Czy mogę zapytać o ${unsure.map((need) => need.ask).join(', ')}? Dziękuję.`;

  const readAloud = () => {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    const text = [
      title,
      decodeHtml(record.about),
      ...facts.map(([label, value]) => `${label}: ${value}`),
      ...accessRows.map(([label, value]) => `${label}: ${decodeHtml(value)}`),
      missingText ? `Brak danych o ${missingText}` : '',
    ]
      .filter(Boolean)
      .map((part) => part.replace(/\.$/, ''))
      .join('. ');
    setReadProblem('');
    setReading(true);
    stopSpeaking();
    speak(
      text,
      (failed) => {
        setReading(false);
        setReadProblem(failed ? 'Nie udało się przeczytać na głos.' : '');
      },
      preferences.big,
    );
  };

  const copyQuestion = async () => {
    try {
      await navigator.clipboard.writeText(question);
      setCopyStatus('Skopiowane. Wklej w wiadomości do organizatora.');
    } catch {
      setCopyStatus('Zaznacz tekst powyżej i skopiuj go.');
    }
  };

  return (
    <>
      <AppHeader backHref={backHref} />
      <ScreenBody variant="details">
        <h1 className={styles.title} tabIndex={-1}>
          {title}
        </h1>
        {record.about && <p className={styles.about}>{decodeHtml(record.about)}</p>}

        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        {onMap && (
          <section className={styles.map}>
            <RecordsMap
              records={[record]}
              label="Mapa z miejscem wydarzenia"
              height={220}
              facilities={!preferences.simple}
            />
          </section>
        )}

        {chosen.length > 0 && (
          <section className={styles.forYou}>
            <h2>Dla Ciebie</h2>
            <ul>
              {chosen.map((need) => {
                const known = factsForNeed(record, need);
                return (
                  <li key={need.id}>
                    <strong>{need.topic}</strong>
                    {known.length > 0
                      ? known.map(([label, value]) => `${label}. ${decodeHtml(value)}`).join(' ')
                      : 'Brak danych.'}
                  </li>
                );
              })}
            </ul>
            {unsure.length > 0 && (
              <>
                <p className={styles.question}>{question}</p>
                <button type="button" className={buttons.secondary} onClick={() => void copyQuestion()}>
                  Skopiuj pytanie do organizatora
                </button>
                <p role="status">{copyStatus}</p>
              </>
            )}
          </section>
        )}

        <section className={styles.access}>
          <h2>Dostępność</h2>
          {accessRows.length > 0 && (
            <ul>
              {accessRows.map(([label, value]) => (
                <li key={label}>
                  <strong>{label}</strong>
                  {decodeHtml(value)}
                </li>
              ))}
            </ul>
          )}
          {missingText && <p className={styles.gap}>Brak danych o {missingText}.</p>}
        </section>

        <SaveRecord record={record} />

        <div className={styles.buttons}>
          <a className={buttons.primary} href={transitRouteUrl(record, assistant?.agentOrigin())} target="_blank" rel="noopener noreferrer">
            Wyznacz trasę
          </a>
          {speechAvailable && (
            <button type="button" className={buttons.secondary} onClick={readAloud}>
              {reading ? 'Zatrzymaj czytanie' : 'Przeczytaj na głos'}
            </button>
          )}
        </div>
        <p role="status">{readProblem}</p>

        <div className={styles.sources}>
          {record.sources.map(([name, url]) => (
            <a
              key={url}
              className={buttons.textLink}
              href={decodeHtml(url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Źródło: {name}
            </a>
          ))}
        </div>
      </ScreenBody>
    </>
  );
}
