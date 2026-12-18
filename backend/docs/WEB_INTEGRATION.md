# Connecting the Carbon Chain web app (Next.js)

The web app lives in a separate repository that was **not** available when
this backend was built, so nothing in it has been changed or tested. This page
is the plan for connecting it later. The backend side is ready: the same
`POST /api/chat` serves both apps, with the contract in
[`docs/chatbot/API_CONTRACT.md`](../../docs/chatbot/API_CONTRACT.md).

## Recommended: call the backend from the web app's server

The browser talks only to the web app; the web app's server forwards the
request. The backend address stays server-side and CORS is not involved.

1. **Environment variable** in the web app's `.env.local` (and the
   hosting platform's settings). Server-side only, so **no** `NEXT_PUBLIC_`
   prefix:

   ```bash
   CARBON_CHAIN_AI_API_URL=http://localhost:3001
   ```

   Base address only (the route adds `/api/chat`). In development, run the
   backend on another port than Next.js, for example `PORT=3001` in
   `backend/.env`. In production use the backend's `https://` address.

2. **Route handler** `app/api/chat/route.js` in the web app (App Router):

   ```js
   // Forwards chat requests to the Carbon Chain AI backend. No secrets here:
   // the Groq key lives only in the backend.
   export const runtime = 'nodejs';

   const BASE = (process.env.CARBON_CHAIN_AI_API_URL || '').replace(/\/+$/, '');

   export async function POST(request) {
     if (!BASE) {
       return Response.json({ error: { code: 'not_configured', message: 'Chat is not configured.' } }, { status: 503 });
     }
     let body;
     try {
       body = await request.json();
     } catch {
       return Response.json({ error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } }, { status: 400 });
     }
     let upstream;
     try {
       upstream = await fetch(`${BASE}/api/chat`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
         body: JSON.stringify(body), // passed through unchanged; the backend validates it
         signal: AbortSignal.timeout(30_000),
         cache: 'no-store',
       });
     } catch {
       return Response.json({ error: { code: 'service_unavailable', message: 'Carbon Chain AI is temporarily unavailable.' } }, { status: 503 });
     }
     const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
     const retryAfter = upstream.headers.get('retry-after');
     if (retryAfter) headers['Retry-After'] = retryAfter;
     return new Response(await upstream.text(), { status: upstream.status, headers });
   }
   ```

   Notes:
   - All of the web app's users then reach the backend from the web
     server's IP, so the backend's **per-IP** rate limit applies to everyone
     together. Either raise `RATE_LIMIT_MAX_REQUESTS` for that deployment, rely
     on the per-conversation limit, or add the web app's own per-user limit
     in this route.
   - Do not add fields to `body` (no `system`, `model`, ...): the backend
     rejects them with 400.

3. **Browser code** calls the web app's own route, with the same request and
   response shapes as the mobile app:

   ```js
   const res = await fetch('/api/chat', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({
       message,                 // 1–1,000 characters, trimmed
       history,                 // earlier delivered turns, oldest first, at most 12
       conversationId,          // random id per conversation
       client: { app: 'carbon-chain-web', platform: 'web', version: '1.0.0' },
     }),
   });
   ```

   The mobile app also sends `calculations`, the calculations saved on the
   phone (13 December 2026). It is optional: leave it out unless the web app
   saves calculations too, and then send it in exactly the shape in
   `docs/chatbot/API_CONTRACT.md` (any other key is a 400). Without it,
   Carbon Chain AI says it has no saved calculations to look at.

   Handle the responses the way the mobile app does
   (`services/chatApi.js` is a working reference):
   - `200` → show `reply` as plain text (no Markdown or HTML rendering);
     `type` is `answer`, `refusal` or `clarification`;
   - `400` / `413` → "This message could not be sent. Try rephrasing it or
     making it shorter." (no retry);
   - `429` → "Too many messages…", honour `Retry-After`;
   - `503` / other → "Carbon Chain AI is having trouble right now…", offer
     retry;
   - never show the server's `error.message` text in place of your own copy.

## Alternative: call the backend directly from the browser

Only if the web app cannot use a route handler:

- expose the address with `NEXT_PUBLIC_CARBON_CHAIN_AI_API_URL` (an address
  only, never a key);
- add the web app's exact origin(s) to the backend's `ALLOWED_ORIGINS`,
  for example `https://carbonchain.example,http://localhost:3000`.

The backend rejects other browser origins with 403. Remember that CORS is not
authentication.

## What must never be in the web app

- The Groq API key, in any variable, file or client bundle.
- A system prompt, model name or refusal text sent to the backend.
- Any topic filtering presented as the protection: the backend enforces
  the domain rules; the web app only sends what the user typed.

## Checklist when connecting

- [ ] Backend running and `GET /health` returns `{"status":"ok"}` from the web server.
- [ ] `CARBON_CHAIN_AI_API_URL` set server-side; no `NEXT_PUBLIC_` key anywhere.
- [ ] Route handler forwards status, body and `Retry-After` unchanged.
- [ ] Refusal shown exactly as received; replies shown as plain text.
- [ ] Rate-limit plan for traffic that arrives from one server IP.
- [ ] `node scripts/chat-guardrail-check.js <backend-url>` passes against the deployed backend.
