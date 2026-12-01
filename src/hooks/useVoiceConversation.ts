'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssistantAnswer, AssistantPreferences, AssistantRecord } from '@/assistant/backend.js';
import { decodeHtml, formatRecordTime } from '@/lib/records';
import {
  canSpeak,
  canUseMicrophone,
  getSpeechRecognizer,
  speak,
  stopSpeaking,
  type SpeechRecognizer,
} from '@/lib/speech';

type Assistant = typeof import('@/assistant/backend.js');

export type VoiceStatus = 'idle' | 'thinking' | 'listening' | 'speaking';

interface VoiceState {
  status: VoiceStatus;
  heard: string;
  said: string;
  answer: AssistantAnswer | null;
  problem: string;
}

const INITIAL_STATE: VoiceState = {
  status: 'idle',
  heard: '',
  said: '',
  answer: null,
  problem: '',
};

// The preferences screen is added later. Until then every question uses the defaults.
const DEFAULT_PREFERENCES: AssistantPreferences = {
  simple: false,
  free: false,
  until: 'late',
  needs: [],
};

const AGENT_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID);

const SILENCE_MS = 2200;
const IGNORED_ERRORS = ['no-speech', 'aborted'];
const TEMPORARY_ERRORS = ['network'];

export function useVoiceConversation() {
  const [assistant, setAssistant] = useState<Assistant | null>(null);
  const [setupProblem, setSetupProblem] = useState(
    AGENT_CONFIGURED ? '' : 'Asystentka nie jest jeszcze skonfigurowana.',
  );
  const [microphoneAvailable, setMicrophoneAvailable] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [state, setState] = useState<VoiceState>(INITIAL_STATE);

  // Callbacks outlive a render, so they read the latest state from refs.
  const stateRef = useRef(INITIAL_STATE);
  const assistantRef = useRef<Assistant | null>(null);
  const closingRef = useRef<Promise<void> | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const speechTurnRef = useRef(0);

  const update = useCallback((changes: Partial<VoiceState>) => {
    stateRef.current = { ...stateRef.current, ...changes };
    setState(stateRef.current);
    setCallActive(assistantRef.current?.voiceActive() ?? false);
  }, []);

  // Load the assistant only in the browser, so "today" is the visitor's day, not the build day.
  useEffect(() => {
    let cancelled = false;
    setMicrophoneAvailable(canUseMicrophone());

    // Without an agent ID, the browser fallback would look like a working assistant.
    if (!AGENT_CONFIGURED) {
      console.error('NEXT_PUBLIC_ELEVENLABS_AGENT_ID is missing. Add it to .env and restart.');
      return;
    }

    import('@/assistant/backend.js')
      .then((loaded) => {
        if (cancelled) return;
        assistantRef.current = loaded;
        setAssistant(loaded);

        loaded.onAgentShow((ids) => {
          if (!loaded.voiceActive() || ids.length === 0) return;
          const known = ids.filter((id) => loaded.records.some((record) => record.id === id));
          update({
            answer: {
              ...(stateRef.current.answer ?? { text: '' }),
              ids: known.slice(0, 3),
              more: known.slice(3),
            },
          });
        });
      })
      .catch(() => {
        if (!cancelled) {
          setSetupProblem(
            'Nie udało się uruchomić asystentki. Odśwież stronę i spróbuj ponownie.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [update]);

  const silence = useCallback(() => {
    speechTurnRef.current += 1;
    stopSpeaking();
  }, []);

  const askQuestion = useCallback(
    async (question: string) => {
      const loaded = assistantRef.current;
      if (!loaded || stateRef.current.status === 'thinking') return;

      silence();
      update({ ...INITIAL_STATE, status: 'thinking', said: question });
      const answer = await loaded.askAgent(question, DEFAULT_PREFERENCES);

      if (!canSpeak()) {
        update({ status: 'idle', answer });
        return;
      }

      update({ status: 'speaking', answer });
      const turn = speechTurnRef.current;
      speak(textToSpeak(answer, loaded), (failed) => {
        if (turn !== speechTurnRef.current) return;
        update({
          status: 'idle',
          problem: failed
            ? 'Nie udało się przeczytać na głos. Odpowiedź masz na ekranie.'
            : '',
        });
      });
    },
    [silence, update],
  );

  const startBrowserRecognition = useCallback(() => {
    const Recognizer = getSpeechRecognizer();
    if (!Recognizer) return;

    const recognizer = new Recognizer();
    recognizerRef.current = recognizer;
    recognizer.lang = 'pl-PL';
    recognizer.interimResults = true;
    update({ ...INITIAL_STATE, status: 'listening' });

    const fail = (error: string) => {
      clearTimeout(silenceTimerRef.current);
      const temporary = TEMPORARY_ERRORS.includes(error);
      if (!temporary) setMicrophoneAvailable(false);
      update({
        status: 'idle',
        problem: temporary
          ? 'Mikrofon się nie włączył. Spróbuj jeszcze raz.'
          : 'Mikrofon tu nie działa. Wybierz pytanie poniżej.',
      });
    };

    recognizer.onresult = (event) => {
      if (stateRef.current.status !== 'listening') return;
      const heard = Array.from(event.results, (result) => result[0]?.transcript ?? '')
        .join(' ')
        .trim();
      update({ heard });
      clearTimeout(silenceTimerRef.current);
      if (heard) silenceTimerRef.current = setTimeout(() => recognizer.stop(), SILENCE_MS);
    };

    recognizer.onerror = ({ error }) => {
      if (recognizerRef.current === recognizer && !IGNORED_ERRORS.includes(error)) fail(error);
    };

    recognizer.onend = () => {
      if (recognizerRef.current !== recognizer || stateRef.current.status !== 'listening') return;
      clearTimeout(silenceTimerRef.current);
      const { heard } = stateRef.current;
      if (heard) void askQuestion(heard);
      else update({ status: 'idle', problem: 'Nic nie usłyszałam. Spróbuj jeszcze raz.' });
    };

    try {
      recognizer.start();
    } catch {
      fail('unavailable');
    }
  }, [askQuestion, update]);

  const startConversation = useCallback(async () => {
    const loaded = assistantRef.current;
    if (!loaded) return;

    silence();
    update({ ...INITIAL_STATE, status: 'thinking' });

    try {
      // A late disconnect from the previous call would otherwise end the new one.
      await closingRef.current;
      await loaded.startVoice({
        onMode: (mode) => {
          if (!loaded.voiceActive()) return;
          update({ status: mode === 'speaking' ? 'speaking' : 'listening' });
        },
        onStatus: (status) => {
          if (status === 'connected' && stateRef.current.status === 'thinking') {
            update({ status: 'listening' });
          }
        },
        onUser: (text) => update({ said: text }),
        onAgent: (text) => update({ answer: { ...stateRef.current.answer, text } }),
        onEnd: () => update({ status: 'idle' }),
      });
      update(stateRef.current.status === 'thinking' ? { status: 'listening' } : {});
    } catch {
      if (getSpeechRecognizer()) {
        startBrowserRecognition();
        return;
      }
      update({
        status: 'idle',
        problem: 'Nie udało się połączyć z rozmową głosową. Sprawdź mikrofon i spróbuj ponownie.',
      });
    }
  }, [silence, startBrowserRecognition, update]);

  const toggleMicrophone = useCallback(() => {
    const loaded = assistantRef.current;
    if (!loaded) return;

    if (loaded.voiceActive()) {
      closingRef.current = loaded.stopVoice();
      update({ status: 'idle' });
      return;
    }

    switch (stateRef.current.status) {
      case 'thinking':
        return;
      case 'listening':
        clearTimeout(silenceTimerRef.current);
        recognizerRef.current?.stop();
        return;
      case 'speaking':
        silence();
        update({ status: 'idle' });
        return;
      case 'idle':
        void startConversation();
    }
  }, [silence, startConversation, update]);

  return {
    ...state,
    ready: assistant !== null,
    setupProblem,
    microphoneAvailable,
    callActive,
    today: assistant?.today ?? '',
    results: findRecords(state.answer?.ids ?? [], assistant),
    askQuestion,
    toggleMicrophone,
  };
}

function findRecords(ids: string[], assistant: Assistant | null): AssistantRecord[] {
  return ids.flatMap((id) => assistant?.records.find((record) => record.id === id) ?? []);
}

function textToSpeak(answer: AssistantAnswer, assistant: Assistant): string {
  const records = findRecords(answer.ids ?? [], assistant);
  if (records.length < 2) return answer.text;

  const list = records
    .slice(0, 3)
    .map((record) => `${decodeHtml(record.title)}, ${formatRecordTime(record, assistant.today)}.`);
  return [answer.text, ...list].join(' ');
}
