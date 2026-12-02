const modeKey = 'gdansk-app-mode';
const focusParam = 'zmiana-interfejsu';
const temporaryParam = 'tryb-sesji';
const paths = { standardowy: './index.html', bezwzrokowy: './bezwzrokowy.html' };

function isMode(mode) {
  return Object.hasOwn(paths, mode);
}

export function savedMode() {
  try {
    const mode = localStorage.getItem(modeKey);
    return isMode(mode) ? mode : null;
  } catch {
    return null;
  }
}

export function temporaryMode() {
  const mode = new URLSearchParams(location.search).get(temporaryParam);
  return isMode(mode) ? mode : null;
}

export function openMode(mode, { focus = false, hash = '', temporary = false } = {}) {
  const url = new URL(paths[mode], location.href);
  if (focus) url.searchParams.set(focusParam, '1');
  if (temporary) url.searchParams.set(temporaryParam, mode);
  if (mode === 'standardowy') url.hash = hash;
  location.replace(url);
}

let switching = false;

export async function changeMode(mode, currentMode, hash, closeSession, temporary = false) {
  if (switching) return true;
  if (!isMode(mode)) return false;
  if (!temporary) {
    try {
      localStorage.setItem(modeKey, mode);
    } catch {
      return false;
    }
  }
  if (mode !== currentMode || (temporaryMode() && !temporary)) {
    switching = true;
    if (closeSession) {
      // SDK may wait on the network when closing a dropped connection.
      let timeout;
      try {
        await Promise.race([
          Promise.resolve().then(closeSession),
          new Promise(resolve => { timeout = setTimeout(resolve, 600); }),
        ]);
      } catch { /* Do not keep the user on the old interface. */ }
      finally { clearTimeout(timeout); }
    }
    openMode(mode, { focus: true, hash, temporary });
  }
  return true;
}

export function focusModeHeading(heading) {
  const url = new URL(location.href);
  if (url.searchParams.get(focusParam) !== '1') return;
  url.searchParams.delete(focusParam);
  history.replaceState(history.state, '', url);
  heading?.focus({ preventScroll: true });
}
