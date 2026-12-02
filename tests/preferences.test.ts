import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectNewNeeds, plainText, untilLabel } from '../src/lib/preferences.ts';
import { decodeRouteParam } from '../src/lib/routes.ts';

test('removes Polish characters and punctuation', () => {
  assert.equal(plainText('Jestem na wózku!'), 'jestem na wozku');
  assert.equal(plainText('Łódź, Gdańsk'), 'lodz gdansk');
});

test('detects needs the user mentions', () => {
  assert.deepEqual(detectNewNeeds('Jestem na wózku', []), ['wheelchair']);
  assert.deepEqual(detectNewNeeds('Idę z dzieckiem, bez tłumu proszę', []), ['quiet', 'kids']);
  assert.deepEqual(detectNewNeeds('Coś na wieczór', []), []);
});

test('does not repeat needs that are already selected', () => {
  assert.deepEqual(detectNewNeeds('Jestem na wózku', ['wheelchair']), []);
});

test('shows the time limit', () => {
  assert.equal(untilLabel(18), '18:00');
  assert.equal(untilLabel(22), 'bez limitu');
});

test('decodes route IDs and keeps broken ones', () => {
  assert.equal(decodeRouteParam('place%3Aecs'), 'place:ecs');
  assert.equal(decodeRouteParam('%E0%A4%A'), '%E0%A4%A');
});
