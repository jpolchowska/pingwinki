import { focusModeHeading, openMode, savedMode, temporaryMode } from './tryb.js';

const temporary = temporaryMode();
if ((temporary ?? savedMode()) === 'bezwzrokowy') {
  import('./bezwzrokowy.js').then(() => {
    const main = document.querySelector('main');
    main.hidden = false;
    focusModeHeading(main.querySelector('h1'));
  }).catch(() => {
    document.querySelector('#startup-error').hidden = false;
  });
} else {
  openMode('standardowy', { temporary: Boolean(temporary) });
}
