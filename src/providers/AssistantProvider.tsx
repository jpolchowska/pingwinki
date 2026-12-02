'use client';

import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import type { AssistantRecord } from '@/assistant/backend.js';

export type Assistant = typeof import('@/assistant/backend.js');

interface AssistantContextValue {
  assistant: Assistant | null;
  setupProblem: string;
  today: string;
  todayLabel: string;
  records: AssistantRecord[];
  findRecord: (id: string) => AssistantRecord | undefined;
}

const AGENT_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID);
const NOT_CONFIGURED = 'Asystentka nie jest jeszcze skonfigurowana.';

const AssistantContext = createContext<AssistantContextValue | null>(null);

// Loads the assistant once, in the browser, so "today" is the visitor's day, not the build day.
export function AssistantProvider({ children }: { children: ReactNode }) {
  const [assistant, setAssistant] = useState<Assistant | null>(null);
  const [setupProblem, setSetupProblem] = useState(AGENT_CONFIGURED ? '' : NOT_CONFIGURED);

  useEffect(() => {
    // Without an agent ID, the browser fallback would look like a working assistant.
    if (!AGENT_CONFIGURED) {
      console.error('NEXT_PUBLIC_ELEVENLABS_AGENT_ID is missing. Add it to .env and restart.');
      return;
    }

    let cancelled = false;
    import('@/assistant/backend.js')
      .then((loaded) => {
        if (!cancelled) setAssistant(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setSetupProblem('Nie udało się uruchomić asystentki. Odśwież stronę i spróbuj ponownie.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const records = assistant?.records ?? [];
  const value: AssistantContextValue = {
    assistant,
    setupProblem,
    today: assistant?.today ?? '',
    todayLabel: assistant?.todayLabel ?? '',
    records,
    findRecord: (id) => records.find((record) => record.id === id),
  };

  return <AssistantContext value={value}>{children}</AssistantContext>;
}

export function useAssistant(): AssistantContextValue {
  const value = use(AssistantContext);
  if (!value) throw new Error('useAssistant must be used inside AssistantProvider');
  return value;
}
