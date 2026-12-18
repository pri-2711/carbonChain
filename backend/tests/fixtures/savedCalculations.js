// Saved calculations as the mobile app sends them (API_CONTRACT.md,
// `calculations`). Calculation 1 is the mobile app's own example
// (250 kWh and 14.2 kg LPG); the numbers are the app's results.

export function savedCalculation(number, overrides = {}) {
  return {
    number,
    savedAt: `2026-12-${String(Math.min(number, 28)).padStart(2, '0')}T14:05:12+05:30`,
    entries: { kwh: 250, lpg: 14.2 },
    result: {
      status: 'debit',
      gross: 297.32,
      emissions: { kwh: 255, lpg: 42.32, png: 0, wood: 0, petrol: 0, diesel: 0, cng: 0 },
      solarCapacityKwp: 0,
      sequestration: { solar: 0, trees: 0, total: 0 },
      net: 297.32,
      options: {
        solarOnly: { requiredKwp: 1.22, panels: null, panelWp: null, offset: 298.66 },
        treesOnly: { trees: 60, sequestration: 300 },
        combined: { solarKwp: 0.61, panels: null, solarOffset: 149.33, trees: 30, treeSequestration: 150, offset: 299.33 },
      },
    },
    ...overrides,
  };
}

/** A household that covers its emissions: no options. */
export function netNegativeCalculation(number) {
  return savedCalculation(number, {
    entries: { kwh: 100, kwp: 3 },
    result: {
      status: 'net-negative',
      gross: 102,
      emissions: { kwh: 102, lpg: 0, png: 0, wood: 0, petrol: 0, diesel: 0, cng: 0 },
      solarCapacityKwp: 3,
      sequestration: { solar: 734.4, trees: 0, total: 734.4 },
      net: -632.4,
      options: null,
    },
  });
}

/** The worked example household (TECHNICAL.md 10.1, House 2): solar panels and a debit, so all three options. */
export function solarDebitCalculation(number) {
  return savedCalculation(number, {
    entries: { kwh: 1424, lpg: 14.2, wood: 30, petrol: 40, panels: 12, wp: 350, trees: 5 },
    result: {
      status: 'debit',
      gross: 1639.3,
      emissions: { kwh: 1452.48, lpg: 42.32, png: 0, wood: 52.5, petrol: 92, diesel: 0, cng: 0 },
      solarCapacityKwp: 4.2,
      sequestration: { solar: 1028.16, trees: 25, total: 1053.16 },
      net: 586.14,
      options: {
        solarOnly: { requiredKwp: 2.4, panels: 7, panelWp: 350, offset: 599.76 },
        treesOnly: { trees: 118, sequestration: 590 },
        combined: { solarKwp: 1.2, panels: 4, solarOffset: 342.72, trees: 59, treeSequestration: 295, offset: 637.72 },
      },
    },
  });
}
