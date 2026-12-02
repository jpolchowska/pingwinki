'use client';

import { useEffect } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { AnswerResults } from '@/components/records/AnswerResults';
import { useAssistant } from '@/providers/AssistantProvider';
import { useConversation } from '@/providers/ConversationProvider';
import { MicrophoneButton } from './MicrophoneButton';
import styles from './VoiceScreen.module.css';

export function VoiceScreen() {
  const { assistant, setupProblem } = useAssistant();
  const { voice } = useConversation();
  const { status, answer, said, problem, setScreenVisible } = voice;

  useEffect(() => {
    setScreenVisible(true);
    return () => setScreenVisible(false);
  }, [setScreenVisible]);

  return (
    <>
      <AppHeader title="Rozmowa" />

      <ScreenBody variant="voice">
        <img
          className={`${styles.mascot} ${answer ? styles.mascotSmall : ''}`}
          src={`/images/kokosanka-${getMascotPose()}.svg`}
          alt="Kokosanka na gdańskim nabrzeżu"
          width="390"
          height="184"
        />

        <h2 className={styles.title} role="status">
          {getTitle()}
        </h2>

        {said && <p className={styles.said}>„{said}”</p>}
        <div aria-live="polite">
          {voice.displayText && <p className={styles.answer}>{voice.displayText}</p>}
        </div>

        {answer && (
          <div className={styles.results}>
            <AnswerResults answer={answer} onChange={voice.updateAnswer} />
          </div>
        )}

        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {setupProblem && (
          <p className={styles.problem} role="alert">
            {setupProblem}
          </p>
        )}

        {!voice.microphoneAvailable && (
          <p className={styles.problem} role="alert">
            Ta przeglądarka nie daje dostępu do mikrofonu. Napisz na czacie.
          </p>
        )}
      </ScreenBody>

      {voice.microphoneAvailable && (
        <MicrophoneButton
          status={status}
          callActive={voice.callActive}
          disabled={!assistant}
          onClick={voice.toggleMicrophone}
        />
      )}
      <BottomNavigation current="voice" />
    </>
  );

  function getMascotPose() {
    if (status === 'speaking') return 'talk';
    if (status === 'listening' || answer) return 'listen';
    return 'wave';
  }

  function getTitle() {
    if (status === 'thinking') return 'Szukam odpowiedzi';
    if (status === 'listening') return 'Słucham';
    if (status === 'speaking') return 'Odpowiadam';
    if (answer) return 'Powiedz coś jeszcze';
    return voice.microphoneAvailable ? 'Naciśnij mikrofon i porozmawiaj z Kokosanką' : 'Rozmowa głosowa niedostępna';
  }
}
