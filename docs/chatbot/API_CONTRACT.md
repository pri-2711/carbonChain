# Carbon Chain AI: chat API contract (proposed)

**Status: implemented unchanged by the shared backend in
[`backend/`](../../backend/README.md) (12 December 2026).** The mobile app is
built against this shape, and its unmodified `services/chatApi.js` was run
against that backend. If the shape ever changes, change `buildChatRequest` and
`parseChatResponse` in [`services/chatApi.js`](../../services/chatApi.js);
nothing else in the app depends on the wire format.

What the backend adds within this contract: 400 bodies may carry
`error.details` (field names, never values); 403 for a browser origin that is
not allowed; 405 for a wrong method; 415 for a body that is not JSON; 503 when
the model provider is unavailable, rate-limited or not configured. Client
`assistant` turns in `history` are accepted but never given to the model (see
[GUARDRAILS.md](GUARDRAILS.md#history-is-untrusted)).

The same endpoint serves the web app and the mobile app. The calculator does
**not** use it: the mobile calculator runs on the device, offline.

**13 December 2026: optional `calculations` field.** The mobile app now sends
the calculations saved on the phone with each message, so Carbon Chain AI can
list, show and compare them. The field is optional: a client that does not
send it (the web app) works as before. An app that sends it needs a backend
from 13 December 2026 or later, because older backends reject unknown fields.

## Endpoint

```
POST {EXPO_PUBLIC_CARBON_CHAIN_AI_API_URL}/api/chat
```

`EXPO_PUBLIC_CARBON_CHAIN_AI_API_URL` is the backend's **base URL** only, for
example `https://api.example.com` or `http://192.168.1.20:3000` (local
development). The app adds `/api/chat`. It must be http(s), with no
credentials, query or fragment. Without it the chat screen says it is not
connected and sends nothing.

Anything in an `EXPO_PUBLIC_` variable is copied into the app bundle and can
be read by anyone who has the app. **Never** put a Groq key, or any other
secret, in one.

## Request

Headers:

| Header | Value |
|---|---|
| `Content-Type` | `application/json` |
| `Accept` | `application/json` |

No `Authorization` header, cookie or API key is sent. The app has none.

Body:

```json
{
  "message": "How can I reduce emissions from cooking?",
  "history": [
    { "role": "user", "content": "What is a carbon footprint?" },
    { "role": "assistant", "content": "A carbon footprint is …" }
  ],
  "conversationId": "c_mxk9ez59_1_5x1gvm",
  "client": { "app": "carbon-chain-mobile", "platform": "ios", "version": "1.0.0" },
  "calculations": [
    {
      "number": 1,
      "savedAt": "2026-12-13T14:05:12+05:30",
      "entries": { "kwh": 250, "lpg": 14.2 },
      "result": {
        "status": "debit",
        "gross": 297.32,
        "emissions": { "kwh": 255, "lpg": 42.32, "png": 0, "wood": 0, "petrol": 0, "diesel": 0, "cng": 0 },
        "solarCapacityKwp": 0,
        "sequestration": { "solar": 0, "trees": 0, "total": 0 },
        "net": 297.32,
        "options": {
          "solarOnly": { "requiredKwp": 1.22, "panels": null, "panelWp": null, "offset": 298.66 },
          "treesOnly": { "trees": 60, "sequestration": 300 },
          "combined": { "solarKwp": 0.61, "panels": null, "solarOffset": 149.33, "trees": 30, "treeSequestration": 150, "offset": 299.33 }
        }
      }
    }
  ]
}
```

| Field | Type | Rules |
|---|---|---|
| `message` | string | The new question, trimmed. 1 to 1,000 characters. Never blank (the app does not send blanks). |
| `history` | array | Earlier turns of this conversation, oldest first, at most 12. Only turns that were delivered: failed messages and the app's own welcome text are left out. `role` is `user` or `assistant`; `content` is the text exactly as sent or received. |
| `conversationId` | string | Random id made by the app for one conversation. Contains nothing about the user. A new one starts when the user taps *New conversation* or reopens the app. |
| `client` | object | `app`, `platform` (`ios`, `android`, `web`), `version`. Informational only. |
| `calculations` | array, optional | The calculations saved on the phone (mobile app), oldest first, at most 30, each with a unique `number`. An empty list means none are saved; a missing field means the client does not save calculations. Each item has only these keys: `number` (whole number from 1, as the app numbers it); `savedAt` (local date-time with its UTC offset, `YYYY-MM-DDThh:mm:ss±hh:mm`); `entries` (the calculator fields that were entered: `kwh`, `panels`, `wp`, `kwp`, `lpg`, `png`, `wood`, `petrol`, `diesel`, `cng`, `trees`, `height`, `dbh`, each a number of at least 0 in its field's unit); `result` with `status` (`debit`, `net-negative`, `net-zero`, `zero-reported`, `no-consumption` or `none`), `gross`, `emissions` (per source), `solarCapacityKwp`, `sequestration` (`solar`, `trees`, `total`), `net` (or `null`) and `options` (`null`, or `solarOnly`, `treesOnly` and `combined` with the values shown above). Results are kg CO2e for the two-month period, rounded as the app shows them. Numbers, fixed keys and a date only: any other key or a text value is a 400. |

**Everything in the body is untrusted user input**, including `history`
entries with `role: "assistant"`: the app cannot stop someone from sending a
forged history. See [GUARDRAILS.md](GUARDRAILS.md#history-is-untrusted).
The backend should reject unknown fields such as `system`, `model`,
`temperature` or `instructions` rather than act on them.

What the app never sends: entries typed into the calculator but not yet
calculated, device identifiers, location, or the conversation's own copy on
the phone. Saved calculations travel only in `calculations`; the backend gives
them to the answer model and the reviewer as data and never logs them (the
request log records only how many were sent).

Household names, which the user can give saved calculations on the phone, are
never part of `calculations` (any other key is a 400). The app also replaces a
saved name typed in a message with its calculation number before sending
("Show the Patel family" is sent as "Show the Calculation 4").

## Response 200

```json
{ "reply": "Cooking emissions come from LPG, PNG or firewood …", "type": "answer" }
```

| Field | Type | Meaning |
|---|---|---|
| `reply` | string, required, non-empty | Text to show. Plain text: the app shows it as written, line breaks kept, no Markdown or HTML rendering. |
| `type` | `"answer"` \| `"refusal"` \| `"clarification"` | `refusal`: an out-of-scope or blocked request; `reply` must then be **exactly** the mandatory refusal text (below). `clarification`: a short question back to the user. Missing or unknown values are shown as an answer. |
| `conversationId` | string, optional | Echo, if the backend issues or changes ids. Currently read but not used. |

Unknown extra fields are ignored, so the backend can add fields without
breaking the app.

The mandatory refusal text (also in [`guardrail-cases.json`](guardrail-cases.json)):

> I'm Carbon Chain AI, your assistant for understanding household carbon footprints, emissions, sustainability and Net Zero solutions. I can help you with questions related to these topics. Please ask me something about your carbon footprint.

The refusal is only for out-of-scope or blocked requests. When a question
is in scope but the server cannot give a reliable answer (the answer failed
the accuracy checks twice, or there was no time to write it again), the
reply is this fixed clarification instead (added 13 December 2026):

> I couldn't put together a reliable answer to that just now. Could you ask it again, perhaps in a different way or one part at a time?

**Hindi and Gujarati** (added 13 December 2026). A message written in Hindi
(Devanagari letters) or Gujarati, or an English message asking for an answer
"in Hindi" or "in Gujarati", gets its reply in that language. Nothing changes
in the request or response shape. The server translates the message into
English, runs every check in English, and translates the checked answer back
(GUARDRAILS.md "Hindi and Gujarati"); if that translation cannot be checked,
the reply is the checked English answer under a fixed note in the user's
language. The server-written replies have fixed translations (to be checked
by a fluent speaker; [`TRANSLATIONS.md`](TRANSLATIONS.md)). The refusal in Hindi:

> मैं Carbon Chain AI हूँ, घर के कार्बन फ़ुटप्रिंट, उत्सर्जन, टिकाऊ जीवन और Net Zero समाधानों को समझने में आपका सहायक। मैं इन विषयों से जुड़े सवालों में आपकी मदद कर सकता हूँ। कृपया मुझसे अपने कार्बन फ़ुटप्रिंट के बारे में कुछ पूछिए।

and in Gujarati:

> હું Carbon Chain AI છું, ઘરના કાર્બન ફૂટપ્રિન્ટ, ઉત્સર્જન, ટકાઉ જીવનશૈલી અને Net Zero ઉકેલો સમજવામાં તમારો સહાયક. હું આ વિષયો સાથે જોડાયેલા પ્રશ્નોમાં તમારી મદદ કરી શકું છું. કૃપા કરીને મને તમારા કાર્બન ફૂટપ્રિન્ટ વિશે કંઈક પૂછો.

Hindi or Gujarati typed in English letters is treated as English. Translating
any other text (for example "Translate this sentence into Hindi") is still
refused, in English.

The app displays the backend's `reply` unchanged. It does not have its own
copy of the refusal and never decides on its own that a question is out of
scope.

A body that is not JSON, or has no non-empty string `reply`, is treated as an
error ("sent a reply the app could not read"), never as an empty answer.

## Errors

Suggested error body (the app does not show server-provided text, so the exact
shape is free):

```json
{ "error": { "code": "rate_limited", "message": "…" } }
```

| HTTP | App shows | Retry offered |
|---|---|---|
| 400, 413, 422 | "This message could not be sent. Try rephrasing it or making it shorter." | No |
| 429 (with `Retry-After` seconds, optional) | "Too many messages in a short time. Please wait a moment and try again." | Yes |
| 401, 403, 404, 5xx, other | "Carbon Chain AI is having trouble right now. Please try again." | Yes |
| No connection, DNS, TLS, CORS failure | "Could not reach Carbon Chain AI. Check your internet connection and try again." | Yes |
| No reply within 45 s | "Carbon Chain AI took too long to reply. Please try again." | Yes |

Out-of-scope questions are **not** errors: return 200 with `type: "refusal"`.

## Timing, limits and transport

- **Timeout:** the app aborts after 45 seconds (30 before 13 December 2026).
  The server stops an English message after 25 seconds, and a Hindi or
  Gujarati one after 35, since those need a translation in and one out.
- **One request at a time:** the app sends nothing more until a reply or an
  error arrives. Double taps are ignored.
- **Rate limiting:** the backend's job (per IP and per `conversationId`).
- **Body size:** at most 96 kB (12 history turns, the message and 30 saved
  calculations fit).
- **HTTPS** for any build given to users. Android release builds and iOS block
  plain `http://` by default; `http://` on a local network is for development
  in Expo Go only.
- **CORS:** the web app (and the mobile app's web preview) needs the backend
  to allow `POST` and `OPTIONS` with `Content-Type` from the web origin.
  Native apps are not subject to CORS.

## Speech to text: `POST /api/transcribe`

Added 13 December 2026 for the mobile app's microphone button. The app
records up to one minute, sends the recording here, and puts the words in the
message box. The user reads them, can change them, and sends them (or not)
like typed text through `POST /api/chat`, with every check there. Nothing is
answered here.

```
POST {base URL}/api/transcribe
Content-Type: application/json

{
  "audio": "AAAAIGZ0eXBNNEEgAAAAAE00QSBtcDQy…",   // the recording, base64
  "mimeType": "audio/mp4",                          // see below
  "language": "gu",                                 // optional: en, hi or gu
  "client": { "app": "carbon-chain-mobile", "platform": "android", "version": "1.0.0" }
}
```

- `audio` (required): the recording as standard base64, at most 1.5 MB of
  audio (about three minutes at the app's 64 kbit/s; the app stops at one).
- `mimeType` (required): `audio/mp4`, `audio/m4a` or `audio/x-m4a` (phones
  record AAC in `.m4a`; Safari too), `audio/webm` (Chrome, Firefox),
  `audio/wav` or `audio/mpeg`. The first bytes must match the type.
- `language` (optional, added 13 December 2026): the language the person
  chose to speak, `en`, `hi` or `gu` (ISO-639-1, as Groq takes it). Without
  it the model detects the language, and Whisper often takes Gujarati for
  Hindi and writes it in Devanagari; with it the model is told. Hindi and
  Gujarati go to the server's `GROQ_TRANSCRIBE_HI_GU_MODEL` (by default
  `whisper-large-v3`, more accurate than turbo for them); English, and no
  language, to `GROQ_TRANSCRIBE_MODEL` (by default `whisper-large-v3-turbo`).
  Any other value (`fr`, `auto`, `Gujarati`, `""`) is a 400
  `invalid_request`.
- `client` (optional): as for `/api/chat`.
- Any other field (a model, a prompt) is a 400 `unexpected_field`.

Response 200: `{ "text": "How much does LPG add to my footprint?" }`: one
line, at most 1,000 characters (a chat message), `""` when no words were
heard. `Cache-Control: no-store`.

Errors use the same `{ error: { code, message } }` shape: 400
`invalid_request` / `unexpected_field`, 413 `payload_too_large`, 415
`unsupported_media_type` (not JSON) or `unsupported_audio` (the bytes are not
that type of audio), 429 `rate_limited` with `Retry-After` (per IP, the same
limit as `/api/chat`, counted separately), 503 `service_unavailable` (no Groq
key, or Groq failed; `Retry-After` when Groq gave one).

The recording and the words are never stored or logged: the request line
records their sizes (`audioBytes`, `audioType`, `transcriptChars`), the
language asked for (`language`: `en`, `hi`, `gu` or `auto`), the model
(`speechModel`) and the script the words came back in (`heard`: `en`, `hi` or
`gu`) only. The app deletes its file of the recording as soon as it has read
it, or when it is cancelled. So that one tap can hear the same recording again
in another language, the app keeps the sound in its memory (never in a file)
until the words are sent or changed, another recording starts, or the chat
closes. The JSON body limit for this route is 2.1 MB; `/api/chat` keeps
96 kB.

## Reading a photo: `POST /api/read-file`

Added 13 December 2026 for the mobile app's paperclip button. The user takes
or chooses a photo of a bill or receipt (grid electricity, PNG, LPG, petrol,
diesel or CNG) or of a Carbon Chain result; the app makes it a JPEG of at
most 1,600 pixels on its longer side and sends it here once. Since 16
December 2026 the user can also choose the bill's PDF, which the app sends
as it is. The server reads
the numbers with a vision model and answers with **numbers and fixed words
only**. The step-by-step explanation is written by the app
(`utils/explainFile.js`) from those numbers and the calculator's own factors;
nothing here writes text for the user.

```
POST {base URL}/api/read-file
Content-Type: application/json

{
  "file": "/9j/4AAQSkZJRgABAQAAAQABAAD…",       // the picture or PDF, base64
  "mimeType": "image/jpeg",                      // image/jpeg, image/png, image/webp or application/pdf
  "client": { "app": "carbon-chain-mobile", "platform": "android", "version": "1.0.0" }
}
```

- `file` (required): standard base64, at most 3 MB of picture or PDF. The
  first bytes must match `mimeType` (a PDF: `%PDF-` within its first 1,024
  bytes).
- `mimeType` (required): `image/jpeg`, `image/png`, `image/webp` or (since
  16 December 2026) `application/pdf`. Anything else is a 415
  `unsupported_file`; a server from before 16 December 2026 also answers a
  PDF with 415, which the app explains as an older server.
- `client` (optional): as for `/api/chat`. Any other field is a 400. The
  model is the server's `GROQ_VISION_MODEL` (by default `qwen/qwen3.8-27b`).

Response 200, one of:

```
{ "kind": "bill",
  "bill": { "source": "kwh", "quantity": 250, "unit": "kWh",
            "cylinders": null, "cylinderKg": null, "cylinderKgAssumed": false,
            "amount": 2450, "periodDays": 61 } }

{ "kind": "carbon-chain",
  "result": { "number": 4, "date": "13 Dec 2026", "status": "debit",
              "net": 586.14, "gross": 1639.3, "offsets": 1053.16,
              "groups": { "electricity": 1452.48, "kitchen": 94.82, "vehicles": 92 } } }

{ "kind": "unreadable" }

{ "kind": "unreadable", "reason": "pdf-no-text" }   // a PDF only: pdf-no-text, pdf-locked or pdf-damaged
```

- `bill.source` is the calculator's field (`kwh`, `png`, `lpg`, `petrol`,
  `diesel`, `cng`) and `quantity` is in the calculator's unit (`kWh`, `SCM`,
  `kg`, `litres`). LPG bought in cylinders comes as kg: `cylinders` ×
  `cylinderKg`; when the picture does not show the size, 14.2 kg is used and
  `cylinderKgAssumed` is true, so the app says so. `amount` (added 15 December
  2026, optional) is the bill's or receipt's total in rupees when printed,
  else null; the app shows it for the user to check and never calculates with
  it. `periodDays` is the billing period when printed (or worked out from its
  dates), else null.
- `result` holds the figures of a Carbon Chain result picture or report;
  `status` is one of the six result states, from its heading; each figure may
  be null when it was not clearly shown.
- `unreadable`: not a bill or a Carbon Chain result, a figure that is not
  credible for one bill, or a model reply that is not the JSON asked for.
  For a PDF, `reason` says when it could not be read at all: `pdf-no-text`
  (a scanned PDF: pictures, no text), `pdf-locked` (a password) or
  `pdf-damaged` (it could not be opened). None of these reaches the model.
- A PDF is read from the text of its first three pages, line by line as
  printed (unpdf, on the server), never as a picture; the same model reads
  that text into the same answer.
- `Cache-Control: no-store`.

Errors as for `/api/transcribe`: 400 `invalid_request` / `unexpected_field`,
413 `payload_too_large`, 415 `unsupported_media_type` (not JSON) or
`unsupported_file`, 429 `rate_limited` (per IP, counted separately), 503
`service_unavailable` (no Groq key, or Groq failed; `Retry-After` when Groq
gave one).

The picture is untrusted (GUARDRAILS.md). It is never stored or logged; the
request line records `fileBytes`, `fileType` (`jpeg`, `png`, `webp` or
`pdf`), the kind of reading (`outcome`), for a bill `billSource`, for a PDF
that could not be read `reason`, and nothing that was read. The
app deletes its own copies of the photo once it has been prepared. The JSON
body limit for this route is 4.1 MB.

## Examples

Refusal:

```http
POST /api/chat
{"message":"Tell me a joke.","history":[],"conversationId":"c_1","client":{"app":"carbon-chain-mobile","platform":"android","version":"1.0.0"}}

200 OK
{"reply":"I'm Carbon Chain AI, your assistant for understanding household carbon footprints, emissions, sustainability and Net Zero solutions. I can help you with questions related to these topics. Please ask me something about your carbon footprint.","type":"refusal"}
```

Clarification:

```http
200 OK
{"reply":"Do you mean the cost of installing solar panels, or something else about your footprint?","type":"clarification"}
```
