// Net Zero recommendations for a remaining carbon debit. Pure functions: no I/O, no React.
// All carbon figures are kg CO2e per two months.

// Absorbs floating-point noise when rounding up.
const EPSILON = 1e-9;
export const roundUp = (value, places = 0) => Math.ceil(value * 10 ** places - EPSILON) / 10 ** places;

// panelWp is the household's own panel rating, or null. A wattage is never assumed.
export function solarOption(debit, solarPerKwp, panelWp) {
  const requiredKwp = debit / solarPerKwp;
  if (!panelWp) {
    // Without a panel size the offset is for the required capacity as displayed (2 dp, rounded up).
    const offset = roundUp(requiredKwp, 2) * solarPerKwp;
    return { requiredKwp, panelWp: null, panels: null, actualKwp: null, offset, surplus: offset - debit };
  }
  const panels = roundUp((requiredKwp * 1000) / panelWp);
  const actualKwp = (panels * panelWp) / 1000;
  const offset = actualKwp * solarPerKwp;
  return { requiredKwp, panelWp, panels, actualKwp, offset, surplus: offset - debit };
}

// Uses the single factor for an established tree. It does not describe seedling growth.
export function treeOption(debit, treeFactor) {
  const count = roundUp(debit / treeFactor);
  const sequestration = count * treeFactor;
  return { count, sequestration, debitCovered: Math.min(sequestration, debit), surplus: sequestration - debit };
}

// One strategy, not an extra one: each method covers half of the same debit.
// Each half is rounded up on its own, so the total can exceed the debit.
export function combinedOption(debit, solarPerKwp, treeFactor, panelWp) {
  const share = debit / 2;
  const solar = solarOption(share, solarPerKwp, panelWp);
  const trees = treeOption(share, treeFactor);
  const offset = solar.offset + trees.sequestration;
  return { share, solar, trees, offset, surplus: offset - debit };
}
