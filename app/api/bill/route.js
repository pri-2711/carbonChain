import { BillError, MAX_BYTES, readBill } from "@/lib/server/bill-reader";

export const runtime = "nodejs";
export const maxDuration = 60;

const fail = (status, code, error) => Response.json({ error, code }, { status });
const TOO_LARGE = ["too_large", "The file is larger than 5 MB."];

// POST multipart/form-data with one "file": a bill photo or PDF. Returns the fields found, for review.
export async function POST(request) {
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 100_000) return fail(413, ...TOO_LARGE);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string" || file.size === 0) return fail(400, "no_file", "Choose a bill file to upload.");
  if (file.size > MAX_BYTES) return fail(413, ...TOO_LARGE);

  try {
    return Response.json(await readBill(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    if (!(error instanceof BillError)) throw error;
    return fail(error.status, error.code, error.message);
  }
}
