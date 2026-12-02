'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { answerText, spokenAnswer, type Answer } from '@/lib/answers';
import { DEFAULT_PREFERENCES, detectNewNeeds, type Preferences } from '@/lib/preferences';
import {
  canSpeak,
  canUseMicrophone,
  getSpeechRecognizer,
  speak,
  stopSpeaking,
  type SpeechRecognizer,
} from '@/lib/speech';
import { useAssistant } from '@/providers/AssistantProvider';
import { usePreferences } from '@/providers/PreferencesProvider';

export interface Message {
  id: number;
  from: 'me' | 'bot';
  text: string;
  answer?: Answer;
}

export type VoiceStatus = 'idle' | 'thinking' | 'listening' | 'speaking';

interface VoiceState {
  status: VoiceStatus;
  heard: string;
  said: string;
  answer: Answer | null;
  problem: string;
}

const IDLE_VOICE: VoiceState = { status: 'idle', heard: '', said: '', answer: null, problem: '' };
const SILENCE_MS = 2200;
const IGNORED_ERRORS = ['no-speech', 'aborted'];
const TEMPORARY_ERRORS = ['network'];

/** Chat and voice share one conversation, like in the previous version of the app. */
export function useConversation() {
  const { assistant, findRecord, today } = useAssistant();
  const { preferences, updatePreferences } = usePreferences();

  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [voice, setVoice] = useState(IDLE_VOICE);
  const [callActive, setCallActive] = useState(false);
  const [microphoneAvailable, setMicrophoneAvailable] = useState(false);

  // Callbacks outlive a render, so they read the latest values from refs.
  const preferencesRef = useRef<Preferences>(DEFAULT_PREFERENCES);
  const voiceRef = useRef(IDLE_VOICE);
  const typingRef = useRef(false);
  const turnRef = useRef(0);
  const nextIdRef = useRef(1);
  const speechTurnRef = useRef(0);
  const onVoiceScreenRef = useRef(false);
  const closingRef = useRef<Promise<void> | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  useEffect(() => {
    setMicrophoneAvailable(canUseMicrophone());
  }, []);

  const updateVoice = useCallback(
    (changes: Partial<VoiceState>) => {
      voiceRef.current = { ...voiceRef.current, ...changes };
      setVoice(voiceRef.current);
      setCallActive(assistant?.voiceActive() ?? false);
    },
    [assistant],
  );

  const setBusy = (busy: boolean) => {
    typingRef.current = busy;
    setTyping(busy);
  };

  const addMessage = useCallback((message: Omit<Message, 'id'>) => {
    const id = nextIdRef.current++;
    setMessages((current) => [...current, { ...message, id }]);
  }, []);

  const updateAnswer = useCallback((messageId: number, changes: Partial<Answer>) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.answer
          ? { ...message, answer: { ...message.answer, ...changes } }
          : message,
      ),
    );
  }, []);

  // Shows results the agent found with its tools during a voice call.
  useEffect(() => {
    if (!assistant) return;
    assistant.onAgentShow((ids, { map }) => {
      if (!assistant.voiceActive() || ids.length === 0) return;
      const shown = ids.filter((id) => findRecord(id));
      updateVoice({
        answer: {
          ...(voiceRef.current.answer ?? { text: '' }),
          ids: shown.slice(0, 3),
          more: shown.slice(3),
          map: map ? shown : undefined,
          pick: 0,
        },
      });
    });
  }, [assistant, findRecord, updateVoice]);

  /** Sends a question through the text channel and adds both sides to the conversation. */
  const ask = useCallback(
    async (text: string): Promise<Answer | null> => {
      const question = text.trim();
      if (!assistant || typingRef.current || !question) return null;

      const turn = ++turnRef.current;
      addMessage({ from: 'me', text: question });
      setBusy(true);

      const current = preferencesRef.current;
      const noted = detectNewNeeds(question, current.needs);
      const asked = noted.length ? { ...current, needs: [...current.needs, ...noted] } : current;
      if (noted.length) updatePreferences({ needs: asked.needs });

      const answer: Answer = { ...(await assistant.askAgent(question, asked)), noted };
      if (turn !== turnRef.current) return null;
      addMessage({ from: 'bot', text: answer.text, answer });
      setBusy(false);
      return answer;
    },
    [addMessage, assistant, updatePreferences],
  );

  const silence = useCallback(() => {
    speechTurnRef.current += 1;
    stopSpeaking();
  }, []);

  /** Asks a question from the voice screen and reads the answer with the browser voice. */
  const askAloud = useCallback(
    async (question: string) => {
      if (typingRef.current) return;
      silence();
      updateVoice({ ...IDLE_VOICE, status: 'thinking', said: question });

      const answer = await ask(question);
      if (!answer || !onVoiceScreenRef.current) return;
      if (!canSpeak()) {
        updateVoice({ status: 'idle', answer });
        return;
      }

      updateVoice({ status: 'speaking', answer });
      const turn = speechTurnRef.current;
      const simple = preferencesRef.current.simple;
      speak(
        spokenAnswer(answer, simple, findRecord, today),
        (failed) => {
          if (turn !== speechTurnRef.current) return;
          updateVoice({
            status: 'idle',
            problem: failed ? 'Nie udało się przeczytać na głos. Odpowiedź masz na ekranie.' : '',
          });
        },
        preferencesRef.current.big,
      );
    },
    [ask, findRecord, silence, today, updateVoice],
  );

  const startBrowserRecognition = useCallback(() => {
    const Recognizer = getSpeechRecognizer();
    if (!Recognizer) return;

    const recognizer = new Recognizer();
    recognizerRef.current = recognizer;
    recognizer.lang = 'pl-PL';
    recognizer.interimResults = true;
    updateVoice({ ...IDLE_VOICE, status: 'listening' });

    const fail = (error: string) => {
      clearTimeout(silenceTimerRef.current);
      const temporary = TEMPORARY_ERRORS.includes(error);
      if (!temporary) setMicrophoneAvailable(false);
      updateVoice({
        status: 'idle',
        problem: temporary
          ? 'Mikrofon się nie włączył. Spróbuj jeszcze raz.'
          : 'Mikrofon tu nie działa. Wybierz pytanie poniżej albo napisz na czacie.',
      });
    };

    recognizer.onresult = (event) => {
      if (voiceRef.current.status !== 'listening') return;
      const heard = Array.from(event.results, (result) => result[0]?.transcript ?? '')
        .join(' ')
        .trim();
      updateVoice({ heard });
      clearTimeout(silenceTimerRef.current);
      if (heard) silenceTimerRef.current = setTimeout(() => recognizer.stop(), SILENCE_MS);
    };
    recognizer.onerror = ({ error }) => {
      if (recognizerRef.current === recognizer && !IGNORED_ERRORS.includes(error)) fail(error);
    };
    recognizer.onend = () => {
      if (recognizerRef.current !== recognizer || voiceRef.current.status !== 'listening') return;
      clearTimeout(silenceTimerRef.current);
      const { heard } = voiceRef.current;
      if (heard) void askAloud(heard);
      else updateVoice({ status: 'idle', problem: 'Nic nie usłyszałam. Spróbuj jeszcze raz.' });
    };

    try {
      recognizer.start();
    } catch {
      fail('unavailable');
    }
  }, [askAloud, updateVoice]);

  const startCall = useCallback(async () => {
    if (!assistant) return;
    silence();
    updateVoice({ ...IDLE_VOICE, status: 'thinking' });

    try {
      // A late disconnect from the previous call would otherwise end the new one.
      await closingRef.current;
      await assistant.startVoice({
        onMode: (mode) => {
          if (!assistant.voiceActive()) return;
          updateVoice({ status: mode === 'speaking' ? 'speaking' : 'listening' });
        },
        onStatus: (status) => {
          if (status === 'connected' && voiceRef.current.status === 'thinking') {
            updateVoice({ status: 'listening' });
          }
        },
        onUser: (text) => {
          updateVoice({ said: text });
          addMessage({ from: 'me', text });
        },
        onAgent: (text) => {
          const answer: Answer = { ...voiceRef.current.answer, text };
          updateVoice({ answer });
          addMessage({ from: 'bot', text, answer: { text, ids: answer.ids, more: answer.more } });
        },
        onEnd: () => updateVoice({ status: 'idle' }),
      });
      updateVoice(voiceRef.current.status === 'thinking' ? { status: 'listening' } : {});
    } catch {
      if (getSpeechRecognizer()) {
        startBrowserRecognition();
        return;
      }
      updateVoice({
        status: 'idle',
        problem: 'Nie udało się połączyć z rozmową głosową. Sprawdź mikrofon albo napisz na czacie.',
      });
    }
  }, [addMessage, assistant, silence, startBrowserRecognition, updateVoice]);

  const toggleMicrophone = useCallback(() => {
    if (!assistant) return;
    if (assistant.voiceActive()) {
      closingRef.current = assistant.stopVoice();
      updateVoice({ status: 'idle' });
      return;
    }

    switch (voiceRef.current.status) {
      case 'thinking':
        return;
      case 'listening':
        clearTimeout(silenceTimerRef.current);
        recognizerRef.current?.stop();
        return;
      case 'speaking':
        silence();
        updateVoice({ status: 'idle' });
        return;
      case 'idle':
        void startCall();
    }
  }, [assistant, silence, startCall, updateVoice]);

  /** The voice screen reports when it is visible. Leaving it ends everything except a live call. */
  const setVoiceScreenVisible = useCallback(
    (visible: boolean) => {
      onVoiceScreenRef.current = visible;
      if (visible || assistant?.voiceActive()) return;
      silence();
      clearTimeout(silenceTimerRef.current);
      recognizerRef.current?.abort();
      recognizerRef.current = null;
      updateVoice(IDLE_VOICE);
    },
    [assistant, silence, updateVoice],
  );

  const stopSpeakingAnswer = useCallback(() => {
    silence();
    updateVoice({ status: 'idle' });
  }, [silence, updateVoice]);

  const updateVoiceAnswer = useCallback(
    (changes: Partial<Answer>) => {
      if (voiceRef.current.answer) updateVoice({ answer: { ...voiceRef.current.answer, ...changes } });
    },
    [updateVoice],
  );

  /** "Wyczyść wszystko": forgets the conversation and needs, keeps text size and simple view. */
  const restart = useCallback(() => {
    const { big, simple } = preferencesRef.current;
    updatePreferences({ ...DEFAULT_PREFERENCES, big, simple });
    setMessages([]);
    setBusy(false);
    turnRef.current += 1;
    assistant?.resetAgent();
    closingRef.current = assistant?.stopVoice() ?? null;
    silence();
    updateVoice(IDLE_VOICE);
  }, [assistant, silence, updatePreferences, updateVoice]);

  return {
    messages,
    typing,
    sendMessage: ask,
    updateAnswer,
    restart,
    voice: {
      ...voice,
      callActive,
      microphoneAvailable,
      displayText: voice.answer ? answerText(voice.answer, preferences.simple) : '',
      askAloud,
      toggleMicrophone,
      stopSpeaking: stopSpeakingAnswer,
      updateAnswer: updateVoiceAnswer,
      setScreenVisible: setVoiceScreenVisible,
    },
  };
}
