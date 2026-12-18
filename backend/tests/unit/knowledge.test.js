import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApprovedKnowledge } from '../../src/knowledge/index.js';
import { createKnowledgeService, formatReference } from '../../src/services/knowledgeService.js';

const kb = createKnowledgeService();
const ids = (q, ctx) => kb.retrieve(q, ctx).map((c) => c.id.split('#')[0]);

test('loads the approved sections, each with sources', () => {
  const chunks = loadApprovedKnowledge();
  assert.ok(chunks.length >= 20);
  for (const c of chunks) {
    assert.ok(c.text.length > 0, c.id);
    // project documents, or (published statistics) a named publication and its date
    if (c.file.startsWith('13-')) assert.match(c.sources, /Global Carbon Budget 2026.*published 10 November 2026.*Our World in Data/, c.id);
    else if (c.file.startsWith('14-')) assert.match(c.sources, /CIAAW.*NIST Chemistry WebBook.*Radiocarbon.*IPCC Sixth Assessment Report/, c.id);
    else assert.match(c.sources, /TECHNICAL\.md|CALCULATION\.md|app\//, c.id);
  }
});

test('always includes the emission factor table', () => {
  assert.ok(ids('hello').includes('02-emission-factors'));
});

test('retrieves the relevant sections', () => {
  assert.ok(ids('How does Carbon Chain calculate tree sequestration?').includes('05-tree-sequestration'));
  assert.ok(ids('How does Carbon Chain work out the offset from my solar panels?').includes('04-solar-offset'));
  assert.ok(ids('What are the Net Zero recommendations?').includes('07-net-zero-strategies'));
  assert.ok(ids('How can I reduce emissions from cooking?').includes('03-gross-emissions'));
  assert.ok(ids('Are results certified?').includes('11-limitations'));
  assert.ok(ids('How do I use the app?').includes('10-using-the-apps'));
  // the home dashboard, What if, Compare, past conversations and Listen (14 December 2026)
  for (const q of [
    'How do I compare two calculations?',
    'What does the What if slider do?',
    'Where are my old conversations?',
    'Can the app read the answer aloud?',
    'What is my biggest source of emissions on the home screen?',
    // the app in Gujarati or Hindi (15 December 2026)
    'How do I change the app language to Gujarati?',
    'Can I use the app in Hindi?',
    'Is the PDF report in Gujarati?',
    // Plant trees: organisations and plantation drives (15 December 2026)
    'Where can I get young trees to plant in Rajkot?',
    'Which organisations can plant trees for me?',
    'How do I plan a tree plantation drive in the app?',
    // Community Assessment: a village's or a city's Net Zero (16 December 2026)
    'How do I import a CSV file of households for my village?',
    'Can I import households from an Excel file?',
    'How do I see my village’s totals in the app?',
    'How do I add households to a locality?',
    'How do I start a community assessment for a city?',
    // a bill's PDF (16 December 2026)
    'Can the app read my electricity bill PDF?',
  ]) {
    assert.ok(ids(q).includes('10-using-the-apps'), q);
  }
  // the solar step's question and the panel rating's 3.5 kWp to start with (16 December 2026)
  assert.ok(ids('Why is the panel rating 3.5 kWp in the solar step?').includes('09-calculator-inputs'));
  const reference = formatReference(kb.retrieve('How do I change the app language to Gujarati?'));
  assert.match(reference, /language button at the top right of home/);
  assert.match(reference, /CSV export keeps English column names/);
  const planting = formatReference(kb.retrieve('Which organisations can plant trees for me?'));
  assert.match(planting, /Plant trees with an organisation/);
  assert.match(planting, /Carbon Chain sends nothing/);
  assert.match(planting, /What you plant is not counted in your carbon results/);
  const groups = formatReference(kb.retrieve('How do I import a CSV file of households for my village?'));
  assert.match(groups, /Import a file/);
  assert.match(groups, /works out every household's result with its own calculation/);
  assert.match(groups, /no sign-in/);
  // the bill in rupees, worked back with the tariff; LPG as 14.2 kg cylinders only
  const inputs = formatReference(kb.retrieve('How does the app work out units from my electricity bill amount in rupees?'));
  assert.match(inputs, /worked back to units with its slabs/);
  assert.match(inputs, /only the standard 14\.2 kg home cylinder/);
  const pdf = formatReference(kb.retrieve('Can the app read my electricity bill PDF?'));
  assert.match(pdf, /A scanned PDF has no text|a scanned PDF \(a picture with no text\)/);
  const solar = formatReference(kb.retrieve('Why is the panel rating 3.5 kWp in the solar step?'));
  assert.match(solar, /starts at 3\.5 kWp \(3,500 Wp\)/);
  assert.match(solar, /Nothing is filled in for a home without panels/);
});

test('retrieves the species table and the published figures (refused-questions screenshot)', () => {
  // The answer model reads the reference from the top, so what the answer
  // rests on should come early.
  const at = (q, title, ctx) => formatReference(kb.retrieve(q, ctx)).indexOf(title);
  const table = '[Tree species: Tree species and how much CO2 they absorb]';
  for (const q of [
    'Give sample species of trees by which I can reduce the net carbon emissions in the form of table',
    'Give sample species of trees',
    'Which tree species absorb the most CO2?',
    'neem or banyan, which is better?',
  ]) {
    const i = at(q, table);
    assert.ok(i >= 0 && i < 3500, `${q} → ${i}`);
  }
  assert.ok(at('in a table', table, ['Give sample species of trees']) >= 0, 'follow-up keeps the species table');
  const latest = formatReference(kb.retrieve('Tell me latest carbon footprint'));
  assert.match(latest, /Latest calculation, this session/);
  assert.match(latest, /Global Carbon Budget 2026/);
  for (const q of ['latest global co2 emissions', 'India per capita emissions?', 'Are global emissions still rising?']) {
    assert.ok(ids(q).includes('13-emission-statistics'), q);
  }
  assert.ok(ids('How much CO2 does a date palm absorb?').includes('12-tree-species'));
});

test('retrieves the science of carbon and greenhouse gases', () => {
  const has = (q, section) => kb.retrieve(q).some((c) => c.title.endsWith(`: ${section}`));
  assert.ok(has('What is the atomic number of carbon?', 'Carbon, the element'));
  assert.ok(has('How does carbon dating work?', 'Carbon-14 and carbon dating'));
  assert.ok(has('What is the molar mass of methane?', 'Carbon dioxide, methane and burning fuels'));
  assert.ok(has('How much more powerful is methane than CO2?', 'Greenhouse gases and global warming potential'));
  assert.ok(has('What is the carbon cycle?', 'The carbon cycle'));
  assert.match(formatReference(kb.retrieve('What is the atomic number of carbon?')), /atomic number 6/);
});

test('uses earlier turns for follow-ups', () => {
  assert.ok(ids('And what would 3 kWp give me?', ['How does Carbon Chain calculate the offset from solar panels?']).includes('04-solar-offset'));
});

test('stays within the size budget and formats sections', () => {
  const chunks = kb.retrieve('solar tree net zero electricity LPG petrol app certified');
  assert.ok(chunks.length <= 4);
  assert.ok(chunks.reduce((n, c) => n + c.text.length, 0) <= 5000);
  assert.match(formatReference(chunks), /^\[Emission factors: /);
});

test('knowledge is read-only', () => {
  assert.ok(Object.isFrozen(kb.chunks));
  assert.ok(Object.isFrozen(kb.chunks[0]));
});
