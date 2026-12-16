import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalDistrict, canonicalState, districtsOf, hasDistricts, isLocation, noteOf, ruleSettlement, STATES } from "../lib/geography.js";

const data = JSON.parse(readFileSync(new URL("../data/india-geography.json", import.meta.url), "utf8"));

const HARYANA = ["Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad", "Gurugram", "Hisar", "Jhajjar", "Jind", "Kaithal", "Karnal", "Kurukshetra",
  "Mahendragarh", "Nuh", "Palwal", "Panchkula", "Panipat", "Rewari", "Rohtak", "Sirsa", "Sonipat", "Yamunanagar"];

test("every one of the 28 states and 8 union territories has a district list from the same source", () => {
  assert.equal(data.states.length, 36);
  assert.equal(data.states.filter((s) => s.kind === "state").length, 28);
  assert.equal(data.states.filter((s) => s.kind === "ut").length, 8);
  for (const s of data.states) {
    assert.ok(Array.isArray(s.districts) && s.districts.length > 0, `${s.name} has districts`);
    assert.equal(new Set(s.districts).size, s.districts.length, `${s.name}: no repeated district`);
    assert.ok(Number.isInteger(s.lgdCode), `${s.name} has its LGD state code`);
    assert.ok(hasDistricts(s.name));
  }
  assert.equal(data.source.name, "Local Government Directory");
});

test("Haryana: the 22 districts named in the brief are all offered (LGD adds Hansi, which the 2020 state page lacks)", () => {
  const offered = districtsOf("Haryana");
  for (const d of HARYANA) assert.ok(offered.includes(d), d);
  assert.deepEqual(offered.filter((d) => !HARYANA.includes(d)), ["Hansi"]);
  assert.match(noteOf("Haryana"), /22 .*Hansi/);
  assert.equal(canonicalDistrict("haryana", " gurugram "), "Gurugram");
});

test("district counts for sample states and union territories", () => {
  const expected = { Gujarat: 34, "Uttar Pradesh": 75, Maharashtra: 36, Kerala: 14, "Tamil Nadu": 38, Goa: 3, Sikkim: 6, Delhi: 13, Ladakh: 8, Chandigarh: 1, Lakshadweep: 1, "Jammu and Kashmir": 20, Puducherry: 4 };
  for (const [state, n] of Object.entries(expected)) assert.equal(districtsOf(state).length, n, state);
  assert.equal(canonicalDistrict("Ladakh", "Leh Ladakh"), "Leh");
  assert.ok(districtsOf("Ladakh").includes("Kargil"));
  assert.match(noteOf("Puducherry"), /Mahé and Yanam/);
});

test("a district belongs to its own state only (district and state stay connected)", () => {
  assert.equal(canonicalDistrict("Gujarat", "Surat"), "Surat");
  assert.equal(canonicalDistrict("Haryana", "Surat"), null);
  assert.equal(canonicalDistrict("Karnataka", "Mysore"), "Mysuru", "an alternate spelling resolves to the official name");
  assert.equal(canonicalDistrict("Tamil Nadu", "Nilgiris"), canonicalDistrict("Tamil Nadu", "The Nilgiris"));
  assert.equal(isLocation({ state: "Haryana", district: "Gurugram" }), true);
  assert.equal(isLocation({ state: "Gujarat", district: "Gurugram" }), false);
  assert.equal(isLocation({ state: "Atlantis", district: "Surat" }), false);
  // names shared by districts of different states
  const owners = (name) => data.states.filter((s) => s.districts.includes(name)).map((s) => s.name);
  assert.ok(owners("Bilaspur").length >= 2);
  for (const state of owners("Bilaspur")) assert.equal(canonicalDistrict(state, "bilaspur"), "Bilaspur");
});

test("Gujarat's list was kept exactly as before", () => {
  assert.deepEqual(districtsOf("Gujarat"), ["Ahmedabad", "Amreli", "Anand", "Aravalli", "Banaskantha", "Bharuch", "Bhavnagar", "Botad", "Chhota Udepur", "Dahod", "Dang",
    "Devbhumi Dwarka", "Gandhinagar", "Gir Somnath", "Jamnagar", "Junagadh", "Kheda", "Kutch", "Mahisagar", "Mehsana", "Morbi", "Narmada", "Navsari", "Panchmahal", "Patan",
    "Porbandar", "Rajkot", "Sabarkantha", "Surat", "Surendranagar", "Tapi", "Vadodara", "Valsad", "Vav-Tharad"]);
  assert.equal(canonicalDistrict("Gujarat", "Kachchh"), "Kutch");
});

test("state names are matched loosely and the settlement rule works in every state", () => {
  assert.equal(canonicalState(" haryana "), "Haryana");
  assert.equal(canonicalState("Jammu & Kashmir"), null, "only the listed names (no guessing)");
  assert.deepEqual(ruleSettlement({ state: "Haryana", district: "Gurugram", city: "gurugram" }), { type: "urban", basis: "district" });
  assert.deepEqual(ruleSettlement({ state: "Haryana", district: "Gurugram", city: "Manesar" }), { type: "rural", basis: "assumed" });
  assert.equal(STATES.length, 36);
});
