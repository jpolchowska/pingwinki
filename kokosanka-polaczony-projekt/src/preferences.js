const key = 'gdansk-app';

export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

export function savePreferences(preferences) {
  try { localStorage.setItem(key, JSON.stringify({ ...readPreferences(), ...preferences })); }
  catch { /* Pamięć lokalna może być niedostępna. */ }
}
