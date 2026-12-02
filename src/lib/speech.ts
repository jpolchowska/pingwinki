// Browser speech, used when the ElevenLabs voice call cannot start and for "read aloud".

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

export interface SpeechRecognizer {
  lang: string;
  interimResults: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognizerConstructor = new () => SpeechRecognizer;

export function getSpeechRecognizer(): SpeechRecognizerConstructor | undefined {
  const speechWindow = window as Window & {
    SpeechRecognition?: SpeechRecognizerConstructor;
    webkitSpeechRecognition?: SpeechRecognizerConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function canUseMicrophone(): boolean {
  return Boolean(getSpeechRecognizer() ?? navigator.mediaDevices?.getUserMedia);
}

export function canSpeak(): boolean {
  return 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}

export function speak(text: string, onDone: (failed: boolean) => void, slow = false): void {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'pl-PL';
  utterance.rate = slow ? 0.9 : 1;
  utterance.onend = () => onDone(false);
  utterance.onerror = () => onDone(true);
  window.speechSynthesis.speak(utterance);
}
