'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Answer } from '@/lib/answers';
import { DEFAULT_PREFERENCES, detectNewNeeds, type Preferences } from '@/lib/preferences';
import { canUseMicrophone } from '@/lib/speech';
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
  said: string;
  answer: Answer | null;
  problem: string;
}

const IDLE_VOICE: VoiceState = { status: 'idle', said: '', answer: null, problem: '' };

/** Chat and voice share one conversation. Voice is only the call with the team's ElevenLabs agent. */
export function useConversation() {
  const { assistant, findRecord } = useAssistant();
  const { preferences, updatePreferences } = usePreferences();

  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [voice, setVoice] = useState(IDLE_VOICE);
  const [callActive, setCallActive] = useState(false);
  // Assume yes until checked in the browser, so the screen does not flash a warning.
  const [microphoneAvailable, setMicrophoneAvailable] = useState(true);

  // Callbacks outlive a render, so they read the latest values from refs.
  const preferencesRef = useRef<Preferences>(DEFAULT_PREFERENCES);
  const voiceRef = useRef(IDLE_VOICE);
  const typingRef = useRef(false);
  const turnRef = useRef(0);
  const nextIdRef = useRef(1);
  const closingRef = useRef<Promise<void> | null>(null);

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

  // Shows what the agent found with its tools during a voice call: events, a day plan,
  // places from OpenStreetMap or a route button.
  useEffect(() => {
    if (!assistant) return;
    assistant.onAgentShow((ids, { map, plan, origin, route, nearby, dayPlan } = {}) => {
      if (!assistant.voiceActive()) return;
      const shown = ids.filter((id) => findRecord(id));
      if (shown.length === 0 && !route && !nearby?.length) return;
      const found: Partial<Answer> = shown.length
        ? {
            ids: shown.slice(0, 3),
            more: shown.slice(3),
            map: map ? shown : undefined,
            plan: plan ? { origin: origin ?? null } : undefined,
            dayPlan: plan ? dayPlan : undefined,
            nearby: undefined,
          }
        : {};
      // Places from OpenStreetMap replace the earlier events on screen.
      if (nearby?.length) {
        Object.assign(found, {
          nearby: { points: nearby, origin: origin ?? null },
          ids: undefined,
          more: undefined,
          map: undefined,
          plan: undefined,
          dayPlan: undefined,
        });
      }
      updateVoice({ answer: { ...(voiceRef.current.answer ?? { text: '' }), ...found, route } });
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

      // The assistant still reads `simple`; the app has only the standard view.
      const answer: Answer = { ...(await assistant.askAgent(question, { ...asked, simple: false })), noted };
      if (turn !== turnRef.current) return null;
      addMessage({ from: 'bot', text: answer.text, answer });
      setBusy(false);
      return answer;
    },
    [addMessage, assistant, updatePreferences],
  );

  const startCall = useCallback(async () => {
    if (!assistant) return;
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
      updateVoice({
        status: 'idle',
        problem: 'Nie udało się połączyć z Kokosanką. Sprawdź mikrofon i internet albo napisz na czacie.',
      });
    }
  }, [addMessage, assistant, updateVoice]);

  const toggleMicrophone = useCallback(() => {
    if (!assistant) return;
    if (assistant.voiceActive()) {
      closingRef.current = assistant.stopVoice();
      updateVoice({ status: 'idle' });
      return;
    }
    if (voiceRef.current.status === 'thinking') return;
    void startCall();
  }, [assistant, startCall, updateVoice]);

  /** The voice screen reports when it is visible. Leaving it clears the screen, but a live call continues. */
  const setVoiceScreenVisible = useCallback(
    (visible: boolean) => {
      if (visible || assistant?.voiceActive()) return;
      updateVoice(IDLE_VOICE);
    },
    [assistant, updateVoice],
  );

  const updateVoiceAnswer = useCallback(
    (changes: Partial<Answer>) => {
      if (voiceRef.current.answer) updateVoice({ answer: { ...voiceRef.current.answer, ...changes } });
    },
    [updateVoice],
  );

  /** "Wyczyść wszystko": forgets the conversation and needs, keeps the text size. */
  const restart = useCallback(() => {
    const { big } = preferencesRef.current;
    updatePreferences({ ...DEFAULT_PREFERENCES, big });
    setMessages([]);
    setBusy(false);
    turnRef.current += 1;
    assistant?.resetAgent();
    closingRef.current = assistant?.stopVoice() ?? null;
    updateVoice(IDLE_VOICE);
  }, [assistant, updatePreferences, updateVoice]);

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
      displayText: voice.answer?.text ?? '',
      toggleMicrophone,
      updateAnswer: updateVoiceAnswer,
      setScreenVisible: setVoiceScreenVisible,
    },
  };
}
