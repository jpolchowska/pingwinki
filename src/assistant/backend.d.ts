// Types for backend.js. They describe the assistant's public API and do not change its code.

/** One accessibility fact: [label, description]. The description may contain HTML entities. */
export type AccessibilityRow = [label: string, description: string];

export interface AssistantRecord {
  id: string;
  kind: 'event' | 'place';
  title: string;
  place: string;
  date: string | null;
  dayLabel: string | null;
  start: string;
  end: string;
  price: 'free' | 'paid' | 'unknown';
  priceText: string;
  about: string;
  tags: string[];
  access: Partial<Record<string, AccessibilityRow>>;
  map: string;
  latitude?: number | null;
  longitude?: number | null;
  sources: [label: string, url: string][];
}

export interface AssistantAnswer {
  text: string;
  ids?: string[];
  more?: string[];
}

export interface AssistantPreferences {
  simple: boolean;
  free: boolean;
  until: string;
  needs: string[];
}

export interface VoiceCallbacks {
  onStatus?: (status: string) => void;
  onMode?: (mode: string) => void;
  onUser?: (text: string) => void;
  onAgent?: (text: string) => void;
  onEnd?: () => void;
}

export const today: string;
export const todayLabel: string;
export const records: AssistantRecord[];

export function askAgent(
  question: string,
  preferences: AssistantPreferences,
): Promise<AssistantAnswer>;
export function resetAgent(): void;
export function startVoice(callbacks: VoiceCallbacks): Promise<unknown>;
export function stopVoice(): Promise<void>;
export function voiceActive(): boolean;
export function onAgentShow(
  listener: (ids: string[], options: { map: boolean }) => void,
): void;
