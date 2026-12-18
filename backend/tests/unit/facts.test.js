// The backend's approved values must match the project documentation and the
// mobile calculator. If a factor changes in the documentation, this fails
// until facts.js and the knowledge files are updated to match.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONSTANTS, EMISSION_FACTORS, EXCLUDED_TREE_SPECIES, NOT_COUNTED_PLANTS, STRATEGIES, TREE_SPECIES, TREE_SPECIES_YEARLY } from '../../src/knowledge/facts.js';
import { loadApprovedKnowledge } from '../../src/knowledge/index.js';
import { checkPeriods, checkSpecies, checkTables, checkValues } from '../../src/security/outputSecurity.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const technical = `${root}docs/reference/TECHNICAL.md`;
const mobileFactors = `${root}constants/emissionFactors.js`;
const mobileSpecies = `${root}constants/treeSpecies.json`;

test('facts match TECHNICAL.md 4.2 seed table', { skip: !existsSync(technical) && 'TECHNICAL.md not present' }, () => {
  const md = readFileSync(technical, 'utf8');
  const seed = {};
  for (const m of md.matchAll(/^\| `(\w+)` \| ([\d.]+) \| ([^|]+) \|/gm)) seed[m[1]] = Number(m[2]);
  for (const [key, { value }] of Object.entries(EMISSION_FACTORS)) assert.equal(value, seed[key], key);
  assert.equal(CONSTANTS.solar_yield, seed.solar_yield);
  assert.equal(CONSTANTS.period_months, seed.period_months);
  assert.equal(CONSTANTS.tree, seed.tree);
});

test('facts match the 7.1 table and the 7.2 solar formula in TECHNICAL.md', { skip: !existsSync(technical) && 'TECHNICAL.md not present' }, () => {
  const md = readFileSync(technical, 'utf8');
  const sec = md.slice(md.indexOf('### 7.1'), md.indexOf('### 7.2'));
  const rows = [...sec.matchAll(/^\| ([A-Za-z ]+) \| (\w+) \| ([\d.]+) \|$/gm)].map((m) => Number(m[3]));
  assert.deepEqual(rows, [1.02, 1.88, 2.98, 1.75, 2.3, 2.7, 2.7]);
  assert.match(md, /120 × 1\.02 × 2 = 244\.8/);
  assert.equal(Number((CONSTANTS.solar_yield * EMISSION_FACTORS.kwh.value * CONSTANTS.period_months).toFixed(6)), CONSTANTS.solar_per_kwp);
  assert.equal(CONSTANTS.tree_per_year / 6, CONSTANTS.tree);
});

test('facts match the mobile calculator constants', { skip: !existsSync(mobileFactors) && 'mobile constants not present' }, () => {
  const src = readFileSync(mobileFactors, 'utf8');
  for (const [key, { value }] of Object.entries(EMISSION_FACTORS)) {
    assert.match(src, new RegExp(`\\b${key}: ${value.toString().replace('.', '\\.')},`), key);
  }
  assert.match(src, /solar_yield: 120,/);
  assert.match(src, /tree: 5,/);
});

test('exactly three strategies', () => {
  assert.equal(STRATEGIES.length, 3);
});

test('every value quoted in the approved knowledge passes the output value checks', () => {
  for (const chunk of loadApprovedKnowledge()) {
    assert.deepEqual(checkValues(chunk.text), [], chunk.id);
    assert.deepEqual(checkPeriods(chunk.text), [], chunk.id);
    assert.deepEqual(checkSpecies(chunk.text), [], chunk.id);
    assert.deepEqual(checkTables(chunk.text), [], chunk.id);
  }
});

test('tree species match the mobile app\'s species data (constants/treeSpecies.json)', { skip: !existsSync(mobileSpecies) && 'mobile species data not present' }, () => {
  const data = JSON.parse(readFileSync(mobileSpecies, 'utf8'));
  assert.equal(data.unit, 'kg CO2e per tree per 2 months');
  const offered = data.species.filter((s) => s.active);
  const byId = (list) => Object.fromEntries(list.map((s) => [s.id, s]));
  // the same species, in the same order (local species first)
  assert.deepEqual(TREE_SPECIES.map((s) => s.id), offered.map((s) => s.id));
  assert.equal(offered.length, data.species.length); // every species in the data is offered
  for (const s of offered) {
    const mine = byId(TREE_SPECIES)[s.id];
    assert.equal(mine.rate, s.co2SequestrationRate, s.id);
    assert.equal(mine.commonName, s.commonName, s.id);
    assert.equal(mine.scientificName, s.scientificName, s.id);
    assert.equal(Boolean(mine.clientFigure), s.verification.status === 'client-figure', s.id);
    if (s.alsoCalled) assert.ok(mine.names.includes(s.alsoCalled.toLowerCase()), s.id);
  }
  // the removed species are nowhere in the app's data
  const text = JSON.stringify(data).toLowerCase();
  for (const s of EXCLUDED_TREE_SPECIES) assert.ok(!text.includes(s.scientificName.toLowerCase()), s.id);
  // tulsi and wheat: listed, never counted
  assert.deepEqual(NOT_COUNTED_PLANTS.map((p) => [p.id, p.scientificName]), data.otherPlants.map((p) => [p.id, p.scientificName]));
});

test('the approved species table lists every offered species with its rate, and no rate for the others', () => {
  const chunk = loadApprovedKnowledge().find((c) => c.title.includes('Tree species and how much CO2'));
  for (const s of TREE_SPECIES) assert.ok(chunk.text.includes(`| ${s.commonName} | ${s.scientificName} | ${s.rate} |`), s.id);
  for (const s of EXCLUDED_TREE_SPECIES) assert.ok(!chunk.text.includes(s.scientificName), s.id);
  const notCounted = loadApprovedKnowledge().find((c) => c.title.includes('not counted'));
  for (const p of NOT_COUNTED_PLANTS) assert.ok(notCounted.text.includes(p.scientificName) && !chunk.text.includes(p.scientificName), p.id); // named apart, with no rate
  assert.deepEqual(TREE_SPECIES_YEARLY, TREE_SPECIES.map((s) => Number((s.rate * 6).toFixed(2))));
});

test('approved knowledge factor table matches facts.js', () => {
  const table = loadApprovedKnowledge().find((c) => c.id.startsWith('02-emission-factors'));
  for (const { value } of Object.values(EMISSION_FACTORS)) assert.ok(table.text.includes(`| ${value} |`), String(value));
});
