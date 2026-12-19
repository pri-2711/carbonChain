// Village and city totals. Pure functions: no I/O.
// Every household is calculated on its own with the household calculation engine; only the results are added up.
// All carbon figures are kg CO2e for the same two-month period.
import { DEFAULT_PANEL_WP } from "../entries.js";
import { summarise } from "./aggregate.js";
import { calculate, SOURCES } from "./calculate.js";
import { applyModel } from "./khoj-model.js";
import { toCalculatorInputs } from "./workbook.js";
import { combinedOption, solarOption, treeOption } from "./recommend.js";

const SOURCE_FIELDS = Object.fromEntries(SOURCES.map((s) => [s, s === "lpg" ? "lpgCylinders" : s]));

/** Reduction options for the community's remaining debit. null when nothing remains. */
export function strategies(net, factors) {
  if (!(net > 0)) return null;
  const perKwp = factors.solar_yield * factors.kwh * factors.period_months;
  return {
    status: "Estimate pending methodology approval",
    panelWp: DEFAULT_PANEL_WP,
    treesOnly: treeOption(net, factors.tree),
    solarOnly: solarOption(net, perKwp, DEFAULT_PANEL_WP),
    combined: combinedOption(net, perKwp, factors.tree, DEFAULT_PANEL_WP),
  };
}

/**
 * @param ready  checked rows from checkTable: [{ id, locality, inputs, blanks }]
 * @param excludedRows number of rows left out by validation
 */
export function assess(ready, factors, excludedRows = 0) {
  const results = ready.map((row) => calculate(toCalculatorInputs(row.inputs), factors));
  const totals = summarise(results);
  const households = ready.length;

  const byLocality = new Map();
  ready.forEach((row, i) => {
    const name = row.locality || "";
    if (!byLocality.has(name)) byLocality.set(name, []);
    byLocality.get(name).push(results[i]);
  });
  const localities = [...byLocality].map(([name, list]) => {
    const t = summarise(list);
    return { name, households: list.length, gross: t.gross, sequestration: t.sequestration, net: t.net };
  }).sort((a, b) => a.name.localeCompare(b.name));

  const blankBySource = Object.fromEntries(SOURCES.map((s) => [s, ready.filter((r) => r.blanks.includes(SOURCE_FIELDS[s])).length]));
  const inDebit = results.filter((r) => r.status === "debit").length;

  return {
    households,
    excludedRows,
    totals,
    averages: {
      gross: households ? totals.gross / households : 0,
      // The community net debit (surplus in one home offsets debit in another) shared across the households.
      net: households ? totals.net / households : 0,
    },
    distribution: { inDebit, netZeroOrBetter: households - inDebit },
    incomplete: {
      householdsWithBlanks: ready.filter((r) => r.blanks.length).length,
      blankEntriesCountedAsZero: ready.reduce((n, r) => n + r.blanks.length, 0),
      bySource: blankBySource,
    },
    localities,
    rows: ready.map((row, i) => ({
      id: row.id, locality: row.locality, status: results[i].status,
      gross: results[i].gross, solar: results[i].sequestration.solar, trees: results[i].sequestration.trees,
      sequestration: results[i].sequestration.total, net: results[i].net,
    })),
    strategies: strategies(totals.net, factors),
    // The Khoj K-Means model (k = 5) applied to these households.
    model: applyModel(results),
    method: results[0]?.method ?? null,
  };
}
