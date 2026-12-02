'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAssistant } from '@/providers/AssistantProvider';
import { useConversation } from '@/providers/ConversationProvider';
import styles from './ChatComposer.module.css';

export function ChatComposer() {
  const { assistant } = useAssistant();
  const { typing, sendMessage } = useConversation();
  const [draft, setDraft] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim() || typing || !assistant) return;
    void sendMessage(draft);
    setDraft('');
  };

  return (
    <form className={styles.composer} onSubmit={submit}>
      <label className="visually-hidden" htmlFor="message">
        Wiadomość
      </label>
      <input
        id="message"
        name="message"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Napisz do Kokosanki"
        autoComplete="off"
        enterKeyHint="send"
      />
      {draft ? (
        <button type="submit" className={styles.send} aria-label="Wyślij" disabled={!assistant}>
          <Icon name="send" />
        </button>
      ) : (
        <Link className={styles.voice} href="/voice" aria-label="Powiedz głosem">
          <Icon name="microphone" />
        </Link>
      )}
    </form>
  );
}
