// Forecast input rules, shared by the form and the API.
export const MAX_YEARS = 50;
export const MAX_SEEDLINGS = 1_000_000;
export const DEFAULT_YEARS = 10;

// Returns null for acceptable text (blank included), otherwise why it is not accepted.
export function wholeNumberError(text, min, max) {
  if (text === "") return null;
  if (!/^\d+$/.test(text)) return "Enter a whole number, not negative.";
  const n = Number(text);
  if (n < min || n > max) return `Enter a number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`;
  return null;
}

export const seedlingsError = (text) => wholeNumberError(text, 0, MAX_SEEDLINGS);
export const yearsError = (text) => wholeNumberError(text, 1, MAX_YEARS);
