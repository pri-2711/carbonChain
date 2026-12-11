// The carbon calculation. Used only by the API route, never by the browser.
import { capacityKwp, FIELDS, fillBlanks, has } from "../entries.js";
import { combinedOption, solarOption, treeOption } from "./recommend.js";

export const SOURCES = ["kwh", "png", "lpg", "wood", "petrol", "diesel", "cng"];
export const REQUIRED_KEYS = [...SOURCES, "solar_yield", "period_months", "tree"];

// Absorbs floating-point noise around zero.
const EPSILON = 1e-9;

export function calculate(input, factors) {
  // Only text and numbers are readable entries; anything else is reported as invalid.
  const asText = (v) => (v === null || v === undefined ? "" : typeof v === "string" || typeof v === "number" ? String(v) : "[unreadable]");
  const raw = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, asText(input?.[k])]));
  const blankFields = Object.keys(FIELDS).filter((k) => raw[k] === "");
  const values = fillBlanks(raw);
  const invalidFields = Object.keys(FIELDS).filter((k) => !has(values, k));
  const amount = (key) => (has(values, key) ? Number(values[key]) : 0);

  const sources = SOURCES.map((key) => ({
    key,
    label: FIELDS[key].short === "Consumption" ? "Electricity" : FIELDS[key].short,
    unit: FIELDS[key].unit,
    quantity: amount(key),
    factor: factors[key],
    emissions: amount(key) * factors[key],
    excluded: invalidFields.includes(key),
  }));
  const gross = sources.reduce((sum, s) => sum + s.emissions, 0);

  const kwp = capacityKwp(values);
  const perKwp = factors.solar_yield * factors.kwh * factors.period_months;
  const solar = kwp * perKwp;
  const trees = amount("trees") * factors.tree;
  const total = solar + trees;
  const net = gross - total;
  // Which kind of result this is depends on what was typed, not on the filled-in zeros.
  // Without any typed consumption there is no net balance to report.
  const typed = (keys) => keys.some((key) => has(raw, key));
  let status;
  if (!typed(SOURCES)) {
    status = typed(["panels", "wp", "kwp", "trees"]) ? "no-consumption" : "none";
  } else if (gross === 0 && total === 0) {
    status = "zero-reported";
  } else {
    status = net > EPSILON ? "debit" : net < -EPSILON ? "net-negative" : "net-zero";
  }
  const hasBalance = status !== "none" && status !== "no-consumption";
  const netZeroOrBetter = status === "net-zero" || status === "net-negative";
  const panelWp = amount("wp") > 0 ? amount("wp") : null;

  return {
    period: "2 months",
    unit: "kg CO2e per 2 months",
    gross,
    sequestration: { solar, trees, total },
    solarCapacityKwp: kwp,
    net: hasBalance ? net : null,
    status,
    netZeroOrBetter,
    progress: !hasBalance ? null : gross > 0 ? Math.min(total / gross, 1) : total > 0 ? 1 : null,
    method: { solarPerKwp: perKwp, solarYield: factors.solar_yield, gridFactor: factors.kwh,
      periodMonths: factors.period_months, treeFactor: factors.tree },
    sources,
    recommendations: status !== "debit" ? null : {
      status: "Estimate pending methodology approval",
      solarOnly: solarOption(net, perKwp, panelWp),
      treesOnly: treeOption(net, factors.tree),
      combined: combinedOption(net, perKwp, factors.tree, panelWp),
    },
    invalidFields: invalidFields.map((key) => ({ key, label: FIELDS[key].label, entered: values[key] })),
    blankFieldsCountedAsZero: blankFields,
    notes: [
      "Material usage is not included because no material quantities or emission factors were supplied.",
      "Fields left blank are counted as 0.",
    ],
  };
}
