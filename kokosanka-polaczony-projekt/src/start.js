import { changeMode, focusModeHeading, openMode, savedMode } from './tryb.js';
import { initShell } from './shell.js';

const choice = document.querySelector('#interface-choice');
const dialog = document.querySelector('#interface-settings');
const form = choice.querySelector('form');
const heading = choice.querySelector('h1');
const cancel = choice.querySelector('[data-cancel]');
const status = choice.querySelector('[role="alert"]');
const mode = savedMode();
let opener;
let closeStandardSession;

function showSettings(button) {
  opener = button;
  status.textContent = '';
  form.elements.mode.value = 'standardowy';
  cancel.hidden = false;
  heading.textContent = 'Zmień interfejs';
  dialog.append(choice);
  choice.hidden = false;
  dialog.showModal();
  heading.focus();
}

cancel.addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (opener?.isConnected) opener.focus();
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const selection = form.elements.mode.value;
  const current = dialog.open ? 'standardowy' : null;
  status.textContent = '';
  if (!await changeMode(selection, current, dialog.open ? '' : location.hash, closeStandardSession)) {
    status.textContent = 'Nie udało się zapisać wyboru. Zezwól przeglądarce na zapis danych tej witryny i spróbuj ponownie.';
  } else if (selection === current) {
    dialog.close();
  }
});

if (mode === 'bezwzrokowy') {
  openMode(mode);
} else if (mode === 'standardowy') {
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-interface-settings]');
    if (button) showSettings(button);
  });
  import('./app.js').then(({ closeStandardSession: closeSession }) => {
    closeStandardSession = closeSession;
    const standard = document.querySelector('#standard-app');
    standard.hidden = false;
    initShell().hidden = false;
    focusModeHeading(standard.querySelector('h1'));
  }).catch(() => {
    document.querySelector('#startup-error').hidden = false;
  });
} else {
  document.title = 'Wybierz interfejs · Kokosanka';
  form.reset();
  choice.hidden = false;
  initShell().hidden = false;
  heading.focus();
}
