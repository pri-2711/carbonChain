import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../../src/utils/logger.js';

test('redacts keys, bearer tokens and secret-named fields', () => {
  const lines = [];
  const log = createLogger({ secrets: ['my-literal-secret-value'], write: (l) => lines.push(l) });
  log.info('x', {
    note: 'key gsk_abcdefghijklmnopqrstu and Bearer abcdefghijkl and my-literal-secret-value',
    headers: { authorization: 'Bearer zzz', 'x-api-key': 'k' },
    apiKey: 'secret',
    error: new Error('failed with gsk_abcdefghijklmnop'),
  });
  const out = lines.join('\n');
  assert.ok(!out.includes('gsk_abc'));
  assert.ok(!out.includes('abcdefghijkl'));
  assert.ok(!out.includes('my-literal-secret-value'));
  assert.ok(!out.includes('zzz'));
  assert.ok(!out.includes('"secret"'));
  assert.match(out, /\[REDACTED\]/);
});

test('respects the level', () => {
  const lines = [];
  const log = createLogger({ level: 'warn', write: (l) => lines.push(l) });
  log.info('a');
  log.warn('b');
  assert.equal(lines.length, 1);
});
