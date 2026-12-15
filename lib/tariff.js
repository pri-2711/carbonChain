// Estimates electricity units from money spent, using Gujarat slab tariffs. Pure functions; safe to import in the browser.
// The estimate is APPROXIMATE: only the energy-charge slabs are known. Fixed charges, electricity duty and fuel
// adjustments are not included unless data/gujarat-electricity-tariff.json holds a verified value for them.
import data from "../data/gujarat-electricity-tariff.json" with { type: "json" };

export const TARIFF_CATEGORIES = Object.keys(data.categories);
const MONTHS = data.billingMonthsInAssessment;
const known = (n) => typeof n === "number" && Number.isFinite(n);

// Energy charge in ₹ for one month's units, from the slabs. Returns null for an unknown category.
export function monthlyEnergyCharge(units, category) {
  const slabs = data.categories[category]?.slabs;
  if (!slabs || !(units >= 0)) return null;
  let charge = 0;
  let from = 0;
  for (const { upTo, rate } of slabs) {
    const top = upTo === null ? Infinity : upTo;
    if (units > from) charge += (Math.min(units, top) - from) * rate;
    from = top;
    if (units <= top) break;
  }
  return charge;
}

// What one month costs in total, counting only the components that are known.
function monthlyBill(units, category) {
  const { fixedChargePerMonth: fixed, electricityDutyRate: duty, fuelAdjustmentPerUnit: fuel } = data.components;
  let bill = monthlyEnergyCharge(units, category) + (known(fuel) ? fuel * units : 0);
  if (known(duty)) bill *= 1 + duty;
  return bill + (known(fixed) ? fixed : 0);
}

/**
 * Units used in the two-month period, estimated from the amount paid for both months.
 * Consumption is assumed to be the same in each month, because the slabs apply per month.
 * @returns { kwh, approximate: true, notAccounted: [...] } or null when it cannot be estimated.
 */
export function estimateKwh(amount, category) {
  const spend = Number(amount);
  if (!data.categories[category] || !(spend > 0) || !Number.isFinite(spend)) return null;
  const perMonth = spend / MONTHS;
  const floor = monthlyBill(0, category);
  if (perMonth <= floor) return null; // the fixed part alone would take the whole amount
  // The bill rises with units, so find the units for this amount by bisection.
  let low = 0;
  let high = 1;
  while (monthlyBill(high, category) < perMonth) high *= 2;
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    if (monthlyBill(mid, category) < perMonth) low = mid;
    else high = mid;
  }
  const { fixedChargePerMonth, electricityDutyRate, fuelAdjustmentPerUnit } = data.components;
  return {
    kwh: ((low + high) / 2) * MONTHS,
    approximate: true,
    notAccounted: [
      ...(known(fixedChargePerMonth) ? [] : ["fixed charge"]),
      ...(known(electricityDutyRate) ? [] : ["electricity duty"]),
      ...(known(fuelAdjustmentPerUnit) ? [] : ["fuel adjustment"]),
    ],
  };
}

export const TARIFF_INFO = { financialYear: data.financialYear, verifiedByBuilder: data.source.verifiedByBuilder };
export const SUPPLY = data.supplyAreas;
