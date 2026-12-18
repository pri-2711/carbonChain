// Forwards chat requests to the Carbon Chain AI backend (the separate backend/ service).
// No secrets here: the model key lives only in the backend. The body is passed through
// unchanged and the backend's status, body and Retry-After come back unchanged.
export const runtime = "nodejs";

const BASE = (process.env.CARBON_CHAIN_AI_API_URL || "").replace(/\/+$/, "");

const fail = (status, code, message) => Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request) {
  if (!BASE) return fail(503, "not_configured", "Chat is not configured.");
  let body;
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_json", "The request body is not valid JSON.");
  }
  let upstream;
  try {
    upstream = await fetch(`${BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body), // passed through unchanged; the backend validates it
      signal: AbortSignal.timeout(50_000), // the backend stops a Hindi or Gujarati message after 35 s
      cache: "no-store",
    });
  } catch {
    return fail(503, "service_unavailable", "Carbon Chain AI is temporarily unavailable.");
  }
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) headers["Retry-After"] = retryAfter;
  let text;
  try {
    text = await upstream.text();
  } catch {
    return fail(503, "service_unavailable", "Carbon Chain AI is temporarily unavailable.");
  }
  return new Response(text, { status: upstream.status, headers });
}
