import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

// SHA-256 of the approved assistant files (with LF line endings).
// backend.js differs from the original in one line: the agent ID comes only from .env.
// The other files are exact copies.
const APPROVED_HASHES = {
  'backend.js': '5e43002dc4ba6118ba375e956b19bd314f28e90dd38a54219e02de664408bee7',
  'tools.js': 'dd0c396f171ab43f1a1dd8f31e9f99014a20f0d859b8c505ad872cd54180639a',
  'recommendations.js': '8718058ed00d0fffd68e5019f684d2489fc630858fa0dd325ea0c4e12bc5a4d7',
  'weather.js': 'fdce05a9e63118c8b8cbe7880048ecbe889ba0f9cfc2e4adbf36c87f797f5edb',
};

for (const [fileName, approvedHash] of Object.entries(APPROVED_HASHES)) {
  test(`${fileName} matches the approved version`, async () => {
    const file = await readFile(new URL(`../src/assistant/${fileName}`, import.meta.url), 'utf8');
    const hash = createHash('sha256').update(file.replaceAll('\r\n', '\n')).digest('hex');

    assert.equal(hash, approvedHash, `${fileName} was changed. Restore it before committing.`);
  });
}
