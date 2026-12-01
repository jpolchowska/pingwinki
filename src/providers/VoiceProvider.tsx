'use client';

import { createContext, use, type ReactNode } from 'react';
import { useVoiceConversation } from '@/hooks/useVoiceConversation';

type VoiceContextValue = ReturnType<typeof useVoiceConversation>;

const VoiceContext = createContext<VoiceContextValue | null>(null);

// Rendered in the root layout, so a call continues when the user opens another screen.
export function VoiceProvider({ children }: { children: ReactNode }) {
  return <VoiceContext value={useVoiceConversation()}>{children}</VoiceContext>;
}

export function useVoice(): VoiceContextValue {
  const voice = use(VoiceContext);
  if (!voice) throw new Error('useVoice must be used inside VoiceProvider');
  return voice;
}
