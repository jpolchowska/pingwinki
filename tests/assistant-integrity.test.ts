import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// SHA-256 of the approved assistant files (with LF line endings).
// backend.js differs from the original in one line: the agent ID comes only from .env.
// recurring-masses.js differs in one line: the path to data/manual/recurring-masses.json.
// backend.js and tools.js join the team versions: Mass schedules, vera/kokosanka-agent, vera/transport and vera/kalendarz.
// The other files are exact copies.
const APPROVED_HASHES = {
  'backend.js': '4baf24d98a8c7cb1dca41695748d9eb0488351615cff64e10f59f0bb405b0d06',
  'tools.js': '02fda6d15e5762426995e0013446be5cc681275388d8341bcf01e669758f6581',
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
