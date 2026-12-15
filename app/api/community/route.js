import { canonicalDistrict } from "@/lib/location";
import { isPeriod } from "@/lib/period";
import { assess } from "@/lib/server/community";
import { FactorsUnavailable, loadFactors } from "@/lib/server/factors";
import { checkTable, MAX_BYTES, readTable } from "@/lib/server/workbook";

// The uploaded workbook is read from memory and thrown away with the request.
// It is never written to a file or the database, never logged, and no route returns it.
const reply = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const fail = (status, code, error) => reply({ error, code }, status);

const FILE_ERRORS = {
  too_large: "The file is too large. The limit is 5 MB.",
  not_xlsx: "This is not an Excel (.xlsx) workbook.",
  unreadable: "The workbook could not be read.",
  no_sheet: "The workbook needs a sheet named Households.",
};

function readDetails(form) {
  const field = (name, max) => String(form.get(name) ?? "").trim().slice(0, max + 1);
  const details = { kind: field("kind", 10), name: field("name", 100), district: field("district", 100), state: field("state", 100), period: field("period", 10) };
  if (!["village", "city"].includes(details.kind)) return { error: "Choose village or city." };
  if (!details.name || details.name.length > 100) return { error: "Enter the village or city name (up to 100 characters)." };
  if (!canonicalDistrict(details.district)) return { error: "Choose a district in Gujarat." };
  if (!details.state || details.state.length > 100) return { error: "Enter the state (up to 100 characters)." };
  if (!isPeriod(details.period)) return { error: "Choose a two-month assessment period." };
  return { details };
}

// POST multipart/form-data: file, mode ("validate" | "calculate"), and for calculate: kind, name, district, state, period.
export async function POST(request) {
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_BYTES + 100_000) return fail(413, "too_large", FILE_ERRORS.too_large);
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "invalid_request", "Send the workbook as multipart form data with a field named file.");
  }
  const mode = form.get("mode");
  const file = form.get("file");
  if (!["validate", "calculate"].includes(mode)) return fail(400, "invalid_request", "mode must be validate or calculate.");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") return fail(400, "invalid_request", "Choose an Excel (.xlsx) file.");

  let details;
  if (mode === "calculate") {
    const read = readDetails(form);
    if (read.error) return fail(400, "invalid_details", read.error);
    details = read.details;
  }

  const read = await readTable(Buffer.from(await file.arrayBuffer()));
  if (read.fileError) return fail(read.fileError === "too_large" ? 413 : 400, read.fileError, FILE_ERRORS[read.fileError]);
  const checked = checkTable(read.table);
  if (checked.fileError) return reply({ fileError: checked.fileError, columns: checked.columns ?? [] }, 400);
  const summary = { rows: checked.total, ready: checked.ready.length, excluded: checked.total - checked.ready.length };

  if (mode === "validate") return reply({ summary, errors: checked.errors, preview: checked.preview.map(({ line, id, locality, inputs }) => ({ line, id, locality, inputs })) });
  if (!checked.ready.length) return fail(400, "nothing_to_calculate", "No valid household rows were found, so nothing was calculated.");

  try {
    const factors = await loadFactors();
    return reply({ details, summary, errors: checked.errors, ...assess(checked.ready, factors, summary.excluded) });
  } catch (error) {
    if (!(error instanceof FactorsUnavailable)) throw error;
    console.error(error.message);
    return fail(503, "no_factors", "The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later.");
  }
}
