// Cumulative household emissions against cumulative seedling sequestration. Pure functions.
// All carbon figures are kg CO2e.

export const PERIODS_PER_YEAR = 6; // the household figure covers two months
export const EMISSION_GROWTH_RATE = 0; // approved assumption
const EPSILON = 1e-9;

export function isValidProfile(profile) {
  if (!profile) return false;
  const { survivalRate, sequestrationByAge, reference } = profile;
  return Number.isFinite(survivalRate) && survivalRate >= 0 && survivalRate <= 1
    && Array.isArray(sequestrationByAge) && sequestrationByAge.length > 0
    && sequestrationByAge.every((v) => Number.isFinite(v) && v >= 0)
    && typeof reference === "string" && reference.trim() !== "";
}

/**
 * @param netDebitPerTwoMonths current net debit after existing solar and trees, above 0
 * @param seedlings whole number, or null if not entered
 * @param years whole number of years, at least 1
 * @param profile growth profile (see growth-data.js) or null. An invalid one is ignored.
 */
export function forecast({ netDebitPerTwoMonths, seedlings, years }, profile = null) {
  const data = isValidProfile(profile) ? profile : null;
  const annualEmissions = netDebitPerTwoMonths * PERIODS_PER_YEAR;
  // No seedlings means no sequestration, which needs no growth data.
  const none = seedlings === 0;
  const survivingTrees = none ? 0 : data && seedlings !== null ? seedlings * data.survivalRate : null;

  const series = [];
  let cumulativeSequestration = survivingTrees === null ? null : 0;
  let netZeroYear = null;
  for (let year = 0; year <= years; year++) {
    const cumulativeEmissions = annualEmissions * year; // 0% growth
    let annualSequestration = year === 0 && survivingTrees !== null ? 0 : null;
    if (year > 0 && survivingTrees !== null) {
      // Years beyond the data are left unknown, never extrapolated.
      const perTree = none ? 0 : data.sequestrationByAge[year - 1];
      annualSequestration = perTree === undefined ? null : survivingTrees * perTree;
      cumulativeSequestration = cumulativeSequestration === null || annualSequestration === null
        ? null : cumulativeSequestration + annualSequestration;
    }
    series.push({
      year,
      cumulativeEmissions,
      annualSequestration,
      cumulativeSequestration,
      remainingBalance: cumulativeSequestration === null ? null : cumulativeEmissions - cumulativeSequestration,
    });
    if (year > 0 && netZeroYear === null && cumulativeSequestration !== null
      && cumulativeSequestration >= cumulativeEmissions - EPSILON) netZeroYear = year;
  }

  const coveredYears = none ? years : data ? Math.min(years, data.sequestrationByAge.length) : 0;
  const last = series.at(-1);
  const netZeroStatus = netZeroYear !== null ? "reached" : last.cumulativeSequestration === null ? "unknown" : "not-reached";

  return {
    assumptions: {
      netDebitPerTwoMonths, periodsPerYear: PERIODS_PER_YEAR, annualEmissions,
      emissionGrowthRate: EMISSION_GROWTH_RATE, seedlings, years,
    },
    data: {
      status: !data ? "pending" : data.sequestrationByAge.length < years ? "partial" : "available",
      survivalRate: data?.survivalRate ?? null,
      reference: data?.reference ?? null,
      coveredYears,
    },
    series,
    summary: {
      initialSeedlings: seedlings,
      survivingTrees,
      totalEmissions: last.cumulativeEmissions,
      totalSequestration: last.cumulativeSequestration,
      remainingBalance: last.remainingBalance,
      netZeroYear,
      netZeroStatus,
    },
  };
}
