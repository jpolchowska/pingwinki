// Browser helpers: the microphone check for the voice call and "read aloud" on the details screen.

export function canUseMicrophone(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia);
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
