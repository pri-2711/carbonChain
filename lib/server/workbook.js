// Excel workbook for village and city assessments: the template, reading an upload, and checking its rows.
// Everything happens in memory. Nothing is written to disk, and nothing in here logs a cell value.
import readExcelFile from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { DEFAULT_PANEL_WP, estimatedQuantity, has, rejectReason } from "../entries.js";
import { SOURCES } from "./calculate.js";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;
export const MAX_VALUE = 1_000_000_000;
export const SHEET = "Households";

// One row per workbook column. "field" is the calculator field it feeds; the unit is part of the column name.
export const COLUMNS = [
  { column: "household_id", required: true, unit: "text", note: "A house number or code that is unique in this file. Do not enter names, phone numbers or addresses." },
  { column: "locality", unit: "text", note: "Ward, street or area. Used for the comparison between localities." },
  { column: "electricity_kwh", field: "kwh", unit: "kWh", note: "Grid electricity used in the two months." },
  { column: "lpg_cylinders", field: "lpgCylinders", unit: "cylinders", note: "Domestic cylinders used. Each is counted at the configured cylinder weight (14.2 kg by default)." },
  { column: "png_scm", field: "png", unit: "SCM", note: "Piped natural gas." },
  { column: "firewood_kg", field: "wood", unit: "kg" },
  { column: "petrol_litres", field: "petrol", unit: "litres" },
  { column: "petrol_spend_inr", field: "petrolSpend", unit: "₹", note: "Only used if petrol_litres is blank. Needs petrol_price_inr_per_litre." },
  { column: "petrol_price_inr_per_litre", field: "petrolPrice", unit: "₹ per litre" },
  { column: "diesel_litres", field: "diesel", unit: "litres" },
  { column: "diesel_spend_inr", field: "dieselSpend", unit: "₹", note: "Only used if diesel_litres is blank. Needs diesel_price_inr_per_litre." },
  { column: "diesel_price_inr_per_litre", field: "dieselPrice", unit: "₹ per litre" },
  { column: "cng_kg", field: "cng", unit: "kg" },
  { column: "cng_spend_inr", field: "cngSpend", unit: "₹", note: "Only used if cng_kg is blank. Needs cng_price_inr_per_kg." },
  { column: "cng_price_inr_per_kg", field: "cngPrice", unit: "₹ per kg" },
  { column: "solar_panels", field: "panels", unit: "panels", note: "Whole number. Existing solar panels." },
  { column: "panel_wp", field: "wp", unit: "Wp", note: "Rating of one panel. Blank means the default (350 Wp)." },
  { column: "trees", field: "trees", unit: "trees", note: "Whole number. Existing established trees." },
];
/**
 * The workbook's panel_wp column is in Wp (blank means 350 Wp); the calculator's panel field is in kWp.
 * This gives the calculator the same household in its own unit. The typed inputs are left as they are.
 */
export function toCalculatorInputs(inputs) {
  if (has(inputs, "wp")) return { ...inputs, wp: String(Number((Number(inputs.wp) / 1000).toFixed(6))) };
  if (has(inputs, "panels")) return { ...inputs, wp: String(DEFAULT_PANEL_WP / 1000) };
  return inputs;
}

export const HEADER = COLUMNS.map((c) => c.column);
const FIELD_OF = Object.fromEntries(COLUMNS.filter((c) => c.field).map((c) => [c.column, c.field]));
const SOURCE_FIELDS = SOURCES.map((s) => (s === "lpg" ? "lpgCylinders" : s));

// Example rows are written by column name, so they cannot drift out of line with the header.
const EXAMPLE = [
  { household_id: "EX-001", locality: "Ward 1", electricity_kwh: 320, lpg_cylinders: 2, firewood_kg: 20, petrol_litres: 15, trees: 3 },
  { household_id: "EX-002", locality: "Ward 1", electricity_kwh: 280, lpg_cylinders: 1, png_scm: 10, petrol_spend_inr: 1500, petrol_price_inr_per_litre: 105, solar_panels: 8, panel_wp: 350, trees: 5 },
  { household_id: "EX-003", locality: "Ward 2", electricity_kwh: 150, lpg_cylinders: 1, firewood_kg: 40, cng_kg: 0 },
].map((example) => HEADER.map((h) => example[h] ?? null));

const bold = (value) => ({ value, fontWeight: "bold" });

export async function buildTemplate() {
  const instructions = [
    [bold("Carbon Chain village or city workbook")],
    ["Fill in the Households sheet, one row per household, then upload it in the app. The Example sheet shows how."],
    ["All usage is for ONE two-month period, the same period for every household."],
    ["Leave a cell blank if the household did not report it. A blank is counted as 0 in the calculation and is listed in the report. Type 0 if the household really used none."],
    ["Numbers only, no units, no commas and no negative values. Do not enter names, phone numbers or addresses."],
    ["Each household_id may appear once. A repeated id is reported and the repeat is left out."],
    [""],
    [bold("Column"), bold("Unit"), bold("Required"), bold("Notes")],
    ...COLUMNS.map((c) => [c.column, c.unit, c.required ? "Yes" : "No", c.note ?? ""]),
  ];
  return writeExcelFile([
    { sheet: "Instructions", data: instructions, columns: [{ width: 32 }, { width: 14 }, { width: 10 }, { width: 90 }] },
    { sheet: "Example", data: [HEADER.map(bold), ...EXAMPLE], columns: HEADER.map(() => ({ width: 24 })) },
    { sheet: SHEET, data: [HEADER.map(bold)], columns: HEADER.map(() => ({ width: 24 })) },
  ]).toBuffer();
}

const text = (cell) => {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "string") return cell.trim();
  if (typeof cell === "number") return Number.isFinite(cell) ? String(cell) : "[unreadable]";
  return "[unreadable]";
};

/** @returns { table } with rows of trimmed text, or { fileError }. */
export async function readTable(buffer) {
  if (buffer.length > MAX_BYTES) return { fileError: "too_large" };
  // An .xlsx file is a zip archive.
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) return { fileError: "not_xlsx" };
  let sheets;
  try {
    sheets = await readExcelFile(buffer);
  } catch {
    return { fileError: "unreadable" };
  }
  const named = sheets.find((s) => s.sheet.trim().toLowerCase() === SHEET.toLowerCase());
  const chosen = named ?? (sheets.length === 1 ? sheets[0] : null);
  if (!chosen) return { fileError: "no_sheet" };
  return { table: chosen.data.map((row) => row.map(text)) };
}

/**
 * @param table rows of text; the first row has the column names
 * @returns { fileError } or { total, ready, errors, preview }
 *   ready:  [{ line, id, locality, inputs, blanks }]  (inputs holds only what was typed; blanks lists sources left blank)
 *   errors: [{ line, code, column?, value?, firstLine? }]  (one entry per problem; the row is left out)
 */
export function checkTable(table) {
  const header = (table[0] ?? []).map((h) => h.toLowerCase());
  const named = header.filter(Boolean);
  if (!header.includes("household_id")) return { fileError: "missing_columns" };
  const unknown = named.filter((h) => !HEADER.includes(h));
  if (unknown.length) return { fileError: "unknown_columns", columns: unknown.slice(0, 10) };
  if (new Set(named).size !== named.length) return { fileError: "repeated_columns" };

  const lines = table.slice(1).map((cells, i) => ({ cells, line: i + 2 })).filter(({ cells }) => cells.some((c) => c !== ""));
  if (lines.length > MAX_ROWS) return { fileError: "too_many_rows" };
  if (!lines.length) return { fileError: "no_rows" };

  const ready = [];
  const errors = [];
  const firstSeen = new Map();
  for (const { cells, line } of lines) {
    const row = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    const fail = (code, column, value) => errors.push({ line, code, ...(column && { column }), ...(value !== undefined && { value: String(value).slice(0, 40) }) });
    const id = row.household_id;
    const locality = row.locality ?? "";
    if (!id) { fail("missing_value", "household_id"); continue; }
    if (id.length > 40) { fail("invalid_value", "household_id", id); continue; }
    if (locality.length > 80) { fail("invalid_value", "locality", locality); continue; }
    const key = id.toLowerCase();
    if (firstSeen.has(key)) { errors.push({ line, code: "duplicate_household", column: "household_id", value: id.slice(0, 40), firstLine: firstSeen.get(key) }); continue; }
    firstSeen.set(key, line);

    const inputs = {};
    let bad = false;
    for (const [column, field] of Object.entries(FIELD_OF)) {
      const value = row[column] ?? "";
      if (value === "") continue; // blank: not entered
      const reason = rejectReason(field, value);
      if (reason === "Negative values are not allowed.") { fail("negative_value", column, value); bad = true; }
      else if (reason !== null || !has({ [field]: value }, field) || Number(value) > MAX_VALUE) { fail("invalid_value", column, value); bad = true; }
      else inputs[field] = value;
    }
    if (bad) continue; // a row with a bad value is never assessed in part
    if (!Object.keys(inputs).length) { fail("no_data"); continue; }
    const fuel = (field, spend, price, column) => {
      if (!has(inputs, field) && (inputs[spend] || inputs[price]) && estimatedQuantity(inputs, field) === null) { fail("incomplete_estimate", column); bad = true; }
    };
    fuel("petrol", "petrolSpend", "petrolPrice", "petrol_price_inr_per_litre");
    fuel("diesel", "dieselSpend", "dieselPrice", "diesel_price_inr_per_litre");
    fuel("cng", "cngSpend", "cngPrice", "cng_price_inr_per_kg");
    if (bad) continue;
    const entered = SOURCE_FIELDS.filter((f) => has(inputs, f) || estimatedQuantity(inputs, f) !== null);
    if (!entered.length) { fail("no_consumption"); continue; }
    ready.push({ line, id, locality, inputs, blanks: SOURCE_FIELDS.filter((f) => !entered.includes(f)) });
  }
  return { total: lines.length, ready, errors, preview: ready.slice(0, 10) };
}
