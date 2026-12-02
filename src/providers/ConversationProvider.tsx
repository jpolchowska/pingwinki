'use client';

import { createContext, use, type ReactNode } from 'react';
import { useConversation as useConversationState } from '@/hooks/useConversation';

type ConversationContextValue = ReturnType<typeof useConversationState>;

const ConversationContext = createContext<ConversationContextValue | null>(null);

// Rendered in the root layout, so a call continues when the user opens another screen.
export function ConversationProvider({ children }: { children: ReactNode }) {
  return <ConversationContext value={useConversationState()}>{children}</ConversationContext>;
}

export function useConversation(): ConversationContextValue {
  const value = use(ConversationContext);
  if (!value) throw new Error('useConversation must be used inside ConversationProvider');
  return value;
}
