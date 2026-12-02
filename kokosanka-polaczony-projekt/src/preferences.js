const key = 'gdansk-app';

export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    delete value.simple;
    return value;
  } catch {
    return {};
  }
}

export function savePreferences(preferences) {
  try { localStorage.setItem(key, JSON.stringify({ ...readPreferences(), ...preferences })); }
  catch { /* Pamięć lokalna może być niedostępna. */ }
}
