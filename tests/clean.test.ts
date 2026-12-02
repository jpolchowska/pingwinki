import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pastMonthFiles } from '../scripts/data/clean.ts';

test('pastMonthFiles picks only months that have ended', () => {
  const files = [
    '2026-11.json',
    '2026-12.json',
    '2027-01.json',
    'events-2025-12.csv',
    'events-2026-12.csv',
    'places.csv',
    'coverage.csv',
    'rejected.csv',
  ];

  assert.deepEqual(pastMonthFiles(files, '2026-12'), ['2026-11.json', 'events-2025-12.csv']);
});
