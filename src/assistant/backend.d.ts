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

export interface MapPoint {
  lat: number;
  lon: number;
}

/** A place found by szukaj_w_poblizu in OpenStreetMap. `id` and `href` are its OpenStreetMap page. */
export interface NearbyPoint extends MapPoint {
  id: string;
  title: string;
  href: string;
}

export interface NearbyResult {
  points: NearbyPoint[];
  origin: MapPoint | null;
}

/** A day plan from uloz_plan_dnia / zmien_plan with the PLANNED times (events and breaks). */
export interface DayPlan {
  date: string;
  items: { id: string | null; title: string; start: string; end: string }[];
}

export interface AssistantAnswer {
  text: string;
  ids?: string[];
  more?: string[];
  nearby?: NearbyResult;
  /** Google Maps route from prowadz_do / prowadz_do_miejsca – shown as a button under the answer. */
  route?: string;
  /** The day plan Kokosanka made – can be saved in „Mój plan”. */
  dayPlan?: DayPlan;
}

/** What the agent's tools ask the screen to show. */
export interface AgentShowOptions {
  map?: boolean;
  /** A day plan: numbered points in plan order. */
  plan?: boolean;
  origin?: MapPoint | null;
  /** A Google Maps link the browser did not let the agent open by itself. */
  route?: string;
  nearby?: NearbyPoint[];
  dayPlan?: DayPlan;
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
export function onAgentShow(listener: (ids: string[], options?: AgentShowOptions) => void): void;
/** The start point set by the agent (ustaw_start), or null. */
export function agentOrigin(): MapPoint | null;
export function chatGreeting(): Promise<string>;
/** Tells Kokosanka what the user saved in „Mój plan” (sent at the start of a conversation and after changes). */
export function setSavedPlan(text: string): void;
