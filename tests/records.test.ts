import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssistantRecord } from '../src/assistant/backend.js';
import { decodeHtml, formatRecordTime } from '../src/lib/records.ts';

const event: AssistantRecord = {
  id: 'event-1',
  kind: 'event',
  title: 'Koncert',
  place: 'Gdańsk',
  date: '2026-12-05',
  dayLabel: '5 gru 2026',
  start: '18:00',
  end: '20:00',
  price: 'unknown',
  priceText: 'Cena: brak danych',
  sources: [],
};

test('decodes HTML entities exactly once', () => {
  assert.equal(decodeHtml('&quot;Rock &amp; Roll&quot;'), '"Rock & Roll"');
  assert.equal(decodeHtml('&amp;lt;'), '&lt;');
});

test('shows the event date and hours', () => {
  assert.equal(formatRecordTime(event, '2026-12-02'), '5 gru 2026 · 18:00–20:00');
  assert.equal(formatRecordTime(event, '2026-12-05'), 'Dziś · 18:00–20:00');
});

test('never invents a missing date or time', () => {
  assert.equal(
    formatRecordTime({ ...event, start: '', end: '' }, '2026-12-02'),
    '5 gru 2026 · godzina do sprawdzenia',
  );
  assert.equal(
    formatRecordTime({ ...event, date: null, dayLabel: null }, '2026-12-02'),
    'Termin: brak danych',
  );
});
