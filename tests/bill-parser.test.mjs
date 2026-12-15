import test from "node:test";
import assert from "node:assert/strict";
import { parseBill } from "../lib/server/bill-parser.js";

// These are SYNTHETIC bill texts written for the test. They are not real bills.
const BILL = `SAMPLE ELECTRICITY COMPANY (TEST FIXTURE)
Tariff: RGPR
Billing Period: 01-09-2026 to 31-10-2026
Meter Previous Reading 12000 Present Reading 12412
Units Consumed: 412
Average consumption 390 units
Energy charge Rs. 4.50 per unit
Fixed Charges 90.00
Net Amount Payable Rs. 2,845.50
Amount payable after due date 2,900.00`;

test("reads units, period, amount and tariff", () => {
  const { fields, warnings } = parseBill(BILL);
  assert.equal(fields.unitsKwh.value, 412);
  assert.deepEqual([fields.period.start, fields.period.end, fields.period.days], ["2026-09-01", "2026-10-31", 61]);
  assert.equal(fields.amountPayable.value, 2845.5);
  assert.equal(fields.tariff.value, "RGPR");
  assert.deepEqual(warnings, []);
});

test("never works out units from money or meter readings", () => {
  for (const text of ["Amount Payable Rs. 2845", "Total Amount Due 2,845\nEnergy charge 4.50 per kWh", "Previous Reading 100\nPresent Reading 500"]) {
    const r = parseBill(text);
    assert.equal(r.fields.unitsKwh, null, text);
    assert.ok(r.warnings.includes("units_not_found"));
  }
});

test("conflicting figures are offered, not chosen", () => {
  const r = parseBill("Units Consumed 210\nBilled Units 260");
  assert.equal(r.fields.unitsKwh, null);
  assert.deepEqual(r.unitCandidates.map((c) => c.value), [210, 260]);
  assert.ok(r.warnings.includes("units_ambiguous"));
});

test("one-month bills are flagged; table layouts and thousands separators work", () => {
  const r = parseBill("Bill Period 01/10/2026 - 31/10/2026\nTotal Units\n1,204");
  assert.equal(r.fields.unitsKwh.value, 1204);
  assert.ok(r.warnings.includes("one_month_bill"));
});

test("an unlabelled kWh figure is flagged, and impossible dates are ignored", () => {
  const r = parseBill("Your usage was 180 kWh this cycle\nPeriod 31-02-2026 to 45-13-2026");
  assert.equal(r.fields.unitsKwh.value, 180);
  assert.ok(r.warnings.includes("units_unlabelled") && r.warnings.includes("period_not_found"));
  assert.equal(parseBill("").fields.unitsKwh, null);
});
