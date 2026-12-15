// Fixed two-month periods, so that households can be added together: Jan–Feb, Mar–Apr, ... Nov–Dec.
// A period is named by its first day, for example "2026-11-01".

export const isPeriod = (text) => typeof text === "string" && /^\d{4}-(01|03|05|07|09|11)-01$/.test(text);

export function periodOf(date = new Date()) {
  const month = date.getMonth() - (date.getMonth() % 2) + 1;
  return `${date.getFullYear()}-${String(month).padStart(2, "0")}-01`;
}

// The current period and the ones before it, newest first.
export function recentPeriods(count = 12, date = new Date()) {
  return Array.from({ length: count }, (_, i) => periodOf(new Date(date.getFullYear(), date.getMonth() - (date.getMonth() % 2) - 2 * i, 1)));
}

export function periodLabel(period, locale = "en-IN") {
  const [year, month] = period.split("-").map(Number);
  const name = (m) => new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "long" });
  return `${name(month)} – ${name(month + 1)} ${year}`;
}
