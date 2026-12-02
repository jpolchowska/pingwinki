import assert from 'node:assert/strict';
import test from 'node:test';
import { asksToReadPlan, clearPlan, readPlan, rememberPlan, trackVoicePlan } from '../src/plan-dnia.js';

test('plan survives a new session and Plan B preserves the current plan', () => {
  const entries = new Map();
  globalThis.localStorage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  const answer = { text: 'Plan dnia: o 14:00 spacer, a o 16:00 muzeum.', ids: ['muzeum'] };
  rememberPlan('Ułóż plan dnia', answer);
  assert.deepEqual(readPlan(), answer);
  rememberPlan('Zaproponuj Plan B', { text: 'Plan B: o 14:00 kino, a o 16:00 teatr.' });
  rememberPlan('Zmień plan', { text: 'Plan dnia: czy chcesz zmienić godziny?' });
  assert.deepEqual(readPlan(), answer);

  const voice = trackVoicePlan();
  voice.prompt('Przesuń muzeum na 17:00');
  voice.reply('Sprawdzam dostępne godziny otwarcia muzeum.');
  voice.finish();
  assert.deepEqual(readPlan(), answer);
  voice.reply('Zaktualizowany plan: o 14:00 spacer, a o 17:00 muzeum.');
  voice.finish();
  assert.match(readPlan().text, /17:00/);
  assert.equal(asksToReadPlan('Pokaż plan dnia'), true);
  assert.equal(asksToReadPlan('Reply in English. Read my current plan.'), true);
  assert.equal(asksToReadPlan('Pokaż plan dnia. Potem zamień spacer na muzeum.'), false);
  voice.reply('Zaktualizowany plan: o 16:00 kino, a o 18:00 teatr.');
  voice.finish();
  assert.match(readPlan().text, /17:00/);
  assert.equal(asksToReadPlan('Zmień plan'), false);
  clearPlan();
  assert.equal(readPlan(), null);
});
