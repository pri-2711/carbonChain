// What the report preview page needs, kept in this browser tab only (sessionStorage). Never sent to the server.
export const RESULTS_KEY = "carbon-chain-results"; // the finished household result, so Back to Results shows it again without calculating
export const COMMUNITY_KEY = "carbon-chain-community-results"; // the finished village or city result (totals only)
export const REPORT_KEY = "carbon-chain-report"; // what the preview page shows

const read = (key) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: the preview just cannot open */ } };

export const readReport = () => read(REPORT_KEY);
export const saveReport = (payload) => write(REPORT_KEY, payload);

// Choices made on the household results page (strategy tab, tree species), kept with the saved result.
export function saveExtras(extras) {
  const saved = read(RESULTS_KEY);
  if (saved) write(RESULTS_KEY, { ...saved, extras: { ...saved.extras, ...extras } });
}
export const readExtras = () => read(RESULTS_KEY)?.extras ?? {};
export const readCommunity = () => read(COMMUNITY_KEY);
export const saveCommunity = (payload) => write(COMMUNITY_KEY, payload);

// The last village or city result including its household-wise rows and the households' positions in the K-Means chart.
// Kept on this device only (localStorage), so it survives leaving the page and refreshing. It is never sent to a server or
// to Supabase. A new calculation replaces it. Anything missing or damaged is ignored and removed.
export const SAVED_COMMUNITY_KEY = "carbon-chain-community-saved";
const isNumber = (n) => typeof n === "number" && Number.isFinite(n);
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

export function isSavedCommunity(saved) {
  const d = saved?.data;
  return isObject(saved) && isObject(d) && isObject(d.details) && typeof d.details.name === "string" && isObject(d.totals) && isNumber(d.totals.gross) && isNumber(d.totals.net)
    && isNumber(d.households) && Array.isArray(d.localities) && Array.isArray(d.errors) && isObject(d.distribution)
    && Array.isArray(d.rows) && d.rows.every((r) => isObject(r) && typeof r.id === "string" && isNumber(r.gross) && isNumber(r.sequestration))
    && isObject(d.model) && Array.isArray(d.model.clusters) && d.model.clusters.length === 5 && Array.isArray(d.model.centroids)
    && Array.isArray(d.model.points) && d.model.points.every((p) => Array.isArray(p) && p.length === 3 && p.every(isNumber));
}

export function readSavedCommunity() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_COMMUNITY_KEY));
    if (saved === null) return null;
    if (isSavedCommunity(saved)) return saved;
    localStorage.removeItem(SAVED_COMMUNITY_KEY);
  } catch {
    try { localStorage.removeItem(SAVED_COMMUNITY_KEY); } catch { /* storage unavailable */ }
  }
  return null;
}

/** Replaces what was saved. Returns false when the browser would not keep it (the page still works). */
export function saveSavedCommunity(payload) {
  try {
    localStorage.setItem(SAVED_COMMUNITY_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
