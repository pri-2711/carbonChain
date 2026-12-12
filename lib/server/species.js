// Tree species plantation plans. Pure functions: no I/O, no React.
// Data lives in data/tree-species.json. All carbon figures are kg CO2e per two months.
import data from "../../data/tree-species.json" with { type: "json" };
import { roundUp } from "./recommend.js";

// Share of the remaining debit that the trees must cover in each strategy.
export const STRATEGY_SHARE = { "trees-only": 1, "solar-trees": 0.5 };

export class SpeciesInputError extends Error {}

const EPSILON = 1e-9;

// The active, selectable species and the disclosures that go with them.
export function listSpecies() {
  return { reportingPeriod: data.reportingPeriod, unit: data.unit, datasetSource: data.datasetSource, notes: data.notes, species: data.species };
}

/**
 * How many trees of each chosen species cover the strategy's tree target.
 * @param strategy "trees-only" (target = whole debit) or "solar-trees" (target = half the debit)
 * @param debit remaining carbon debit, above 0
 * @param speciesIds one or more distinct ids from listSpecies()
 * Throws SpeciesInputError for anything invalid.
 */
export function speciesPlan({ strategy, debit, speciesIds }) {
  if (!Object.hasOwn(STRATEGY_SHARE, strategy)) throw new SpeciesInputError(`strategy must be one of: ${Object.keys(STRATEGY_SHARE).join(", ")}.`);
  if (!Number.isFinite(debit) || debit <= 0 || debit > 1e12) throw new SpeciesInputError("debit must be a number above 0 and no more than 1e12.");
  if (!Array.isArray(speciesIds) || speciesIds.length === 0) throw new SpeciesInputError("speciesIds must be a list with at least one species id.");
  if (speciesIds.some((id) => typeof id !== "string")) throw new SpeciesInputError("speciesIds must contain only text ids.");
  if (new Set(speciesIds).size !== speciesIds.length) throw new SpeciesInputError("speciesIds must not repeat a species.");
  const chosen = speciesIds.map((id) => {
    const found = data.species.find((s) => s.id === id);
    if (!found) throw new SpeciesInputError(`Unknown species id: ${id.slice(0, 40)}`);
    return found;
  });

  const target = debit * STRATEGY_SHARE[strategy];
  const share = target / chosen.length; // equal carbon contribution per species
  const rows = chosen.map((s) => {
    const trees = roundUp(share / s.co2PerTreePerTwoMonths);
    return {
      id: s.id, commonName: s.commonName, scientificName: s.scientificName,
      co2PerTreePerTwoMonths: s.co2PerTreePerTwoMonths, reportingPeriod: s.reportingPeriod,
      targetShare: share, treesRequired: trees, sequestration: trees * s.co2PerTreePerTwoMonths,
    };
  });
  const sequestration = rows.reduce((sum, r) => sum + r.sequestration, 0);
  return {
    strategy, debit, target, speciesCount: rows.length, share, species: rows,
    totals: {
      trees: rows.reduce((sum, r) => sum + r.treesRequired, 0),
      sequestration,
      surplus: sequestration - target,
      coversTarget: sequestration >= target - EPSILON,
    },
    notes: data.notes,
  };
}
