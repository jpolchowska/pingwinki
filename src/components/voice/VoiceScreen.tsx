'use client';

import { EventResults } from '@/components/events/EventResults';
import { AppHeader } from '@/components/layout/AppHeader';
import { useVoice } from '@/providers/VoiceProvider';
import { MicrophoneButton } from './MicrophoneButton';
import styles from './VoiceScreen.module.css';

const EXAMPLE_QUESTIONS = ['Co jest za darmo?', 'Czy na jarmarku jest toaleta?'];

export function VoiceScreen() {
  const voice = useVoice();
  const { status, answer, heard, said, problem, results } = voice;
  const showExamples = voice.ready && status === 'idle' && !answer;

  return (
    <>
      <AppHeader title="Rozmowa" />

      <main className={styles.view}>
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
          {answer?.text && <p className={styles.answer}>{answer.text}</p>}
        </div>

        {results.length > 0 && <EventResults records={results} today={voice.today} />}

        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {voice.setupProblem && (
          <p className={styles.problem} role="alert">
            {voice.setupProblem}
          </p>
        )}

        {showExamples && (
          <ul className={styles.examples} aria-label="Przykładowe pytania">
            {EXAMPLE_QUESTIONS.map((question) => (
              <li key={question}>
                <button type="button" onClick={() => void voice.askQuestion(question)}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      {(voice.microphoneAvailable || status === 'speaking') && (
        <MicrophoneButton
          status={status}
          callActive={voice.callActive}
          disabled={!voice.ready}
          onClick={voice.toggleMicrophone}
        />
      )}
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
