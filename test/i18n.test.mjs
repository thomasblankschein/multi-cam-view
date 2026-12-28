import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { LANGUAGES, messages, translate } from '../src/renderer/i18n.mjs';

test('all languages define the same messages', () => {
  for (const language of LANGUAGES) {
    assert.deepEqual(Object.keys(messages[language]).sort(), Object.keys(messages.en).sort());
  }
});

test('all messages used in the page exist', async () => {
  const html = await readFile(new URL('../src/renderer/index.html', import.meta.url), 'utf8');
  for (const [, key] of html.matchAll(/data-i18n(?:-title)?="(\w+)"/g)) {
    assert.ok(key in messages.en, `missing message: ${key}`);
  }
});

test('inserts values', () => {
  assert.equal(translate('de', 'cameraNumber', { n: 2 }), 'Kamera 2');
});
