'use client';

import { useEffect } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ScreenBody } from '@/components/layout/ScreenBody';
import { AnswerResults } from '@/components/records/AnswerResults';
import buttons from '@/components/ui/buttons.module.css';
import { useAssistant } from '@/providers/AssistantProvider';
import { useConversation } from '@/providers/ConversationProvider';
import { MicrophoneButton } from './MicrophoneButton';
import styles from './VoiceScreen.module.css';

const EXAMPLE_QUESTIONS = ['Co jest za darmo?', 'Czy na jarmarku jest toaleta?'];

export function VoiceScreen() {
  const { assistant, setupProblem } = useAssistant();
  const { voice } = useConversation();
  const { status, answer, heard, said, problem, setScreenVisible } = voice;
  const showExamples = assistant && status === 'idle' && !answer;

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

        {status === 'listening' && (
          <p className={styles.answer} aria-live="polite">
            {heard}
          </p>
        )}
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

        {showExamples && (
          <ul className={styles.examples} aria-label="Przykładowe pytania">
            {EXAMPLE_QUESTIONS.map((question) => (
              <li key={question}>
                <button type="button" onClick={() => void voice.askAloud(question)}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        )}
      </ScreenBody>

      {voice.microphoneAvailable ? (
        <MicrophoneButton
          status={status}
          callActive={voice.callActive}
          disabled={!assistant}
          onClick={voice.toggleMicrophone}
        />
      ) : (
        status === 'speaking' && (
          <div className={styles.stopBar}>
            <button type="button" className={buttons.secondary} onClick={voice.stopSpeaking}>
              Przerwij
            </button>
          </div>
        )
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
    return voice.microphoneAvailable ? 'Naciśnij mikrofon i mów' : 'O co chcesz zapytać?';
  }
}
