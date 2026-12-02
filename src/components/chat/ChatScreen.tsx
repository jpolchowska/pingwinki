'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { ScreenReaderEntry } from '@/components/screen-reader/ScreenReaderEntry';
import { Icon } from '@/components/ui/Icon';
import buttons from '@/components/ui/buttons.module.css';
import { useAssistant } from '@/providers/AssistantProvider';
import { useConversation } from '@/providers/ConversationProvider';
import { ChatComposer } from './ChatComposer';
import { ChatMessage } from './ChatMessage';
import messageStyles from './ChatMessage.module.css';
import styles from './ChatScreen.module.css';

// Two common questions as a quick start.
const STARTERS = [
  { label: 'Ułóż mi plan na dziś', question: 'Ułóż mi plan na dziś' },
  { label: 'Gdzie w pobliżu na kawę?', question: 'Gdzie w pobliżu na kawę?' },
];

const SCROLL_OFFSET = 70;

export function ChatScreen() {
  const { setupProblem, assistant } = useAssistant();
  const { messages, typing, sendMessage } = useConversation();
  const bodyRef = useRef<HTMLElement>(null);
  const lastAnswerRef = useRef<HTMLDivElement>(null);
  // Kokosanka „pisze pierwsza”: powitanie z pogodą widać od razu, zanim ktoś cokolwiek napisze.
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    if (!assistant) return;
    let cancelled = false;
    assistant
      .chatGreeting()
      .then((text) => {
        if (!cancelled) setGreeting(text);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [assistant]);

  // Show the start of a new answer, or the bottom while waiting for one.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || messages.length === 0) return;
    const lastAnswer = lastAnswerRef.current;
    body.scrollTop =
      typing || !lastAnswer || messages.at(-1)?.from === 'me'
        ? body.scrollHeight
        : lastAnswer.offsetTop - SCROLL_OFFSET;
  }, [messages, typing]);

  const lastBotId = messages.findLast((message) => message.from === 'bot')?.id;

  return (
    <>
      <ScreenReaderEntry />
      <AppHeader title="Gdańsk z Kokosanką" />
      <ScreenBody ref={bodyRef}>
        {setupProblem && (
          <p className={styles.problem} role="alert">
            {setupProblem}
          </p>
        )}

        {messages.length > 0 ? (
          <div className={styles.log} role="log" aria-label="Rozmowa z Kokosanką">
            {greeting && (
              <div className={messageStyles.message}>
                <img src="/images/kokosanka-head.svg" alt="Kokosanka" width="40" height="40" />
                <p className={messageStyles.bubble}>{greeting}</p>
              </div>
            )}
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                ref={message.id === lastBotId ? lastAnswerRef : undefined}
              />
            ))}
            {typing && (
              <div className={styles.typing}>
                <img src="/images/kokosanka-head.svg" alt="" width="40" height="40" />
                <p className={styles.dots} aria-label="Kokosanka pisze">
                  <i />
                  <i />
                  <i />
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={styles.welcome}>
              <img
                src="/images/kokosanka-wave.svg"
                alt="Kokosanka, biała pingwinka, na gdańskim nabrzeżu obok Żurawia"
                width="390"
                height="184"
              />
              <h2>Na co masz dziś ochotę?</h2>
            </div>
            {greeting && (
              <div className={messageStyles.message}>
                <img src="/images/kokosanka-head.svg" alt="Kokosanka" width="40" height="40" />
                <p className={messageStyles.bubble} role="status">
                  {greeting}
                </p>
              </div>
            )}
            {/* Quick questions and the needs link sit at the bottom, just above the composer. */}
            <div className={styles.bottom}>
              <div className={styles.starters}>
                {STARTERS.map(({ label, question }) => (
                  <button key={label} type="button" onClick={() => void sendMessage(question)}>
                    {label}
                    <Icon name="next" size={18} />
                  </button>
                ))}
              </div>
              <Link className={`${buttons.textLink} ${styles.preferencesLink}`} href="/preferences">
                Mam czegoś dopilnować?
              </Link>
            </div>
          </>
        )}
      </ScreenBody>
      <ChatComposer />
      <BottomNavigation current="chat" />
    </>
  );
}
