// Turns an uploaded bill (photo or PDF) into text, then into fields. Nothing is stored or logged.
import { join } from "node:path";
import { createWorker } from "tesseract.js";
import { extractText, getDocumentProxy } from "unpdf";
import { parseBill } from "./bill-parser.js";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_PAGES = 3;
const OCR_TIMEOUT_MS = 45000;
// The English model is installed with the app, so OCR needs no internet connection.
const LANG_PATH = join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");

export class BillError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// Decided from the file's first bytes, not from its name or declared type.
export function fileKind(bytes) {
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (starts(0xff, 0xd8, 0xff) || starts(0x89, 0x50, 0x4e, 0x47)) return "image";
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image";
  return null;
}

async function pdfText(bytes) {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
  } catch {
    throw new BillError("unreadable", "The file could not be read. Upload a clear photo or the original PDF.");
  }
  if (pdf.numPages > MAX_PDF_PAGES) throw new BillError("too_many_pages", "Upload a bill of at most 3 pages.");
  const { text } = await extractText(pdf, { mergePages: false });
  const joined = text.join("\n");
  if (joined.trim().length < 20) {
    throw new BillError("scanned_pdf", "This PDF is a scanned picture. Upload a photo or screenshot of the bill instead.", 422);
  }
  return joined;
}

async function imageText(bytes) {
  let worker;
  let timer;
  try {
    const work = (async () => {
      worker = await createWorker("eng", 1, { langPath: LANG_PATH, cacheMethod: "none", errorHandler: () => {} });
      return (await worker.recognize(Buffer.from(bytes))).data;
    })();
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new BillError("timeout", "Reading the bill took too long. Try a smaller, clearer photo.", 504)), OCR_TIMEOUT_MS);
    });
    return await Promise.race([work, limit]);
  } catch (error) {
    if (error instanceof BillError) throw error;
    throw new BillError("unreadable", "The file could not be read. Upload a clear photo or the original PDF.");
  } finally {
    clearTimeout(timer);
    await worker?.terminate().catch(() => {});
  }
}

export async function readBill(bytes) {
  const kind = fileKind(bytes);
  if (!kind) throw new BillError("unsupported_type", "Upload a JPG, PNG, WebP or PDF file.", 415);
  if (kind === "pdf") return { source: "pdf-text", confidence: null, ...parseBill(await pdfText(bytes)) };
  const { text, confidence } = await imageText(bytes);
  const parsed = parseBill(text);
  if (confidence < 60) parsed.warnings.push("low_confidence");
  return { source: "ocr", confidence: Math.round(confidence), ...parsed };
}
