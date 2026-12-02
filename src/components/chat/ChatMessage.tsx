'use client';

import Link from 'next/link';
import { forwardRef } from 'react';
import { AnswerResults } from '@/components/records/AnswerResults';
import buttons from '@/components/ui/buttons.module.css';
import { answerText } from '@/lib/answers';
import { NEEDS } from '@/lib/preferences';
import type { Message } from '@/hooks/useConversation';
import { useConversation } from '@/providers/ConversationProvider';
import { usePreferences } from '@/providers/PreferencesProvider';
import styles from './ChatMessage.module.css';

export const ChatMessage = forwardRef<HTMLDivElement, { message: Message }>(function ChatMessage(
  { message },
  ref,
) {
  const { preferences } = usePreferences();
  const { updateAnswer } = useConversation();
  const { answer } = message;

  if (message.from === 'me') {
    return (
      <div className={`${styles.message} ${styles.mine}`}>
        <p className={styles.bubble}>
          <span className="visually-hidden">Ty: </span>
          {message.text}
        </p>
      </div>
    );
  }

  const noted = answer?.noted ?? [];
  const hidden = answer?.more ?? [];

  return (
    <>
      <div ref={ref} className={styles.message}>
        <img src="/images/kokosanka-head.svg" alt="Kokosanka" width="40" height="40" />
        <p className={styles.bubble}>{answer ? answerText(answer, preferences.simple) : message.text}</p>
      </div>

      {noted.length > 0 && (
        <p className={styles.noted}>
          Zapamiętałam:{' '}
          {noted.map((id) => NEEDS.find((need) => need.id === id)?.tile.toLowerCase()).join(', ')}.
          <Link className={buttons.textLink} href="/preferences">
            Zmień
          </Link>
        </p>
      )}

      {answer && (
        <AnswerResults answer={answer} onChange={(changes) => updateAnswer(message.id, changes)} />
      )}

      {answer && !preferences.simple && hidden.length > 0 && (
        <button
          type="button"
          className={`${buttons.textLink} ${styles.more}`}
          onClick={() =>
            updateAnswer(message.id, { ids: [...(answer.ids ?? []), ...hidden], more: [] })
          }
        >
          Pokaż pozostałe ({hidden.length})
        </button>
      )}
    </>
  );
});
