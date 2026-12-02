import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLibraryHours, streetAndNumber } from '../scripts/data/places-sync.ts';

test('reads library hours: "nieczynne" is closed, missing or unreadable hours are unknown', () => {
  const hours = parseLibraryHours([
    'Godziny otwarcia', 'Poniedziałek', '10.00-18.00', 'Piątek', '10.00-.18.00', 'Sobota', 'nieczynne', 'Niedziela', 'Kilka słów o filii',
  ]);
  assert.deepEqual(hours?.weekly, [{ days: [1], opens: '10:00', closes: '18:00' }]);
  assert.equal(hours?.note, 'Nieczynne: sobota. Godziny nieczytelne lub niepodane: piątek, niedziela.');
  assert.equal(hours?.holidays, null);
});

test('reads street and number for the map lookup', () => {
  assert.deepEqual(streetAndNumber('ul. Nowiny 2b, 80-020 Gdańsk'), { name: 'Nowiny', number: '2b' });
  assert.deepEqual(streetAndNumber('ul. Starowiejska 15/16, 80-534 Gdańsk'), { name: 'Starowiejska', number: '15/16' });
  assert.deepEqual(streetAndNumber('(tymczasowo) ul. Kolonijna 2 (w Przychodni)'), { name: 'Kolonijna', number: '2' });
});
