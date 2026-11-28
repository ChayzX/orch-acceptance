import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordfreq } from '../src/wordfreq.js';

test('smoke: core module imports and exports wordfreq()', () => {
  assert.equal(typeof wordfreq, 'function');
  assert.deepEqual(wordfreq(), []);
});
