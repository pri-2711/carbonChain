// Rounding happens here, for display only.
export const kg = (n) => (Math.abs(n) < 0.005 ? 0 : n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const num = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
// Required solar capacity is shown rounded up, so it never understates the need.
export const kwpUp = (n) => (Math.ceil(n * 100 - 1e-9) / 100).toFixed(2);
export const UNIT = "kg CO₂e / 2 months";
