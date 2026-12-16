// Plantation drives: planning and tracking real planting. Pure logic plus this-device storage.
// Drives are kept in this browser only (localStorage). Nothing here is sent anywhere, and nothing here touches
// carbon figures: planted saplings are NOT established trees and never enter a calculation.
import orgData from "../data/plant-with-organisations.json" with { type: "json" };

export const STORAGE_KEY = "carbon-chain-plantation-drives";
export const OWN = "own"; // "On our own"
export const SPECIES = ["Neem", "Banyan", "Peepal", "False Ashoka (Mast Tree)", "Mango", "Indian Almond (Badam)", "Date Palm"];
export const MAX_SAPLINGS = 1_000_000;
export const ORGANISATIONS = orgData.organisations;
export const orgById = (id) => ORGANISATIONS.find((o) => o.id === id) ?? null;

// ---- numbers and dates ------------------------------------------------------------------------------------------
export function isIsoDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2100 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** "12" -> 12. "" -> null. Anything that is not a whole number from 0 up (or above max) -> NaN. */
export function parseCount(text, max = MAX_SAPLINGS) {
  const s = String(text ?? "").trim();
  if (s === "") return null;
  if (!/^\d+$/.test(s)) return NaN;
  const n = Number(s);
  return n > max ? NaN : n;
}

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } }; // reading it can throw when storage is blocked

// ---- storage ----------------------------------------------------------------------------------------------------
const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const whole = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_SAPLINGS ? v : null);

/** Makes a stored record safe to use, or returns null when it is not a drive. */
export function cleanDrive(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id) return null;
  const checks = Array.isArray(raw.checks)
    ? raw.checks.flatMap((c) => (c && typeof c.id === "string" && whole(c.alive) !== null && isIsoDate(c.date) ? [{ id: c.id, alive: c.alive, date: c.date }] : []))
    : [];
  return {
    id: raw.id.slice(0, 60),
    name: text(raw.name, 80),
    date: isIsoDate(raw.date) ? raw.date : "",
    place: text(raw.place, 120),
    saplings: whole(raw.saplings),
    species: SPECIES.includes(raw.species) ? raw.species : "",
    org: raw.org === OWN || orgById(raw.org) ? raw.org : OWN,
    notes: text(raw.notes, 500),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
    planted: raw.planted === true,
    plantedCount: whole(raw.plantedCount),
    plantedDate: isIsoDate(raw.plantedDate) ? raw.plantedDate : "",
    checks,
  };
}

/** @returns { drives, status } status: "ok" | "unavailable" (no storage) | "damaged" (some stored data could not be read) */
export function loadDrives(storage = defaultStorage()) {
  let raw;
  try {
    raw = storage?.getItem(STORAGE_KEY);
  } catch {
    return { drives: [], status: "unavailable" };
  }
  if (storage === undefined || storage === null) return { drives: [], status: "unavailable" };
  if (raw === null || raw === undefined) return { drives: [], status: "ok" };
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { drives: [], status: "damaged" };
    const drives = parsed.map(cleanDrive).filter(Boolean);
    return { drives, status: drives.length === parsed.length ? "ok" : "damaged" };
  } catch {
    return { drives: [], status: "damaged" };
  }
}

/** @returns true when saved, false when the browser would not store it. */
export function saveDrives(drives, storage = defaultStorage()) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(drives));
    return true;
  } catch {
    return false;
  }
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const newestFirst = (drives) => [...drives].sort((a, b) => b.createdAt - a.createdAt);

// ---- validation -------------------------------------------------------------------------------------------------
/** Form values are strings. @returns { errors: {field: message}, drive } with drive only when there are no errors. Messages are English keys. */
export function validateDrive(form) {
  const errors = {};
  const name = text(form.name, 200), place = text(form.place, 400), notes = text(form.notes, 2000);
  if (name.length > 80) errors.name = "The name can be at most 80 characters.";
  if (place.length > 120) errors.place = "The place can be at most 120 characters.";
  if (notes.length > 500) errors.notes = "The notes can be at most 500 characters.";
  const date = String(form.date ?? "").trim();
  if (date && !isIsoDate(date)) errors.date = "Choose a valid date.";
  const saplings = parseCount(form.saplings);
  if (Number.isNaN(saplings)) errors.saplings = "Enter the number of saplings as a whole number, 0 to 1,000,000.";
  if (form.species && !SPECIES.includes(form.species)) errors.species = "Choose one of the listed species.";
  if (form.org !== OWN && !orgById(form.org)) errors.org = "Choose an organisation or On our own.";
  if (!Object.keys(errors).length && !name && !date && !place && saplings === null) errors.form = "Enter at least a name, a date, a place or a number of saplings.";
  if (Object.keys(errors).length) return { errors, drive: null };
  return { errors, drive: { name, date, place, saplings, species: form.species ?? "", org: form.org, notes } };
}

/** Marking a drive as planted. warning is set (not an error) when more were planted than planned; the user may confirm. */
export function validatePlanted(form, plannedSaplings) {
  const errors = {};
  const count = parseCount(form.count);
  if (count === null) errors.count = "Enter how many saplings were planted.";
  else if (Number.isNaN(count)) errors.count = "Enter the number planted as a whole number, 0 to 1,000,000.";
  const date = String(form.date ?? "").trim();
  if (!date) errors.date = "Choose the date of planting.";
  else if (!isIsoDate(date)) errors.date = "Choose a valid date.";
  if (Object.keys(errors).length) return { errors, warning: null, value: null };
  const warning = plannedSaplings !== null && count > plannedSaplings ? "more_than_planned" : null;
  return { errors, warning, value: { count, date } };
}

/** A survival check. Alive cannot exceed the number planted, and the date cannot be before planting. */
export function validateCheck(form, drive) {
  const errors = {};
  const alive = parseCount(form.alive, drive.plantedCount ?? MAX_SAPLINGS);
  if (alive === null) errors.alive = "Enter how many saplings are alive.";
  else if (Number.isNaN(alive)) errors.alive = drive.plantedCount !== null && /^\d+$/.test(String(form.alive ?? "").trim()) ? "Alive cannot be more than the number planted." : "Enter the number alive as a whole number.";
  const date = String(form.date ?? "").trim();
  if (!date) errors.date = "Choose the date of the check.";
  else if (!isIsoDate(date)) errors.date = "Choose a valid date.";
  else if (drive.plantedDate && date < drive.plantedDate) errors.date = "The check cannot be before the planting date.";
  if (Object.keys(errors).length) return { errors, value: null };
  return { errors, value: { alive, date } };
}

// ---- reading a drive --------------------------------------------------------------------------------------------
export const sortedChecks = (drive) => [...drive.checks].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));
export const latestCheck = (drive) => sortedChecks(drive).at(-1) ?? null;

/** Percentage alive of what was actually planted. null when the planted count is missing or zero. */
export function percentAlive(alive, planted) {
  if (!Number.isInteger(planted) || planted <= 0 || !Number.isInteger(alive) || alive < 0) return null;
  return Math.round((Math.min(alive, planted) / planted) * 1000) / 10;
}

/** "planned" | "planted" | "alive". "alive" means at least one survival check exists ("Alive at last check"). */
export function driveStatus(drive) {
  if (!drive.planted) return "planned";
  return drive.checks.length ? "alive" : "planted";
}

// ---- messages (text only; the user reviews and sends them from their own apps) ------------------------------------
/** t is the translate function. Only fields the user filled in are mentioned. No personal data and nothing about results. */
export function planMessage(t, drive, { orgName = null, dateText = "" } = {}) {
  const lines = [orgName ? t("Hello {org},", { org: orgName }) : t("Hello,")];
  lines.push(orgName ? t("I am planning a plantation drive and would like to know whether you can help.") : t("I am planning a plantation drive and would like you to join."));
  if (drive.name) lines.push(`${t("Drive")}: ${drive.name}`);
  if (dateText) lines.push(`${t("Date")}: ${dateText}`);
  if (drive.place) lines.push(`${t("Place")}: ${drive.place}`);
  if (drive.saplings !== null) lines.push(`${t("Saplings")}: ${drive.saplings}`);
  if (drive.species) lines.push(`${t("Species")}: ${t(drive.species)}`);
  if (drive.notes) lines.push(`${t("Notes")}: ${drive.notes}`);
  lines.push(orgName ? t("Please let me know what is possible. Thank you.") : t("Hope to see you there!"));
  return lines.join("\n");
}

export function enquiryMessage(t, orgName) {
  return [t("Hello {org},", { org: orgName }),
    t("I found your organisation through Carbon Chain. I would like to plant trees with you. Could you please tell me how I can take part and what is available?"),
    t("Thank you.")].join("\n");
}

export const mailtoLink = (to, subject, body) => `mailto:${to ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const whatsappShareLink = (body) => `https://wa.me/?text=${encodeURIComponent(body)}`;
export const telLink = (number) => `tel:${number.replace(/[^+\d]/g, "")}`;
export const geoLink = (query) => `geo:0,0?q=${encodeURIComponent(query)}`;
export const osmSearchLink = (query) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;

// ---- organisations and filters ----------------------------------------------------------------------------------
export const FILTERS = [["all", "All"], ["saplings", "Saplings"], ["plants-for-you", "Plants for you"], ["drives", "Plantation drives"], ["tracking", "Online tracking"]];
export const filterOrganisations = (filter) => (filter === "all" ? ORGANISATIONS : ORGANISATIONS.filter((o) => o.tags.includes(filter)));
export const GROUPS = orgData.groups;
export const TAG_LABELS = orgData.tags;

/** The established-tree number handed over from a strategy: a whole number of at least 1, else null. */
export function parseTreeTarget(value) {
  const s = String(value ?? "");
  return /^\d{1,9}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}
