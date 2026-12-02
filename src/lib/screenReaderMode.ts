// Remembers that the user chose the screen reader mode, so the app opens it next time.
// Browsers do not tell a page whether VoiceOver or TalkBack is on, so the choice is the user's.

const STORAGE_KEY = 'gdansk-app-mode';
const SCREEN_READER = 'screen-reader';

export const SCREEN_READER_PATH = '/bezwzrokowy';

export function isScreenReaderModeSaved(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === SCREEN_READER;
  } catch {
    return false;
  }
}

export function saveScreenReaderMode(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, SCREEN_READER);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the mode works until the page is closed.
  }
}
