'use client';

import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { loadPlan, planForAgent, savePlan, sortEntries, type PlanEntry } from '@/lib/myplan';
import { useAssistant } from './AssistantProvider';

interface MyPlanContextValue {
  entries: PlanEntry[];
  /** Adds entries; an entry with the same key is replaced (e.g. the plan saved again after „coś bliżej”). */
  addEntries: (entries: PlanEntry[]) => void;
  removeEntry: (key: string) => void;
  has: (key: string) => boolean;
}

const MyPlanContext = createContext<MyPlanContextValue | null>(null);

/** „Mój plan”: saved events, day plans and own tasks, remembered in the browser. */
export function MyPlanProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<PlanEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setEntries(loadPlan());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) savePlan(entries);
  }, [loaded, entries]);

  // Kokosanka knows the plan: „co mam jutro w planie?” works in chat and in a voice call.
  const { assistant } = useAssistant();
  useEffect(() => {
    if (loaded && assistant) assistant.setSavedPlan(planForAgent(entries, assistant.today));
  }, [loaded, assistant, entries]);

  const addEntries = useCallback((added: PlanEntry[]) => {
    setEntries((current) => {
      const keys = new Set(added.map((entry) => entry.key));
      return sortEntries([...current.filter((entry) => !keys.has(entry.key)), ...added]);
    });
  }, []);

  const removeEntry = useCallback((key: string) => {
    setEntries((current) => current.filter((entry) => entry.key !== key));
  }, []);

  const has = useCallback((key: string) => entries.some((entry) => entry.key === key), [entries]);

  return <MyPlanContext value={{ entries, addEntries, removeEntry, has }}>{children}</MyPlanContext>;
}

export function useMyPlan(): MyPlanContextValue {
  const value = use(MyPlanContext);
  if (!value) throw new Error('useMyPlan must be used inside MyPlanProvider');
  return value;
}
