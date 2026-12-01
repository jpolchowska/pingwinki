export const modeKey = 'gdansk-app-mode';

export function savedMode() {
  try {
    const mode = localStorage.getItem(modeKey);
    return mode === 'standardowy' || mode === 'bezwzrokowy' ? mode : null;
  } catch {
    return null;
  }
}
