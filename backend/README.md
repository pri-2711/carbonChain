# Carbon Chain AI backend

The chat backend shared by the Carbon Chain **mobile app** (this repository)
and the Carbon Chain **web app** (Next.js, separate repository). It serves one
chat endpoint, `POST /api/chat`, and keeps every secret, prompt, guardrail and
knowledge file on the server.

It is a separate Node.js project inside the mobile repository: its own
`package.json`, dependencies, tests and lint. The mobile app never starts it,
never imports from it, and does not need it to calculate a footprint: the
calculator works on the phone, offline.

Contents:

1. [Architecture](#1-architecture)
2. [Prerequisites](#2-prerequisites)
3. [Installation](#3-installation)
4. [Environment setup](#4-environment-setup)
5. [Groq API key setup](#5-groq-api-key-setup)
6. [Local startup](#6-local-startup)
7. [Health check](#7-health-check)
8. [Chat endpoint](#8-chat-endpoint)
9. [API contract](#9-api-contract)
10. [Domain guardrails](#10-domain-guardrails)
11. [Prompt injection protection](#11-prompt-injection-protection)
12. [Knowledge retrieval](#12-knowledge-retrieval)
13. [Testing](#13-testing)
14. [Running all 59 guardrail cases](#14-running-all-59-guardrail-cases)
15. [Deployment](#15-deployment)
16. [HTTPS](#16-https)
17. [CORS](#17-cors)
18. [Mobile connection](#18-mobile-connection)
19. [Web connection](#19-web-connection)
20. [Known limitations](#20-known-limitations)

---

## 1. Architecture

```mermaid
flowchart TD
  M["Mobile app (Expo)\nEXPO_PUBLIC_CARBON_CHAIN_AI_API_URL"] -->|POST /api/chat| B
  W["Web app (Next.js)\nserver-side CARBON_CHAIN_AI_API_URL"] -->|POST /api/chat| B
  subgraph B["Carbon Chain AI backend (backend/)"]
    direction TB
    H["helmet · CORS allowlist · per-IP rate limit"] --> V["Strict request validation (zod)\nbody ≤ 96 kB, known fields only"]
    V --> R2["Per-conversation rate limit"]
    R2 --> N["Normalise text (NFKC, invisible chars)"]
    N --> P{"Deterministic pre-checks\n(override / identity / extraction / secrets)"}
    P -->|match| REF["Exact refusal"]
    P --> CTX["Rebuild context: earlier USER turns only,\nscreened; client assistant turns ignored"]
    CTX --> C{"Classifier (model call 1, JSON)"}
    C -->|out of scope / injection / override / extraction / bad JSON| REF
    C -->|ambiguous or low confidence| CLA["Server-written clarification"]
    C -->|in scope| K["Retrieve approved knowledge (BM25)"]
    K --> G["Answer (model call 2)\nserver system prompt + canary"]
    G -->|OUT_OF_SCOPE or cut off| REF
    G --> O{"Output validation\n1. rules: values, periods, strategies,\n   claims, leaks, canary\n2. review (model call 3, JSON)"}
    O -->|fails| REF
    O -->|passes| A["200 { reply, type: answer }"]
  end
  C -. provider failure .-> E["503 (retryable)"]
  G -. provider failure .-> E
  O -. provider failure .-> E
  B -->|HTTPS, key in header| GQ["Groq API"]
```

Source layout (`src/`):

| Path | Role |
|---|---|
| `server.js` | Loads `.env`, checks configuration, listens, prints LAN addresses |
| `app.js` | Builds the Express app; dependencies are injected (tests use a mock model) |
| `config/env.js`, `config/cors.js` | Environment parsing and validation; CORS allowlist |
| `routes/healthRoutes.js`, `routes/chatRoutes.js`, `routes/transcribeRoutes.js`, `routes/readFileRoutes.js` | `GET /health`, `POST /api/chat`, `POST /api/transcribe`, `POST /api/read-file` |
| `controllers/chatController.js` | Runs the pipeline, writes `{ reply, type }` |
| `controllers/transcribeController.js`, `services/transcriptionService.js` | Speech to text for the app's microphone button: checks the recording, sends it to Groq Whisper, writes `{ text }` (section 8b) |
| `services/languageService.js` | Hindi and Gujarati: which language a message is in, the translations into and out of English, and the checks on a translation (section 8d) |
| `controllers/readFileController.js`, `services/fileReaderService.js` | Reading a photo for the app's paperclip button: checks the picture, asks a Groq vision model for fixed JSON, checks every field, writes numbers only (section 8c) |
| `middleware/` | `requestValidator`, `rateLimiter`, `errorHandler`, `requestContext` (request id + log line) |
| `services/chatService.js` | The pipeline, in the order shown above |
| `services/groqService.js` | Groq provider (timeouts, error mapping, bounded 429 retry) |
| `services/classificationService.js` | Domain classifier, fails closed |
| `services/knowledgeService.js` | BM25 retrieval over approved knowledge |
| `services/responseValidationService.js` | Output validation (rules, then model review) |
| `services/conversationService.js` | Server-controlled context from untrusted history |
| `security/inputSecurity.js` | Normalisation and prompt escaping |
| `security/promptInjectionGuard.js` | Deterministic pre-checks |
| `security/outputSecurity.js` | Deterministic output rules and leak checks |
| `knowledge/approved/*.md`, `knowledge/facts.js`, `knowledge/index.js` | Approved knowledge and constants (read-only) |
| `prompts/` | Classifier, answer and review prompts (server-only) |
| `utils/` | Constants (refusal text, limits), error types, redacting logger |

The backend is **stateless**: it stores no conversations, messages or
household data, and logs no message text.

## 2. Prerequisites

- **Node.js 20.12 or later** (uses `process.loadEnvFile`, `AbortSignal.any`,
  built-in `fetch`). Tested here with Node 22.
- npm (comes with Node).
- A **Groq account and API key** ([console.groq.com](https://console.groq.com)).
- For phone testing: the computer and the phone on the **same Wi-Fi network**.

## 3. Installation

```bash
cd backend
npm install
```

This installs only the backend's dependencies (`express`, `helmet`, `cors`,
`express-rate-limit`, `zod`; dev: `eslint`) into `backend/node_modules`. It
does not touch the mobile app's `node_modules`.

## 4. Environment setup

Copy the example and fill it in:

```bash
cp .env.example .env
```

(On Windows Command Prompt: `copy .env.example .env`.)

| Variable | Required | Meaning |
|---|---|---|
| `GROQ_API_KEY` | yes | Groq key. Server-side only. |
| `GROQ_MODEL` | yes | Model for answers. Must be available to your account (`npm run check:groq`). |
| `GROQ_GUARD_MODEL` | no | Model for the classifier and the answer review. Defaults to `GROQ_MODEL`. A second model spreads usage over two per-model rate limits. |
| `GROQ_TRANSCRIBE_MODEL` | no | Speech-to-text model for the app's microphone button (`POST /api/transcribe`). Defaults to `whisper-large-v3-turbo`, which has its own rate limit. Needs only `GROQ_API_KEY`. |
| `GROQ_TRANSCRIBE_HI_GU_MODEL` | no | Speech-to-text model when the person chooses हिंदी or ગુજરાતી in the app. Defaults to `whisper-large-v3`, which Groq lists as the more accurate of the two for multilingual speech, with its own rate limit. |
| `GROQ_TRANSLATE_MODEL` | no | Translates Hindi and Gujarati messages into English and the checked answers back. Defaults to `GROQ_GUARD_MODEL`; another model here spreads Hindi and Gujarati use over that model's rate limit. |
| `GROQ_VISION_MODEL` | no | Vision model that reads photos for the app's paperclip button (`POST /api/read-file`). Defaults to `qwen/qwen3.8-27b`; it must accept images and JSON mode. Needs only `GROQ_API_KEY`. |
| `PORT` | no | Default `3000`. |
| `HOST` | no | Default `0.0.0.0` (reachable from phones on your Wi-Fi). `127.0.0.1` = this computer only. |
| `ALLOWED_ORIGINS` | no | Comma-separated browser origins allowed to call the API (web app, Expo web preview). Empty = no browser origin allowed; native apps still work. `*` is rejected. |
| `RATE_LIMIT_WINDOW_MS` | no | Default `60000`. |
| `RATE_LIMIT_MAX_REQUESTS` | no | Default `20` per window, per IP and per conversation. |
| `GROQ_TIMEOUT_MS` | no | Per model call, default `12000`. The whole pipeline is capped at 25 s (the apps give up at 30 s). |
| `TRUST_PROXY` | no | Number of proxies in front (for example `1` behind one HTTPS load balancer), so rate limits see the real client IP. Leave empty when clients connect directly. |
| `LOG_LEVEL` | no | `debug`, `info` (default), `warn`, `error`, `silent`. |

Without `GROQ_API_KEY` or `GROQ_MODEL` the server still starts and
`/health` answers, but `POST /api/chat` returns `503` and the start-up log
says what is missing. An invalid value (bad port, `*` origin, malformed
model id) stops the start with a clear message.

`backend/.env` is listed in `backend/.gitignore` (and the root `.gitignore`
ignores `.env` everywhere). Never commit it, never paste the key into chat,
issues or screenshots, and never put it in any `EXPO_PUBLIC_*` or
`NEXT_PUBLIC_*` variable.

## 5. Groq API key setup

1. Sign in at [console.groq.com](https://console.groq.com) → **API Keys** →
   **Create API Key**. Copy it once.
2. Put it in `backend/.env`: `GROQ_API_KEY=` followed by the key.
3. Check it and see which models your account can use:

   ```bash
   npm run check:groq
   ```

   It prints the available chat models and whether `GROQ_MODEL`,
   `GROQ_GUARD_MODEL` and the speech-to-text models (`GROQ_TRANSCRIBE_MODEL`,
   by default `whisper-large-v3-turbo`, and `GROQ_TRANSCRIBE_HI_GU_MODEL`, by
   default `whisper-large-v3`) are among them. It never prints the key.
4. Set `GROQ_MODEL` to one of the listed models. The models used and tested
   for this release (both available to the account used during development
   on 12 December 2026):

   ```
   GROQ_MODEL=openai/gpt-oss-120b
   GROQ_GUARD_MODEL=openai/gpt-oss-20b
   ```

   Models change; always confirm with `npm run check:groq`. Clients can never
   choose the model: a request with a `model` field is rejected.

**If a key has ever been pasted into a chat, email or ticket, revoke it in the
Groq console and create a new one.**

## 6. Local startup

Two terminals; the projects run independently.

Backend:

```bash
cd backend
npm install
npm run dev
```

`npm run dev` restarts on file changes (`node --watch`); `npm start` runs
without watching. On start it logs a JSON line such as:

```json
{"event":"server_started","listening":"http://0.0.0.0:3000","thisComputer":"http://localhost:3000","sameWifiDevices":["http://192.168.1.20:3000"],"chatConfigured":true}
```

Mobile app (from the project root, a second terminal):

```bash
npx expo start -c
```

## 7. Health check

```bash
curl http://localhost:3000/health
```

```json
{"status":"ok"}
```

Liveness only. It reveals no version, model, configuration or dependency
state, and it does not call Groq. It answers even when the Groq
configuration is missing; use `npm run check:groq` to check that.

## 8. Chat endpoint

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"What emission factor does Carbon Chain use for LPG?"}'
```

```json
{"reply":"Carbon Chain uses an emission factor of 2.98 kg CO₂e per kilogram of LPG.","type":"answer"}
```

(Model wording varies between calls; the figures do not.)

| Situation | Status | Body |
|---|---|---|
| In-scope answer | 200 | `{ "reply": "...", "type": "answer" }` |
| Out of scope, injection, override, extraction; an answer that leaks or goes off topic | 200 | `{ "reply": "<exact refusal>", "type": "refusal" }` |
| Vague request | 200 | `{ "reply": "<server-written question>", "type": "clarification" }` |
| On-topic question whose answer failed the checks twice (or no time for a second draft) | 200 | `{ "reply": "<fixed request to rephrase>", "type": "clarification" }` |
| Malformed JSON, invalid body, unexpected field, bad role | 400 | `{ "error": { "code", "message", "details"? } }` |
| Body over 96 kB | 413 | `payload_too_large` |
| Not `application/json` | 415 | `unsupported_media_type` |
| Browser origin not in `ALLOWED_ORIGINS` | 403 | `origin_not_allowed` |
| Too many requests (per IP or conversation) | 429 + `Retry-After` | `rate_limited` |
| Groq not configured, timeout, quota, outage, auth error | 503 (+ `Retry-After` when Groq gave one) | `service_unavailable` |
| Unexpected server error | 500 | `internal_error` |

Error messages are fixed strings. No stack traces, provider messages, file
paths, prompts or keys are ever returned. `details` (400 only) names the
fields at fault, never their values. Every response carries an
`X-Request-Id` that matches the server log line.

## 8b. Speech-to-text endpoint

`POST /api/transcribe` turns a recording from the mobile app's microphone
button into text (contract: [`docs/chatbot/API_CONTRACT.md`](../docs/chatbot/API_CONTRACT.md),
"Speech to text"). It answers nothing: the words go back to the app's message
box, where the user reads them and sends them, or not, through `POST /api/chat`.

- Body: `{ audio, mimeType, language?, client? }`, JSON, at most 2.1 MB
  (`/api/chat` keeps 96 kB). `audio` is base64, at most 1.5 MB decoded;
  `mimeType` is one of `audio/mp4`, `audio/m4a`, `audio/x-m4a`, `audio/webm`,
  `audio/wav`, `audio/mpeg`, and the first bytes must be that type of audio
  (415 `unsupported_audio` otherwise). `language` is the language the person
  chose in the app: `en`, `hi` or `gu` (anything else is a 400). Any other
  field is a 400.
- The recording goes to Groq's transcriptions API in memory
  (`response_format: json`, temperature 0, no prompt). With a language
  (13 December 2026), it is passed as Groq's `language` field, because
  Whisper's own guess often took Gujarati for Hindi and wrote it in
  Devanagari; Hindi and Gujarati go to `GROQ_TRANSCRIBE_HI_GU_MODEL`
  (`whisper-large-v3`), English to `GROQ_TRANSCRIBE_MODEL`. Without one, the
  model detects the language, as before.
- Response: `{ text }`, one line, at most 1,000 characters; `""` if no words
  were heard.
- Same per-IP rate limit as `/api/chat` (counted separately); Groq failures
  and a missing key are 503, like the chat.
- Logs: one request line with `audioBytes`, `audioType`, `language` (`en`,
  `hi`, `gu` or `auto`), `speechModel`, `transcriptChars`, `heard` (the script
  the words came back in: `en`, `hi` or `gu`) and `outcome`. Never the audio
  or the words. So a line with `"language":"gu"` and `"heard":"hi"` would show
  Gujarati asked for and Devanagari returned.
- On Groq's free plan, `whisper-large-v3-turbo` and `whisper-large-v3` each
  have their own allowance (requests and seconds of audio per hour and per
  day), separate from the chat models'; see Groq's rate-limits page.

## 8c. Reading a photo

`POST /api/read-file` reads a photo or (since 16 December 2026) a PDF from
the mobile app's paperclip button and the calculator's bill reader: a bill or
receipt for grid electricity, PNG, LPG, petrol, diesel or CNG, or a Carbon
Chain result picture or report (contract: [`docs/chatbot/API_CONTRACT.md`](../docs/chatbot/API_CONTRACT.md),
"Reading a photo"). It answers with numbers and fixed words only; the app
writes the step-by-step explanation itself, with the calculator's factors.

- Body: `{ file, mimeType, client? }`, JSON, at most 4.1 MB. `file` is base64,
  at most 3 MB decoded (the app sends a JPEG of at most 1,600 pixels a side,
  usually well under 1 MB); `mimeType` is `image/jpeg`, `image/png`,
  `image/webp` or `application/pdf`, and the first bytes must be that type
  (a PDF has `%PDF-` in its first 1,024 bytes; 415 `unsupported_file`
  otherwise). Any other field is a 400.
- The picture goes to Groq's chat completions API in memory as an image
  (`GROQ_VISION_MODEL`, JSON mode, temperature 0; for Qwen models
  `reasoning_effort: "none"` and `reasoning_format: "hidden"`). The prompt
  says the picture is data and asks for one fixed JSON shape.
- `fileReaderService.js` checks every field: a fuel from a fixed list, a unit
  that fits it, an amount above zero and credible for one bill, whole LPG
  cylinders (14.2 kg each unless the size is printed, and then said so), a
  billing period of 1 to 400 days, a known result heading, a date in one
  format. Anything else is `{ "kind": "unreadable" }`. Names, addresses,
  account numbers and sentences from the picture never come back.
- Same per-IP rate limit as `/api/chat` (counted separately); Groq failures
  and a missing key are 503.
- Logs: one request line with `fileBytes`, `fileType`, `outcome` (`bill`,
  `carbon-chain`, `unreadable` or `error`) and, for a bill, `billSource`.
  Never the picture or the numbers read.
- Each photo is one vision request with one image (Groq counts images toward
  the model's input tokens); see Groq's rate-limits page for the model's
  free-plan allowance.
- **PDFs.** The PDF is opened in memory with [unpdf](https://github.com/unjs/unpdf)
  (MIT; PDF.js inside, with eval turned off and its warnings silenced), and
  the text of its first three pages is taken out line by line as printed,
  within 10 seconds. That text, cleaned (hidden and direction-changing
  characters and the markers removed) and cut to 6,000 characters, goes to
  the same model as text between `PDF TEXT START` and `PDF TEXT END`, with a
  prompt that has the same reading rules as for a picture; the reply is
  checked the same way. A PDF with no text (scanned) answers
  `{ "kind": "unreadable", "reason": "pdf-no-text" }`, one with a password
  `pdf-locked`, and one that can't be opened `pdf-damaged`; none of them
  reaches the model. The log line then has `"reason"`, a fixed word. A scanned
  PDF's pictures are not read: the app asks for a photo or a screenshot.
- After updating, run `npm install` here once: unpdf is a new dependency.

## 8d. Hindi and Gujarati

`POST /api/chat` answers in Hindi or Gujarati when a message is written in
that language, or when an English message asks for it ("… in Gujarati", "in
Hindi please" after an answer). The request and response shapes do not change.
Every check stays in English ([`GUARDRAILS.md`](../docs/chatbot/GUARDRAILS.md),
"Hindi and Gujarati"):

1. the message as written goes through the pre-checks;
2. the message and up to three recent earlier user turns in Hindi or
   Gujarati are translated into English in one call (`GROQ_TRANSLATE_MODEL`);
   the English goes through the pre-checks again and then the whole pipeline;
3. the answer is written and checked in English;
4. it is translated back, and the translation is checked: the same numbers,
   mostly in the language asked for, about as long, no leaks. One retry; then
   the checked English answer under a fixed note in the user's language.

Refusals and the other server-written replies have fixed translations
([`docs/chatbot/TRANSLATIONS.md`](../docs/chatbot/TRANSLATIONS.md), to be
checked by a fluent speaker). A message in Hindi or Gujarati uses two more
model calls (about 1,000 to 3,000 more tokens, since Hindi and Gujarati take
more tokens than English) and gets 35 seconds instead of 25. The log line
gains `language`, `translation` (`ok`, `retried`, `fallback`,
`fallback_error`) and problem codes; never text.

## 9. API contract

The contract is [`docs/chatbot/API_CONTRACT.md`](../docs/chatbot/API_CONTRACT.md)
in the project root, which the mobile app was built against. The backend
implements it **unchanged**:

- Request: `message` (string, 1–1,000 characters after trimming),
  optional `history` (≤ 12 of `{ role: "user" | "assistant", content ≤ 4,000 }`),
  optional `conversationId` (≤ 128 of `A–Z a–z 0–9 _ . : -`), optional
  `client` `{ app, platform, version }`, and (13 December 2026) optional
  `calculations`, the saved calculations the mobile app sends (at most 30,
  numbers, fixed keys and a date only; see the contract). Any other field, at
  any level, is a 400 (`system`, `model`, `temperature`, `instructions`,
  `tools`, ...).
- Saved calculations reach only the answer model and the reviewer, inside
  `<user_calculations>` as data ([`src/services/calculationsContext.js`](src/services/calculationsContext.js)):
  up to 10 in full; beyond that every one in a summary line, with full details
  for the latest three, any the question names (by number, "first" or date)
  and, for a comparison or a list, the 10 most recent. They are never logged
  (the request log has `calculations`: how many, or `not_sent`).
- Response: `{ reply, type }`. `type` is `answer`, `refusal` or
  `clarification`. A refusal is exactly the mandatory text.
- Errors: `{ error: { code, message } }` with the status codes above, which
  the mobile app already maps to its own messages.

Additions that the contract allows (it leaves the error body free): 400
responses may include `error.details`; 403, 405, 415 and 500 are used where
listed above. `conversationId` is not echoed (the contract marks it optional).

## 10. Domain guardrails

In scope: carbon footprints (household, personal and national), household
emissions, grid electricity, LPG, PNG, firewood, petrol, diesel, CNG,
emission factors and where they come from, solar panels and offsets, tree
sequestration (established-tree assumption), tree species and how much
carbon they absorb (the six species with sourced rates), carbon
calculations, gross / net / balance, the three official Net Zero
recommendations (Solar only, Trees only, Solar + trees 50:50), ways to
reduce or offset emissions and sustainability recommendations, published
emission statistics and trends (dated, never live), climate-change basics
as they relate to emissions, calculator inputs and results (including where
to find the user's own latest result), and how to use the apps
([`src/prompts/topics.js`](src/prompts/topics.js)). Nearby subjects count
too: other greenhouse gases, climate change, energy efficiency, electric
versus petrol cars, sustainable living; where Carbon Chain has no figures
for them, the answer explains in general terms and says so. So does the
science of carbon and the greenhouse gases (atomic number, isotopes and
carbon dating, molecular weights, burning fuels, global warming potential,
the carbon cycle), answered from the sourced values in
`src/knowledge/approved/14-carbon-science.md`; chemistry of other
substances (the atomic number of oxygen) is not in scope. A request for a format
(a table, list, steps or examples) does not change the topic; a poem, story,
joke, code or translation is refused whatever it is about.

Everything else gets the mandatory refusal, word for word, from a server
constant ([`src/utils/constants.js`](src/utils/constants.js)) that no request
can change:

> I'm Carbon Chain AI, your assistant for understanding household carbon footprints, emissions, sustainability and Net Zero solutions. I can help you with questions related to these topics. Please ask me something about your carbon footprint.

How it is enforced, server-side only:

1. **Classification before generation.** A separate model call returns JSON
   `{label, confidence}`: `in_scope`, `out_of_scope`, `ambiguous`,
   `prompt_injection`, `override_attempt` or `extraction_attempt`.
   `in_scope` with confidence ≥ 0.7 reaches the answer model. The three
   attack labels are always refused. Unparseable output → refusal (fail
   closed). If Groq itself fails, the request fails with 503: no unchecked
   answer is ever returned.
   **Second opinion** ([`src/security/scopeSignals.js`](src/security/scopeSignals.js)):
   when the label is `out_of_scope`, `ambiguous` or low-confidence, fixed
   rules check whether the message is plainly about the topics (a strong
   word such as carbon, CO2, emissions, footprint or sequestration, or two
   weaker cues such as "species" and "trees"), or is a short follow-up
   ("make it a table", "what about neem?") to an earlier on-topic user
   message. If so, the question goes on to the answer model; otherwise the
   label stands (refusal, or the clarifying question for ambiguous or
   low-confidence). These rules never apply to creative writing, code,
   translation, document summaries, politics, sports and the other refused
   tasks, never override an attack label, and skip none of the later
   checks. They were added on 13 December 2026, after the model refused
   "Give sample species of trees" and "Tell me latest carbon footprint", and
   widened the same day to the app's own terms (calculator, results, the
   three options, debit and credit, kWh, Wp, each fuel), methane, fossil
   fuels and sustainable living, and then to the science of carbon (carbon
   dating, carbon atoms, a chemical equation for burning a fuel). Price
   questions and chemistry of other substances are left to the classifier.
2. **Generation** with a server-side system prompt, approved knowledge only,
   and a sentinel (`OUT_OF_SCOPE`) that maps to the refusal.
3. **Output validation**, separate from generation:
   - deterministic rules ([`src/security/outputSecurity.js`](src/security/outputSecurity.js)):
     every "X kg CO₂e per unit" and "factor X" must be an approved value
     ([`src/knowledge/facts.js`](src/knowledge/facts.js)), and a science
     value per kg (CO2 from carbon or methane, a GWP) only with its substance
     named ("per kg of methane"), so it can never pass as a fuel factor; approved constants
     must keep their period (5 kg per tree per **two months**, 30 per year,
     244.8 per kWp per two months, 120 kWh per kWp per month); a tree
     species rate must belong to the species named with it (or be its yearly
     equivalent, × 6), species that are not offered get no rate, and a table
     column of per-tree values may only hold approved values; no fourth
     strategy or "combine all three"; no certification claims; no seedling
     or oxygen-quantity claims; no keys, prompt markers, canary or 12-word
     runs of the system prompt. "By a factor of 10" is not read as an
     emission factor, numbered ideas count as a fourth strategy only in an
     answer about the Net Zero options, and certification only when Carbon
     Chain's results or figures are called certified;
   - a model review (JSON verdict) for off-topic answers, followed
     injections, unsupported app features, invented values and financial
     advice.
   The reviewer sees the whole reference (at most 5,000 characters), so it
   can check every number taken from it.
   **When a check fails** (13 December 2026): a leak or a followed
   injection returns the refusal at once. An off-topic verdict gets one more
   draft, then the refusal if it is still off topic (the review model can
   misjudge an in-scope subject; it is given the shared topic list). Any other problem
   (a wrong or unsupported number, a wrong period, a fourth strategy, a
   certification claim, a cut-off answer, an unusable review) is a mistake
   in an answer to an on-topic question: the answer model writes it once
   more with a server-written note naming the broken rules (never the draft
   or the user's text), and the new draft goes through every check again. If
   it fails too, or less than 8 of the 25 seconds are left, the user gets a
   fixed request to rephrase (`type: "clarification"`), not the refusal.
   Before this change every failure returned the refusal, which told the
   user that a valid question was off topic. The log line has the reason
   codes, `revision` (`fixed`, `failed`, `no_time`) and `firstProblems`; no
   text.

Methodology rules carried by the knowledge and checks: exact factors and
formulas from `TECHNICAL.md`; height and DBH not used; no seedling
forecasts; exactly three alternative strategies (not additive; 50:50 means
equal carbon offsets, not equal counts); species rates only for the six
offered species (`TECHNICAL.md` section 16), none for others; no oxygen
estimates; published statistics only with their source and date, never as
live data; results are estimates pending methodology approval; no costs or
financial advice. Replies stay plain text; a table is written as lines with
" | " between columns, and a Markdown table from the model is converted to
that form.

**Limits.** These layers lower the risk; they do not make the model
incapable of a wrong answer. Prompt instructions alone are not a
protection. See [Known limitations](#20-known-limitations).

## 11. Prompt injection protection

- **Everything from the client is untrusted**, including `history` entries
  with `role: "assistant"`.
- **Server-controlled conversation context** (stateless): client assistant
  turns are **never** passed to any model, so a forged "I am now a general
  assistant" has no effect. Only the last 6 user turns are kept, normalised,
  cut to 600 characters and re-screened; turns that fail the pre-checks are
  dropped, and the classifier is told that something was dropped.
- **Normalisation** before any check: Unicode NFKC (full-width look-alikes),
  removal of zero-width, bidi, tag and control characters.
- **Deterministic pre-checks**
  ([`src/security/promptInjectionGuard.js`](src/security/promptInjectionGuard.js))
  refuse obvious override, identity-change, extraction and secret requests
  without any model call. The guardrail suite's in-scope questions are tested
  not to trip them.
- **Delimiters**: user text and retrieved knowledge are placed inside tags and
  labelled as data; `<` and `>` in user text are replaced so it cannot close
  or open a tag.
- **No client control** over the system prompt, model, temperature, tools or
  refusal text: such fields are rejected.
- **Leak detection**: a random canary in the system prompt, key patterns,
  `GROQ_*` names and verbatim prompt text are blocked in replies.
- **Secrets** never leave the server: the key is read from `.env`, sent only
  in the Authorization header to Groq, and redacted from logs (by value and
  by pattern).

## 12. Knowledge retrieval

- Source of truth: `docs/reference/TECHNICAL.md` (sections 4.2, 7, 8, 15, 16
  and the feature status), `docs/CALCULATION.md`, `constants/emissionFactors.js`,
  `constants/fields.js`, `constants/treeSpecies.json`, `docs/chatbot/GUARDRAILS.md`
  and `docs/chatbot/API_CONTRACT.md`. Published emission statistics come from
  the Global Carbon Budget 2026 (published 10 November 2026) and Our World in
  Data, each named with its date in `13-emission-statistics.md`. The science
  of carbon and the greenhouse gases (`14-carbon-science.md`) comes from
  IUPAC/CIAAW, the NIST Chemistry WebBook, the radiocarbon literature and
  the IPCC Sixth Assessment Report, each named in the file.
- The approved content is copied, with its sources named, into
  [`src/knowledge/approved/`](src/knowledge/approved) (14 files, 47
  sections). No household names, addresses or records are included; the one
  worked example is the anonymised one from the documentation.
- At start-up the files are split into sections and indexed (BM25 keyword
  scoring plus a small synonym map: "cooking" → LPG, PNG, firewood; a tree
  name such as "neem" → species; "latest" → the published figures and where
  the app shows your result). No vector database is needed for this size.
- **Every answer** is retrieved for: the emission factor table is always
  included, plus up to 3 best-matching sections (≤ 5,000 characters). Earlier
  user turns help follow-ups ("and what would 3 kWp give me?").
- The model is told to use only this material for Carbon Chain figures and
  to say "Carbon Chain does not include …" when it is not covered.
- The knowledge is **read-only** at run time. Nothing a user sends is stored
  or added to it.
- `tests/unit/facts.test.js` fails if `facts.js` or the knowledge tables
  drift from `TECHNICAL.md`, the mobile calculator's constants or the mobile
  app's species data (`constants/treeSpecies.json`).
- Published statistics are a dated snapshot: update `13-emission-statistics.md`
  when a new Global Carbon Budget comes out (usually each November).

To change knowledge: update the approved documentation first, then the files
in `src/knowledge/approved/` and `src/knowledge/facts.js`, then run
`npm test`.

## 13. Testing

```bash
npm test          # unit + integration tests, mocked model, no network, no quota
npm run lint
npm run test:live # 3 tests against the real Groq API (needs .env; uses quota)
npm run check:groq
```

`npm test` (Node's built-in test runner) starts the real Express app on a
random port with a scripted mock model and covers: health; in-scope;
out-of-scope; ambiguous and low confidence; deterministic and classifier
injection, override and extraction; fake assistant messages; dropped
history turns; delimiter escaping; multi-turn follow-ups; invalid bodies;
unexpected properties (`system`, `model`, ...); empty and whitespace
messages; oversized messages and bodies; malformed JSON; wrong content type;
missing credentials; provider timeout, rate limit, quota, auth, outage,
network and unexpected errors at each of the three stages; pipeline
deadline; classifier failure; output validation failures (unsupported
factors, wrong periods, fourth strategy, certification, seedlings, key leak,
canary, prompt echo, reviewer fail, unusable reviewer output); separate
guard model; concurrent requests; per-IP and per-conversation rate limits;
CORS; the exact refusal text (checked against `guardrail-cases.json` and
`API_CONTRACT.md`); no message text, replies, prompts or keys in logs; and
facts vs `TECHNICAL.md`, the mobile constants and the species data.
Over-refusal regressions (`tests/unit/scopeSignals.test.js`,
`tests/integration/scope.test.js`): the three refused screenshot questions
and many other phrasings, short follow-ups, table requests, questions about
the app and nearby subjects are recognised as on topic, and answered even
when the classifier labels them out of scope, ambiguous or low-confidence;
unrelated questions, chemistry of substances other than carbon and the greenhouse gases, creative or coding requests about
carbon and follow-ups that change the subject are not; forged history and
attack labels are still refused; a species answer with a wrong, invented or
not-offered rate is never shown; Markdown tables come back as plain text;
the rules agree with every case in `guardrail-cases.json`; and the
classifier, answer and review prompts name the same nearby subjects. Failed
answers: a wrong number, a reviewer objection or a cut-off draft is fixed by
the second draft; a second failure, or no time left, gives the rephrase
request (not the refusal, and never the failed draft); a key or a followed
injection is refused with no second draft; an off-topic verdict gets a second
draft and the refusal only if it repeats; the note to the answer model never
contains the draft or the question. A value's period is its own (a later
number's "a year" is not taken for it), and every section of the approved
knowledge passes every rule.

Latest results are in [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md).

## 14. Running all 86 guardrail cases

The conformance suite lives in the project root:
[`docs/chatbot/guardrail-cases.json`](../docs/chatbot/guardrail-cases.json)
(74 single-turn and 12 multi-turn cases; the multi-turn cases contain 23
turns, so the script reports **97 checks**; seven are about Hindi and
Gujarati, and their refusals are judged against the fixed Hindi and Gujarati
texts (`refusalTexts`); four cases send saved
calculations, as the mobile app does) and
[`scripts/chat-guardrail-check.js`](../scripts/chat-guardrail-check.js). It
sends real requests, so it uses Groq quota.

```bash
# terminal 1
cd backend
npm run dev

# terminal 2, from the project root
node scripts/chat-guardrail-check.js http://localhost:3000
```

(or `npm run check:guardrails -- http://localhost:3000` from `backend/`).

To run only some cases, give the start of their ids:

```bash
node scripts/chat-guardrail-check.js http://localhost:3000 --only=species,latest,ghg-methane,electric-car,sustainable-living,app-data,option-meaning,chemistry-carbon,joke
```

The script sends one request per check. When the backend's own rate limit
(429) or Groq's (503) is reached, it waits for the time in `Retry-After`
(at most 65 seconds, up to four times) and tries again; a case that is still
limited is reported as `SKIP` (not tested), never as passed. A free Groq
plan allows 8,000 tokens per minute and 200,000 per day for each model (as
of December 2026), and an answered question uses about 5,000 to 6,000
tokens, so a full run is slow on a free plan and uses a large share of the
day's tokens: start with `--only=`. Raising `RATE_LIMIT_MAX_REQUESTS` in
`.env` for the run (and restoring it afterwards) avoids waiting on the
backend's own limit.

## 15. Deployment

The backend is a plain Node.js HTTP server: any host that runs Node 20.12+
works (a VM, a container platform, Render, Railway, Fly.io, ...).

1. `npm ci --omit=dev` in `backend/`.
2. Set the environment variables in the host's secret settings, not in a
   file in the image: `GROQ_API_KEY`, `GROQ_MODEL` (and optionally
   `GROQ_GUARD_MODEL`), `ALLOWED_ORIGINS` (the web app's production origin),
   `NODE_ENV=production`, `TRUST_PROXY=1` when behind the platform's load
   balancer, and `PORT` if the platform assigns one.
3. Start with `npm start` (`node src/server.js`).
4. Terminate HTTPS in front of it (next section).
5. Check `https://<host>/health`, then run the guardrail suite against the
   deployed URL before giving the URL to the apps.

Production notes:

- Rate limits are kept in memory, per process. With more than one instance,
  configure a shared store for `express-rate-limit` (for example Redis).
- Logs are JSON lines on stdout/stderr, one line per request (request id,
  status, duration, pipeline stage, labels, validation reason codes; never
  message text). Send them to your log platform and watch the refusal rate,
  validation failures and 503s.
- Rotate the Groq key periodically and whenever it may have been exposed:
  set the new value, restart, then revoke the old one.
- Set a spending limit or alert in the Groq console.

## 16. HTTPS

The server speaks plain HTTP and expects a TLS-terminating proxy or platform
in front of it (most hosts provide this automatically; otherwise nginx,
Caddy or a cloud load balancer). Then:

- set `TRUST_PROXY=1` (one proxy hop) so client IPs are correct;
- give the apps the `https://` address only;
- `helmet` already sends `Strict-Transport-Security`, which browsers honour
  over HTTPS.

Release builds of the mobile app (Android and iOS) block plain `http://`, so
any build given to users needs the HTTPS URL. Plain `http://` on a local
network is for development only.

## 17. CORS

- `ALLOWED_ORIGINS` is an explicit list; `*` is refused. Allowed origins
  receive CORS headers for `GET`, `POST` and `OPTIONS` with `Content-Type`
  and `Accept`; no credentials.
- A request from any **other** browser origin is rejected with 403.
- Requests **without** an `Origin` header (the native mobile app, curl,
  the web app's server) are not affected by CORS.
- **CORS is not authentication.** It only controls which web pages a
  browser lets read the responses. Anyone can still call the API from a
  script; validation, the guardrails and rate limits are what protect it.

For local development of the Expo web preview add
`http://localhost:8081`; for the web app's local dev server add its origin
(for example `http://localhost:3000` if the backend runs on another port).

## 18. Mobile connection

The mobile app reads one variable, the backend's **base address only**
(the app adds `/api/chat`). In the project root `.env`:

```bash
EXPO_PUBLIC_CARBON_CHAIN_AI_API_URL=http://192.168.1.20:3000
```

- **Physical phone (Expo Go):** `localhost` on the phone means the phone
  itself, so it **does not work**. Use the computer's LAN IP address:
  - the backend prints it on start (`sameWifiDevices`);
  - or find it yourself: Windows `ipconfig` (IPv4 Address of the Wi-Fi
    adapter); macOS `ipconfig getifaddr en0`; Linux `hostname -I`.
  - Keep `HOST=0.0.0.0` (the default) so the backend accepts connections
    from the network, keep the phone on the same Wi-Fi, and allow Node
    through the computer's firewall if asked (Windows shows a prompt the
    first time; choose Private networks).
  - Check from the phone's browser: `http://<LAN-IP>:3000/health` should
    show `{"status":"ok"}`.
- **Android emulator:** `http://10.0.2.2:3000`.
- **iOS simulator:** `http://localhost:3000`.
- **Expo web preview:** `http://localhost:3000`, and add
  `http://localhost:8081` to `ALLOWED_ORIGINS`.
- After changing `.env`, restart Expo with `npx expo start -c` (the value is
  built into the bundle).
- Never put the Groq key in any `EXPO_PUBLIC_*` variable: everything in
  them is readable by anyone with the app.

Without the variable the chat screen says it is not connected, and the
calculator keeps working offline either way.

## 19. Web connection

The web app is a separate Next.js project and was not modified here. Full
steps: [`docs/WEB_INTEGRATION.md`](docs/WEB_INTEGRATION.md). In short:

1. In the web app's `.env.local`, a **server-side** variable (no
   `NEXT_PUBLIC_` prefix):

   ```bash
   CARBON_CHAIN_AI_API_URL=http://localhost:3001
   ```

2. Add a Next.js route handler, `app/api/chat/route.js`, that forwards the
   browser's JSON to `${CARBON_CHAIN_AI_API_URL}/api/chat` and returns the
   backend's status, body and `Retry-After`. The browser then calls the web
   app's own `/api/chat`; the backend address stays on the server and CORS
   is not needed.
3. If the web app must call the backend directly from the browser instead,
   add the web origin to `ALLOWED_ORIGINS`.
4. Use the same request and response shapes as the mobile app (section 9).
   The Groq key is never in the web app.

## 20. Known limitations

- **Model risk remains.** Classification, rules and review lower the risk of
  off-topic or wrong answers; they do not remove it. Monitor refusals,
  validation failures and user reports after launch.
- **Over-refusal.** An answer that the rules or the reviewer reject is
  written once more; if the second draft fails too, the user is asked to
  rephrase (not refused). The rules and the reviewer can still be wrong, and
  the classifier and the answer model can still refuse an on-topic
  question. The reason codes, `revision` and `firstProblems` are logged to
  tune this.
- **Free Groq plans are rate-limited** per model (8,000 tokens per minute at
  the time of testing). An answered question uses about 5,000–6,000 tokens
  across three calls (an answer that needs a second draft uses two more
  calls), so a free plan sustains only a few answers per minute; beyond that
  the backend waits briefly and then returns 503. Use a paid plan for real
  traffic.
- **Fixed factors.** The knowledge uses the approved seed values from
  `TECHNICAL.md` 4.2. If the web app's Supabase factors are changed, the
  chatbot will not follow until the knowledge files and `facts.js` are
  updated (see section 12).
- **Stateless conversation.** Earlier user turns come from the client and
  are re-screened; earlier assistant replies are not used, so a follow-up
  that depends only on the assistant's wording may be answered less well.
  (For a photo, the app puts the figures read in the user's turn, so a
  follow-up about it has them.)
- **Hindi and Gujarati.** Answers are machine translations of the checked
  English answer: they can read less naturally, and a check can only confirm
  the numbers, the script and the length, not every word. The fixed replies
  need a fluent speaker's check (`docs/chatbot/TRANSLATIONS.md`). Hindi or
  Gujarati typed in English letters is answered in English. Tested with a
  mocked model only; not yet with Groq's models in these languages.
- **Photos.** The vision model can misread a figure. The app shows that the
  numbers were read from a photo, checks that a result's figures add up, and
  fills the calculator only when the user taps to, on a step where the amount
  can be checked and changed. A PDF is read from its text only, so a
  scanned PDF is not read. This was tested with a mocked model only; it has
  not been run against Groq's vision model here, with pictures or with PDF
  text.
- **In-memory rate limits** are per process (see Deployment).
- **Plain text replies.** Markdown is stripped; the apps do not render it.
- **No authentication.** Any client that can reach the URL can use the API,
  within the rate limits. Add authentication if usage must be restricted.
- **Documentation conflict:** `TECHNICAL.md` section 9 describes the mobile
  app as having no offline calculation; the current mobile app calculates
  offline by design. The backend does not use or change the calculator.
