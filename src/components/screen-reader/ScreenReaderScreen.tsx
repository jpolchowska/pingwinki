'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { RecordList } from '@/components/records/RecordList';
import buttons from '@/components/ui/buttons.module.css';
import { answerIds } from '@/lib/answers';
import { saveScreenReaderMode } from '@/lib/screenReaderMode';
import { useAssistant } from '@/providers/AssistantProvider';
import { useConversation } from '@/providers/ConversationProvider';
import styles from './ScreenReaderScreen.module.css';

/**
 * A minimal screen for blind users, based on the team's screen reader mode:
 * one big button for the voice call with Kokosanka, a text field, and the last answer.
 * It uses the same assistant and conversation as the rest of the app.
 */
export function ScreenReaderScreen() {
  const { assistant, setupProblem, findRecord } = useAssistant();
  const { messages, typing, sendMessage, voice } = useConversation();
  const router = useRouter();
  const [draft, setDraft] = useState('');

  // Opening this screen remembers the choice: next time the app starts here.
  useEffect(() => saveScreenReaderMode(true), []);

  const last = messages.findLast((message) => message.from === 'bot');
  const found = (last?.answer ? answerIds(last.answer) : []).flatMap((id) => findRecord(id) ?? []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim() || typing || !assistant) return;
    void sendMessage(draft);
    setDraft('');
  };

  const leave = () => {
    saveScreenReaderMode(false);
    router.push('/');
  };

  return (
    <>
      <AppHeader title="Tryb bezwzrokowy" />
      <ScreenBody>
        <p className={styles.help} id="call-help">
          Naciśnij duży przycisk i powiedz, co chcesz dziś robić w Gdańsku. Kokosanka odpowie głosem. Możesz też
          wpisać pytanie niżej.
        </p>

        <button
          type="button"
          className={`${buttons.primary} ${styles.call} ${voice.callActive ? styles.active : ''}`}
          aria-describedby="call-help"
          disabled={!assistant || !voice.microphoneAvailable}
          onClick={voice.toggleMicrophone}
        >
          {voice.callActive ? 'Zakończ rozmowę' : 'Rozpocznij rozmowę z Kokosanką'}
        </button>

        <p className={styles.status} role="status">
          {callStatus()}
        </p>
        {voice.problem && (
          <p className={styles.problem} role="alert">
            {voice.problem}
          </p>
        )}
        {setupProblem && (
          <p className={styles.problem} role="alert">
            {setupProblem}
          </p>
        )}
        {!voice.microphoneAvailable && (
          <p className={styles.problem} role="alert">
            Ta przeglądarka nie daje dostępu do mikrofonu. Wpisz pytanie niżej.
          </p>
        )}

        <form className={styles.form} onSubmit={submit}>
          <label htmlFor="screen-reader-question">Pytanie do Kokosanki</label>
          <input
            id="screen-reader-question"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" className={buttons.secondary} disabled={!assistant || typing}>
            Wyślij pytanie
          </button>
        </form>

        {/* Typed answers are read out automatically. During a call Kokosanka already speaks them. */}
        <p className="visually-hidden" role="status">
          {typing ? 'Kokosanka szuka odpowiedzi.' : !voice.callActive && last ? last.text : ''}
        </p>

        {last && (
          <section className={styles.answer} aria-labelledby="answer-title">
            <h2 id="answer-title">Ostatnia odpowiedź Kokosanki</h2>
            <p>{last.text}</p>
            {found.length > 0 && (
              <>
                <h3>Znalezione propozycje</h3>
                <RecordList records={found} compact />
              </>
            )}
          </section>
        )}

        <button type="button" className={`${buttons.textLink} ${styles.leave}`} onClick={leave}>
          Przejdź do widoku standardowego
        </button>
      </ScreenBody>
    </>
  );

  function callStatus(): string {
    if (typing) return 'Kokosanka szuka odpowiedzi.';
    if (voice.status === 'thinking') return 'Łączę z Kokosanką.';
    if (!voice.callActive) return '';
    return voice.status === 'speaking' ? 'Kokosanka mówi.' : 'Kokosanka słucha. Mów śmiało.';
  }
}
