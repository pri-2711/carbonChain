// How the user's saved calculations are shown to the answer model and the
// reviewer (src/services/calculationsContext.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DETAIL_ALL,
  DETAIL_LATEST,
  DETAIL_MAX,
  detailBlock,
  formatCalculations,
  savedAtText,
  selectDetailed,
  summaryLine,
} from '../../src/services/calculationsContext.js';
import { netNegativeCalculation, savedCalculation, solarDebitCalculation } from '../fixtures/savedCalculations.js';

const many = (n) => Array.from({ length: n }, (_, i) => savedCalculation(i + 1));

test('not sent, or none saved, is said plainly', () => {
  assert.match(formatCalculations(undefined, 'Show my calculations'), /^Not available: this app did not send saved calculations/);
  assert.match(formatCalculations([], 'Show my calculations'), /^None yet: no calculations are saved on this phone/);
});

test('one calculation in full: entries with units, sources, offsets, balance and the options the app shows', () => {
  const text = detailBlock(savedCalculation(1));
  assert.equal(
    text,
    [
      'Calculation 1, saved 1 Dec 2026, 14:05:',
      '- Entries: grid electricity 250 kWh; LPG 14.2 kg',
      '- Gross emissions 297.32 kg CO2e: electricity 255.00, LPG 42.32 (other sources 0)',
      '- Offsets: solar 0.00 (existing capacity 0 kWp), trees 0.00, total 0.00 kg CO2e',
      '- Balance: net 297.32 kg CO2e, carbon debit remaining',
      // no solar panels: only the trees option, as in the app (owner, 15 Dec 2026)
      '- The option the app shows to cover the debit: Trees only 60 trees (300.00). The solar options are shown only for a household with solar panels, and this one has none entered',
    ].join('\n'),
  );
  // with solar panels, all three
  assert.equal(
    detailBlock(solarDebitCalculation(4)).split('\n').at(-1),
    '- The three options to cover the debit: Solar only 2.4 kWp, 7 panels of 350 Wp (offset 599.76); Trees only 118 trees (590.00); Solar + trees 50:50 1.2 kWp, 4 panels of 350 Wp (342.72) and 59 trees (295.00), together 637.72 kg CO2e',
  );
  // panels without a rating still count as solar details
  const panelsOnly = savedCalculation(5, { entries: { kwh: 250, lpg: 14.2, panels: 6 } });
  assert.match(detailBlock(panelsOnly), /The three options to cover the debit: Solar only 1\.22 kWp/);
  const sunny = detailBlock(netNegativeCalculation(2));
  assert.match(sunny, /total solar capacity 3 kWp/);
  assert.match(sunny, /net 0\.00 kg CO2e shown \(offsets are 632\.40 kg CO2e larger than emissions\), net-negative balance/); // shown as 0, as in the apps
  assert.doesNotMatch(sunny, /-632/);
  assert.doesNotMatch(sunny, /options/);
});

test('summary line and saved time', () => {
  assert.equal(savedAtText('2026-12-13T14:05:12+05:30'), '13 Dec 2026, 14:05');
  assert.equal(summaryLine(savedCalculation(3)), 'Calculation 3 (3 Dec 2026, 14:05): gross 297.32, offsets 0.00, net 297.32 kg CO2e; carbon debit remaining');
});

test(`up to ${DETAIL_ALL} calculations are all shown in full, sorted by number`, () => {
  const list = many(DETAIL_ALL).reverse();
  const text = formatCalculations(list, 'hello');
  assert.match(text, new RegExp(`^${DETAIL_ALL} saved on the user's phone.*Calculation ${DETAIL_ALL} is the latest`));
  assert.doesNotMatch(text, /In brief only/);
  assert.ok(text.indexOf('Calculation 1, saved') < text.indexOf('Calculation 2, saved'));
  assert.equal((text.match(/, saved /g) || []).length, DETAIL_ALL);
});

test('more than that: everything in brief, the latest and the named ones in full', () => {
  const list = many(25);
  const full = (q, ctx) => [...selectDetailed(list, q, ctx)].sort((a, b) => a - b);
  const latest = Array.from({ length: DETAIL_LATEST }, (_, i) => 25 - DETAIL_LATEST + 1 + i);
  assert.deepEqual(full('What does a carbon debit mean?'), latest);
  assert.deepEqual(full('Show calculation 4'), [4, ...latest]);
  assert.deepEqual(full('compare #5 with entry 7'), [5, 7, ...latest]);
  assert.deepEqual(full('calculations 2 and 6, please'), [2, 6, ...latest]);
  assert.deepEqual(full('and my first one?'), [1, ...latest]);
  assert.deepEqual(full('what did I enter on 9 December?'), [9, ...latest]);
  assert.deepEqual(full('and on Dec 12th?'), [12, ...latest]);
  assert.deepEqual(full('in a table', ['Show calculation 11']), [11, ...latest]); // a follow-up keeps the one named before
  assert.deepEqual(full('calculation 99'), latest); // not saved: nothing to show
  assert.equal(full('How has my footprint changed over time?').length, DETAIL_MAX);

  const text = formatCalculations(list, 'Show calculation 4');
  assert.match(text, /In brief only/);
  assert.match(text, /Calculation 4, saved 4 Dec 2026/);
  assert.match(text, /Calculation 5 \(5 Dec 2026, 14:05\): gross 297\.32/);
});

test('only numbers, fixed words and dates reach the models', () => {
  const text = formatCalculations(many(3), 'x');
  assert.doesNotMatch(text, /[<>{}]/);
});
