import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// SHA-256 of the approved assistant files (with LF line endings).
// backend.js differs from the original in one line: the agent ID comes only from .env.
// recurring-masses.js differs in one line: the path to data/manual/recurring-masses.json.
// backend.js and tools.js join two team versions: Mass schedules (main) and vera/kokosanka-agent.
// The other files are exact copies.
const APPROVED_HASHES = {
  'backend.js': '4bb94ab73a6ae229b87a2c9e17e4f25612e7e6dbf5816a582a32adba2acc01b4',
  'tools.js': '331509c35af8850849645f43c5cd2977100006265d5d6d94ecd9fa1a3be297e4',
  'recommendations.js': '1a6bc4cd44d35e5a7068d2a6bdb2db5fae752d8d4face5892981cd3b29069881',
  'weather.js': 'fdce05a9e63118c8b8cbe7880048ecbe889ba0f9cfc2e4adbf36c87f797f5edb',
  'recurring-masses.js': '4c3ab15fff2477c4dbf820f8bf2dc95a75dd4d083d30a2bfe3cf90e0149d0a7a',
};

for (const [fileName, approvedHash] of Object.entries(APPROVED_HASHES)) {
  test(`${fileName} matches the approved version`, async () => {
    const file = await readFile(new URL(`../src/assistant/${fileName}`, import.meta.url), 'utf8');
    const hash = createHash('sha256').update(file.replaceAll('\r\n', '\n')).digest('hex');

    assert.equal(hash, approvedHash, `${fileName} was changed. Restore it before committing.`);
  });
}
