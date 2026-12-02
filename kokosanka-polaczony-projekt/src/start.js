import { changeMode, focusModeHeading, openMode, savedMode, temporaryMode } from './tryb.js';
import { initShell } from './shell.js';

const choice = document.querySelector('#interface-choice');
const dialog = document.querySelector('#interface-settings');
const form = choice.querySelector('form');
const heading = choice.querySelector('h1');
const cancel = choice.querySelector('[data-cancel]');
const status = choice.querySelector('[role="alert"]');
const temporary = temporaryMode();
const mode = temporary ?? savedMode();
const continueButton = form.querySelector('[data-temporary]');
let opener;
let closeStandardSession;

function showSettings(button) {
  opener = button;
  status.textContent = '';
  continueButton.hidden = true;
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
async function applyChoice(temporary) {
  const selection = form.elements.mode.value;
  const current = dialog.open ? 'standardowy' : null;
  status.textContent = '';
  if (!await changeMode(selection, current, dialog.open ? '' : location.hash, closeStandardSession, temporary)) {
    continueButton.hidden = false;
    status.textContent = 'Nie udało się zapisać wyboru. Możesz otworzyć wybrany interfejs bez zapisywania.';
  } else if (selection === current) {
    dialog.close();
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  void applyChoice(false);
});
continueButton.addEventListener('click', () => {
  if (form.reportValidity()) void applyChoice(true);
});

if (mode === 'bezwzrokowy') {
  openMode(mode, { temporary: Boolean(temporary) });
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
