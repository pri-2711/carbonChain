// The carbon calculation. Used only by the API route, never by the browser.
import { capacityKwp, DEFAULT_PANEL_KWP, kwpToWp, estimatedQuantity, FIELDS, fillBlanks, FUELS, has, incompleteEstimates, LPG_CYLINDER_KG } from "../entries.js";
import { estimateKwh } from "../tariff.js";
import { isTariff } from "../location.js";
import { combinedOption, solarOption, treeOption } from "./recommend.js";

export const SOURCES = ["kwh", "png", "lpg", "wood", "petrol", "diesel", "cng"];
export const REQUIRED_KEYS = [...SOURCES, "solar_yield", "period_months", "tree"];

// LPG is entered as cylinders; every other source is entered in its own unit.
const inputKey = (source) => (source === "lpg" ? "lpgCylinders" : source);

// Absorbs floating-point noise around zero.
const EPSILON = 1e-9;

// options.tariff ("rgp-urban" or "rgp-rural") lets electricity be estimated from money spent when no kWh was typed.
export function calculate(input, factors, options = {}) {
  // Only text and numbers are readable entries; anything else is reported as invalid.
  const asText = (v) => (v === null || v === undefined ? "" : typeof v === "string" || typeof v === "number" ? String(v) : "[unreadable]");
  const raw = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, asText(input?.[k])]));
  const values = fillBlanks(raw);
  // An actual quantity always wins over an estimate from money spent.
  const kwhEstimate = !has(raw, "kwh") && isTariff(options.tariff) && has(raw, "kwhSpend") ? estimateKwh(raw.kwhSpend, options.tariff) : null;
  const blank = Object.keys(FIELDS).filter((k) => raw[k] === "");
  const blankFields = blank.filter((k) => values[k] === "0"); // blanks that really count as 0
  const defaultedFields = blank.filter((k) => FIELDS[k].default).map((k) => ({ key: k, value: values[k] }));
  const invalidFields = Object.keys(FIELDS).filter((k) => values[k] !== "" && !has(values, k));
  const estimate = (key) => (key === "kwh" ? kwhEstimate?.kwh ?? null : FUELS[key] && !has(raw, key) ? estimatedQuantity(raw, key) : null);
  const amount = (key) => estimate(key) ?? (has(values, key) ? Number(values[key]) : 0);

  const sources = SOURCES.map((key) => {
    const field = inputKey(key);
    const lpg = key === "lpg";
    const quantity = lpg ? amount(field) * LPG_CYLINDER_KG : amount(field);
    return {
      key,
      label: FIELDS[field].short === "Consumption" ? "Electricity" : FIELDS[field].short,
      unit: lpg ? "kg" : FIELDS[field].unit,
      quantity,
      ...(lpg && { cylinders: amount(field) }),
      ...(key === "kwh" && kwhEstimate && { estimated: true, estimate: { spend: Number(raw.kwhSpend), approximate: true, tariff: options.tariff } }),
      ...(FUELS[key] && {
        estimated: estimate(key) !== null,
        ...(estimate(key) !== null && { estimate: { spend: Number(raw[FUELS[key].spend]), price: Number(raw[FUELS[key].price]) } }),
      }),
      factor: factors[key],
      emissions: quantity * factors[key],
      excluded: invalidFields.includes(field) && estimate(key) === null,
    };
  });
  const gross = sources.reduce((sum, s) => sum + s.emissions, 0);

  const kwp = capacityKwp(values);
  const perKwp = factors.solar_yield * factors.kwh * factors.period_months;
  const solar = kwp * perKwp;
  const trees = amount("trees") * factors.tree;
  const total = solar + trees;
  const net = gross - total;
  // Which kind of result this is depends on what was typed, not on the filled-in zeros.
  // Without any typed consumption there is no net balance to report.
  const typed = (keys) => keys.some((key) => has(raw, key) || estimate(key) !== null);
  let status;
  if (!typed(SOURCES.map(inputKey))) {
    status = typed(["panels", "wp", "trees"]) ? "no-consumption" : "none";
  } else if (gross === 0 && total === 0) {
    status = "zero-reported";
  } else {
    status = net > EPSILON ? "debit" : net < -EPSILON ? "net-negative" : "net-zero";
  }
  const hasBalance = status !== "none" && status !== "no-consumption";
  const netZeroOrBetter = status === "net-zero" || status === "net-negative";
  const panelWp = amount("wp") > 0 ? kwpToWp(amount("wp")) : null; // the field is in kWp; the recommendation works in Wp

  return {
    period: "2 months",
    unit: "kg CO2e per 2 months",
    gross,
    sequestration: { solar, trees, total },
    solarCapacityKwp: kwp,
    // A surplus is reported as 0, never as a negative amount.
    net: hasBalance ? Math.max(net, 0) : null,
    status,
    netZeroOrBetter,
    progress: !hasBalance ? null : gross > 0 ? Math.min(total / gross, 1) : total > 0 ? 1 : null,
    method: { solarPerKwp: perKwp, solarYield: factors.solar_yield, gridFactor: factors.kwh,
      periodMonths: factors.period_months, treeFactor: factors.tree, lpgCylinderKg: LPG_CYLINDER_KG, defaultPanelWp: kwpToWp(DEFAULT_PANEL_KWP) },
    sources,
    recommendations: status !== "debit" ? null : {
      status: "Estimate pending methodology approval",
      treesOnly: treeOption(net, factors.tree),
      solarOnly: solarOption(net, perKwp, panelWp),
      combined: combinedOption(net, perKwp, factors.tree, panelWp),
    },
    invalidFields: invalidFields.map((key) => ({ key, label: FIELDS[key].label, entered: values[key] })),
    blankFieldsCountedAsZero: blankFields,
    defaultedFields,
    incompleteEstimates: [...(has(raw, "kwhSpend") && !has(raw, "kwh") && !kwhEstimate ? ["kwh"] : []), ...incompleteEstimates(raw)],
    notes: [
      "Material usage is not included because no material quantities or emission factors were supplied.",
      "Fields left blank are counted as 0.",
    ],
  };
}
