import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  cleanDrive, driveStatus, enquiryMessage, filterOrganisations, FILTERS, GROUPS, isIsoDate, latestCheck, loadDrives, mailtoLink, ORGANISATIONS, OWN, parseCount,
  parseTreeTarget, percentAlive, planMessage, saveDrives, SPECIES, STORAGE_KEY, telLink, validateCheck, validateDrive, validatePlanted, whatsappShareLink,
} from "../lib/drives.js";

const t = (k, v = {}) => k.replace(/\{(\w+)\}/g, (_, n) => v[n]);
const memory = (initial) => { const data = new Map(initial ? [[STORAGE_KEY, initial]] : []); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data }; };
const form = (o = {}) => ({ name: "", date: "", place: "", saplings: "", species: "", org: OWN, notes: "", ...o });
const drive = (o = {}) => ({ id: "d1", name: "Van", date: "2026-12-20", place: "Rajkot", saplings: 50, species: "Neem", org: OWN, notes: "", createdAt: 1, planted: false, plantedCount: null, plantedDate: "", checks: [], ...o });

test("the species list is exactly the seven required, in order", () => {
  assert.deepEqual(SPECIES, ["Neem", "Banyan", "Peepal", "False Ashoka (Mast Tree)", "Mango", "Indian Almond (Badam)", "Date Palm"]);
});

test("five organisations under three headings, in the required order", () => {
  assert.deepEqual(GROUPS.map((g) => g.title), ["In and around Rajkot", "Across Gujarat", "Across India"]);
  assert.deepEqual(ORGANISATIONS.map((o) => [o.group, o.name]), [
    ["rajkot", "Sadbhavna Vrudhashram"], ["gujarat", "Gujarat Forest Department — Social Forestry"], ["india", "Grow-Trees.com"], ["india", "SankalpTaru Foundation"], ["india", "Ek Ped Maa Ke Naam"],
  ]);
});

test("organisation data: every tag has a recorded basis, every profile has sources with a date, no prices", () => {
  for (const o of ORGANISATIONS) {
    for (const tag of o.tags) assert.ok(o.tagBasis[tag], `${o.id}: ${tag} has a recorded basis`);
    assert.deepEqual(Object.keys(o.tagBasis).sort(), [...o.tags].sort(), `${o.id}: no basis without a tag`);
    assert.ok(o.sources.length > 0);
    for (const s of o.sources) { assert.match(s.url, /^https:\/\//); assert.match(s.checked, /^2026-12-1[56]$/); assert.ok(s.name); }
    assert.ok(o.unverified.length > 0 || o.id === "none");
  }
  const text = readFileSync(new URL("../data/plant-with-organisations.json", import.meta.url), "utf8");
  assert.ok(!/₹|\bRs\.? ?\d|price|\bINR\b/i.test(text.replace(/Rs 400 crore|price/g, "")), "no prices are shown");
});

test("filters use the recorded tags", () => {
  assert.deepEqual(FILTERS.map(([id]) => id), ["all", "saplings", "plants-for-you", "drives", "tracking"]);
  assert.equal(filterOrganisations("all").length, 5);
  const ids = (f) => filterOrganisations(f).map((o) => o.id).sort();
  assert.deepEqual(ids("saplings"), ["gujarat-social-forestry"]);
  assert.deepEqual(ids("plants-for-you"), ["grow-trees", "sankalptaru"]);
  assert.deepEqual(ids("tracking"), ["grow-trees", "sankalptaru"]);
  assert.deepEqual(ids("drives"), ["ek-ped-maa-ke-naam", "gujarat-social-forestry", "sadbhavna"]);
  for (const [id] of FILTERS.slice(1)) for (const o of filterOrganisations(id)) assert.ok(o.tags.includes(id));
});

test("contact data: only what is recorded; no WhatsApp number is invented; Sadbhavna has no phone", () => {
  for (const o of ORGANISATIONS) { assert.ok(!("whatsapp" in o.contact), o.id); for (const p of o.contact.phones) assert.match(p.number, /^[+\d][\d\s-]*$/); }
  assert.deepEqual(ORGANISATIONS.find((o) => o.id === "sadbhavna").contact.phones, []);
  assert.equal(ORGANISATIONS.find((o) => o.id === "sankalptaru").contact.email, null);
  assert.equal(ORGANISATIONS.find((o) => o.id === "sankalptaru").tracking.url, "https://sankalptaru.org/frequently-asked-questions/");
  assert.equal(ORGANISATIONS.filter((o) => o.tracking).length, 2, "only organisations with a recorded tracking source show a tracking section");
});

test("dates and counts", () => {
  assert.ok(isIsoDate("2026-12-20")); assert.ok(!isIsoDate("2026-02-30")); assert.ok(!isIsoDate("20-12-2026")); assert.ok(!isIsoDate(""));
  assert.equal(parseCount(""), null); assert.equal(parseCount("12"), 12); assert.equal(parseCount("0"), 0);
  for (const bad of ["-1", "1.5", "abc", "1e3", "1000001"]) assert.ok(Number.isNaN(parseCount(bad)), bad);
});

test("drive form: needs one of name, date, place or saplings; keeps entries when it fails", () => {
  assert.equal(validateDrive(form()).errors.form, "Enter at least a name, a date, a place or a number of saplings.");
  assert.equal(validateDrive(form({ species: "Neem", notes: "only notes" })).errors.form !== undefined, true, "species and notes alone do not count");
  for (const one of [{ name: "A" }, { date: "2026-12-20" }, { place: "P" }, { saplings: "0" }]) assert.ok(validateDrive(form(one)).drive, JSON.stringify(one));
  const bad = validateDrive(form({ name: "A", date: "2026-13-40", saplings: "x", species: "Oak", org: "nobody" }));
  assert.deepEqual(Object.keys(bad.errors).sort(), ["date", "org", "saplings", "species"]);
  const ok = validateDrive(form({ name: " Van ", saplings: "25", species: "Date Palm", org: "sankalptaru", notes: "n" }));
  assert.deepEqual(ok.drive, { name: "Van", date: "", place: "", saplings: 25, species: "Date Palm", org: "sankalptaru", notes: "n" });
});

test("planted count: warns above the plan, rejects bad input", () => {
  assert.equal(validatePlanted({ count: "60", date: "2026-12-21" }, 50).warning, "more_than_planned");
  assert.equal(validatePlanted({ count: "50", date: "2026-12-21" }, 50).warning, null);
  assert.equal(validatePlanted({ count: "60", date: "2026-12-21" }, null).warning, null, "no plan, nothing to exceed");
  assert.ok(validatePlanted({ count: "", date: "2026-12-21" }, 5).errors.count);
  assert.ok(validatePlanted({ count: "-3", date: "2026-12-21" }, 5).errors.count);
  assert.ok(validatePlanted({ count: "3", date: "" }, 5).errors.date);
  assert.deepEqual(validatePlanted({ count: "0", date: "2026-12-21" }, 5).value, { count: 0, date: "2026-12-21" });
});

test("survival checks: cannot exceed the planted count or precede planting", () => {
  const d = drive({ planted: true, plantedCount: 40, plantedDate: "2026-12-21" });
  assert.deepEqual(validateCheck({ alive: "30", date: "2027-03-01" }, d).value, { alive: 30, date: "2027-03-01" });
  assert.equal(validateCheck({ alive: "41", date: "2027-03-01" }, d).errors.alive, "Alive cannot be more than the number planted.");
  assert.ok(validateCheck({ alive: "x", date: "2027-03-01" }, d).errors.alive);
  assert.ok(validateCheck({ alive: "", date: "2027-03-01" }, d).errors.alive);
  assert.equal(validateCheck({ alive: "5", date: "2026-12-01" }, d).errors.date, "The check cannot be before the planting date.");
  assert.ok(validateCheck({ alive: "5", date: "nope" }, d).errors.date);
});

test("percentage alive uses the number actually planted", () => {
  assert.equal(percentAlive(30, 40), 75);
  assert.equal(percentAlive(1, 3), 33.3);
  assert.equal(percentAlive(0, 40), 0);
  assert.equal(percentAlive(5, 0), null, "no percentage when nothing was planted");
  assert.equal(percentAlive(5, null), null);
  assert.equal(percentAlive(null, 10), null);
});

test("status and latest check", () => {
  assert.equal(driveStatus(drive()), "planned");
  const planted = drive({ planted: true, plantedCount: 10, plantedDate: "2026-12-21" });
  assert.equal(driveStatus(planted), "planted");
  const checked = { ...planted, checks: [{ id: "b", alive: 8, date: "2027-06-01" }, { id: "a", alive: 9, date: "2027-02-01" }] };
  assert.equal(driveStatus(checked), "alive");
  assert.deepEqual(latestCheck(checked), { id: "b", alive: 8, date: "2027-06-01" }, "latest by date, not by entry order");
  assert.equal(driveStatus({ ...checked, planted: false }), "planned", "back to planned");
  assert.equal(checked.checks.length, 2);
});

test("storage: saves, reloads, and survives missing, blocked, malformed or partly bad data", () => {
  const s = memory();
  assert.deepEqual(loadDrives(s), { drives: [], status: "ok" });
  assert.equal(saveDrives([drive()], s), true);
  assert.deepEqual(loadDrives(s).drives, [drive()]);
  assert.equal(loadDrives(null).status, "unavailable");
  assert.equal(loadDrives({ getItem() { throw new Error("blocked"); } }).status, "unavailable");
  assert.equal(saveDrives([drive()], { setItem() { throw new Error("full"); } }), false);
  assert.equal(loadDrives(memory("{not json")).status, "damaged");
  assert.equal(loadDrives(memory('{"a":1}')).status, "damaged");
  const mixed = loadDrives(memory(JSON.stringify([drive(), { id: 5 }, null, { id: "x", species: "Oak", org: "nobody", saplings: -4, date: "bad", checks: [{ id: "c", alive: "many", date: "2026-01-01" }] }])));
  assert.equal(mixed.status, "damaged");
  assert.equal(mixed.drives.length, 2);
  assert.deepEqual(mixed.drives[1], { ...cleanDrive({ id: "x" }), id: "x" });
  assert.equal(mixed.drives[1].species, ""); assert.equal(mixed.drives[1].org, OWN); assert.equal(mixed.drives[1].saplings, null); assert.deepEqual(mixed.drives[1].checks, []);
});

test("messages mention only what was entered and nothing personal", () => {
  const full = planMessage(t, drive({ notes: "Bring water" }), { dateText: "20 December 2026" });
  assert.match(full, /Drive: Van/); assert.match(full, /Date: 20 December 2026/); assert.match(full, /Saplings: 50/); assert.match(full, /Species: Neem/); assert.match(full, /Notes: Bring water/);
  const sparse = planMessage(t, drive({ name: "", date: "", place: "", saplings: null, species: "" }), {});
  assert.ok(!/Drive:|Date:|Place:|Saplings:|Species:|Notes:/.test(sparse));
  assert.match(planMessage(t, drive(), { orgName: "SankalpTaru Foundation" }), /^Hello SankalpTaru Foundation,/);
  assert.match(enquiryMessage(t, "Grow-Trees.com"), /Carbon Chain/);
  assert.ok(!/kg|emission|CO₂/i.test(full + enquiryMessage(t, "x")), "no carbon figures");
});

test("hand-off links open the user's own apps", () => {
  assert.equal(telLink("+91 22 3544 3374"), "tel:+912235443374");
  assert.equal(telLink("079-232-54143"), "tel:07923254143");
  assert.match(mailtoLink("a@b.org", "Hi there", "Line 1\nLine 2"), /^mailto:a@b\.org\?subject=Hi%20there&body=Line%201%0ALine%202$/);
  assert.match(mailtoLink(null, "s", "b"), /^mailto:\?subject=s&body=b$/);
  assert.equal(whatsappShareLink("a b"), "https://wa.me/?text=a%20b");
});

test("strategy hand-over: the tree number must be a whole number", () => {
  assert.equal(parseTreeTarget("12"), 12);
  for (const bad of [null, "", "0", "-2", "1.5", "<script>", "12abc", "1234567890"]) assert.equal(parseTreeTarget(bad), null, String(bad));
});

test("privacy and separation: the feature never calls a server and never touches calculations", () => {
  const files = [...readdirSync(new URL("../components/plant/", import.meta.url)).map((f) => `../components/plant/${f}`), "../lib/drives.js", "../app/plant-trees/page.js", "../app/plant-trees/drive/page.js", "../app/plant-trees/organisation/page.js"];
  for (const f of files) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|supabase|\/api\//i.test(src), `${f} makes no network or Supabase calls`);
    assert.ok(!/calculate|sequestration|emission|carbon-chain-results|carbon-chain-profile/i.test(src.replace(/Carbon Chain|carbon results|Tree count/g, "").replace(/not included in your carbon results/g, "")), `${f} does not touch carbon figures`);
  }
  for (const f of ["../lib/server/calculate.js", "../lib/server/recommend.js", "../components/calculator/Calculator.js", "../lib/entries.js"]) {
    assert.ok(!/drives|plant-trees/.test(readFileSync(new URL(f, import.meta.url), "utf8")), `${f} knows nothing about drives`);
  }
});
