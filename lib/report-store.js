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
