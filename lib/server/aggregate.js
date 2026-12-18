// Adds households up into locality, village and city figures. Pure functions.
// All carbon figures are kg CO2e for one two-month period.
import { calculate, SOURCES } from "./calculate.js";
import { roundUp } from "./recommend.js";
import { toCalculatorInputs } from "./workbook.js";

// A household counts toward the totals only if it entered some consumption.
const counted = (result) => !["none", "no-consumption"].includes(result.status);

const empty = () => ({
  registered: 0, submitted: 0, participating: 0, gross: 0, solar: 0, trees: 0, sequestration: 0,
  categories: Object.fromEntries(SOURCES.map((k) => [k, 0])),
  solarHouseholds: 0, solarKwp: 0, treeHouseholds: 0, treeCount: 0,
});

function add(total, result) {
  total.registered += 1;
  if (!result) return;
  total.submitted += 1;
  if (result.solarCapacityKwp > 0) {
    total.solarHouseholds += 1;
    total.solarKwp += result.solarCapacityKwp;
  }
  if (result.sequestration.trees > 0) {
    total.treeHouseholds += 1;
    total.treeCount += Math.round(result.sequestration.trees / result.method.treeFactor);
  }
  if (!counted(result)) return;
  total.participating += 1;
  total.gross += result.gross;
  total.solar += result.sequestration.solar;
  total.trees += result.sequestration.trees;
  total.sequestration += result.sequestration.total;
  for (const source of result.sources) total.categories[source.key] += source.emissions;
}

// A surplus in one household offsets another's debit; the group figure is never shown below 0.
function finish(total) {
  const net = Math.max(total.gross - total.sequestration, 0);
  const progress = total.gross > 0 ? Math.min(total.sequestration / total.gross, 1) : total.sequestration > 0 ? 1 : null;
  return { ...total, net, progress: total.participating ? progress : null, netZero: total.participating > 0 && total.sequestration >= total.gross };
}

export function summarise(results) {
  const total = empty();
  results.forEach((r) => add(total, r));
  return finish(total);
}

// Suggested actions for a group, using the same factors as for one household.
export function groupActions(net, factors) {
  if (!(net > 0)) return null;
  const perKwp = factors.solar_yield * factors.kwh * factors.period_months;
  return { status: "Estimate pending methodology approval", solarKwp: roundUp(net / perKwp, 2), trees: roundUp(net / factors.tree) };
}

/**
 * @param rows [{ villageId, villageName, localityId, localityName, hasHousehold, inputs }]
 *             (inputs null when the household has no record for the period)
 * @returns { total, actions, villages, localities, results } where results[i] belongs to rows[i]
 */
export function groupRows(rows, factors) {
  const results = rows.map((row) => (row.hasHousehold && row.inputs ? calculate(toCalculatorInputs(row.inputs), factors) : null));
  const group = (idKey, nameKey, extra) => {
    const map = new Map();
    rows.forEach((row, i) => {
      if (!row[idKey]) return;
      if (!map.has(row[idKey])) map.set(row[idKey], { id: row[idKey], name: row[nameKey], ...extra?.(row), total: empty() });
      if (row.hasHousehold) add(map.get(row[idKey]).total, results[i]);
    });
    return [...map.values()].map(({ total, ...rest }) => ({ ...rest, ...finish(total) }));
  };
  const total = summarise(results.filter((_, i) => rows[i].hasHousehold));
  return {
    total,
    actions: groupActions(total.net, factors),
    villages: group("villageId", "villageName"),
    localities: group("localityId", "localityName", (row) => ({ village: row.villageName })),
    results,
  };
}
