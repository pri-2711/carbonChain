// File names for the downloaded report. Pure.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i; // names Windows will not create

/**
 * Cleans text typed as a file name. Removes characters that are not allowed in file names, turns spaces into
 * underscores, drops a typed ".pdf" (it is added again later) and limits the length.
 * @returns the base name without ".pdf", or "" if nothing usable is left.
 */
export function cleanFilename(input) {
  let base = String(input ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, "") // forbidden on Windows or in paths
    .replace(/\s+/g, "_")
    .replace(/(\.pdf)+$/i, "")
    .replace(/^[._]+|[._]+$/g, "") // no leading or trailing dots or underscores
    .slice(0, 100)
    .replace(/[._]+$/g, "");
  if (RESERVED.test(base)) base = `_${base}`;
  return base;
}

/** "Name" -> "Name.pdf", or null when the name is empty after cleaning. */
export function pdfFilename(input) {
  const base = cleanFilename(input);
  return base ? `${base}.pdf` : null;
}

/** A starting name: Carbon_Chain_John_Smith_Report.pdf (the name, or the place for a village or city). */
export function defaultFilename(label, kind = "household") {
  const part = cleanFilename(label);
  const middle = kind === "household" ? part || "Household" : `${part || "Community"}_${kind === "city" ? "City" : "Village"}`;
  return `Carbon_Chain_${middle}_Report.pdf`;
}
