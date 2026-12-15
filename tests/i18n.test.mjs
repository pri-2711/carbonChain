import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIELDS, rejectReason, STEPS } from "../lib/entries.js";
import { LANGUAGES, translate } from "../lib/i18n/translate.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const messages = JSON.parse(readFileSync(join(root, "lib/i18n/messages.json"), "utf8"));
const species = JSON.parse(readFileSync(join(root, "data/tree-species.json"), "utf8")).species;
const placeholders = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
// Unit symbols that are written the same way in every language.
const SYMBOLS = new Set(["kWh", "Wp", "kWp", "SCM", "₹"]);
const known = (text) => assert.ok(messages[text], `no translation for: ${text}`);

function files(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : e.name.endsWith(".js") ? [`${dir}/${e.name}`] : []));
}

test("three languages", () => {
  assert.deepEqual(LANGUAGES.map((l) => l.code), ["en", "gu", "hi"]);
});

test("every message has Gujarati and Hindi text in the right script, with the same placeholders", () => {
  for (const [english, { gu, hi }] of Object.entries(messages)) {
    assert.match(gu, /[\u0A80-\u0AFF]/, `Gujarati: ${english}`);
    assert.match(hi, /[\u0900-\u097F]/, `Hindi: ${english}`);
    assert.doesNotMatch(gu, /[\u0900-\u0963\u0966-\u097F]/, `Hindi letters in Gujarati: ${english}`);
    assert.doesNotMatch(hi, /[\u0A80-\u0AFF]/, `Gujarati letters in Hindi: ${english}`);
    assert.equal(placeholders(gu), placeholders(english), `placeholders gu: ${english}`);
    assert.equal(placeholders(hi), placeholders(english), `placeholders hi: ${english}`);
  }
});

test("every literal passed to t() or <T> is translated", () => {
  let count = 0;
  for (const file of [...files("app"), ...files("components")]) {
    const source = readFileSync(join(root, file), "utf8");
    for (const [, text] of source.matchAll(/(?:\bt\(|<T k=)"((?:[^"\\]|\\.)*)"/g)) {
      if (!SYMBOLS.has(text)) known(text);
      count++;
    }
  }
  assert.ok(count > 100, `only ${count} strings found`);
});

test("field, step, species and server strings are translated", () => {
  for (const f of Object.values(FIELDS)) {
    [f.label, f.short, f.tip].filter(Boolean).forEach(known);
    if (!SYMBOLS.has(f.unit)) known(f.unit);
  }
  for (const s of STEPS) { known(s.title); known(s.intro); }
  for (const s of species) known(s.commonName);
  for (const [key, text] of [["kwh", "-1"], ["trees", "1.5"], ["kwh", "a"]]) known(rejectReason(key, text));
  const route = readFileSync(join(root, "app/api/calculate/route.js"), "utf8");
  for (const [, text] of route.matchAll(/fail\((?:400|503), "([^"\\]+)"\)/g)) known(text);
});

test("page titles, bill warnings and bill errors are translated", () => {
  const provider = readFileSync(join(root, "components/i18n/LanguageProvider.js"), "utf8");
  for (const [, text] of provider.matchAll(/(?:"\/[a-z]*": |PAGE_DESCRIPTION = )"([^"]+)"/g)) if (text !== "Carbon Chain") known(text);
  const upload = readFileSync(join(root, "components/calculator/BillUpload.js"), "utf8");
  for (const [, text] of upload.matchAll(/^  \w+: "([^"]+)",$/gm)) known(text);
  for (const file of ["lib/server/bill-reader.js", "app/api/bill/route.js"]) {
    for (const [, text] of readFileSync(join(root, file), "utf8").matchAll(/"([A-Z][^"]{15,}\.)"/g)) known(text);
  }
});

test("workbook check messages and the community route's messages are translated", () => {
  const messagesFile = readFileSync(join(root, "components/assess/messages.js"), "utf8");
  for (const [, text] of messagesFile.matchAll(/^  \w+: "([^"]+)",$/gm)) known(text);
  const steps = readFileSync(join(root, "components/assess/CommunityAssess.js"), "utf8").match(/const STEPS = \[(.*?)\];/)[1];
  for (const [, text] of steps.matchAll(/"([^"]+)"/g)) known(text);
  const route = readFileSync(join(root, "app/api/community/route.js"), "utf8");
  for (const [, text] of route.matchAll(/(?:fail\(\d+, "\w+", |error: |  \w+: )"([A-Z][^"]{12,})"/g)) if (!/^(Send the|mode)/.test(text)) known(text);
  for (const [, text] of route.matchAll(/(?:return \{ error: |fail\(\d+, "\w+", )"([^"]+)"/g)) if (!/^(Send|mode)/.test(text)) known(text);
});

test("translate fills placeholders and falls back to English", () => {
  assert.equal(translate("en", "Step {n} of 5", { n: 2 }), "Step 2 of 5");
  assert.equal(translate("gu", "Step {n} of 5", { n: 2 }), "5 માંથી પગલું 2");
  assert.equal(translate("hi", "not in the file"), "not in the file");
});
