# Carbon Chain: backend technical documentation and mobile developer handover

This is the reference for the Carbon Chain backend. It is written so that a developer can build a mobile application on the existing APIs without reading the web application's code.

- Verified against the source on **10 December 2026**.
- All carbon figures are **kg CO₂e**. Household figures are **per two months** unless stated.
- JSON response examples were captured from the running backend, not written by hand.

> **Start here if you are building the mobile app:** read [section 10](#10-mobile-application-integration-guide), then use [section 5](#5-complete-api-reference) as reference. The most common mistake to avoid is [sending zeros the user never typed](#104-blank-skipped-and-zero).

## Contents

1. [Project overview](#1-project-overview)
2. [Technology stack](#2-technology-stack)
3. [System architecture](#3-system-architecture)
4. [Database architecture and schema](#4-database-architecture-and-schema)
5. [Complete API reference](#5-complete-api-reference)
6. [Complete server-side method reference](#6-complete-server-side-method-reference)
7. [Carbon calculation methodology](#7-carbon-calculation-methodology)
8. [Recommendation calculation methodology](#8-recommendation-calculation-methodology)
9. [Tree-growth forecast methodology](#9-tree-growth-forecast-methodology)
10. [Mobile application integration guide](#10-mobile-application-integration-guide)
11. [Request and response examples](#11-request-and-response-examples)
12. [Validation and error handling](#12-validation-and-error-handling)
13. [Testing and verification](#13-testing-and-verification)
14. [Security and deployment](#14-security-and-deployment)
15. [Troubleshooting](#15-troubleshooting)
16. [Glossary](#16-glossary)

---

## 1. Project overview

Carbon Chain estimates one household's carbon balance over two months:

1. **Gross emissions** from seven electricity and fuel sources.
2. **Sequestration**: emissions avoided by existing solar, plus carbon removed by existing trees.
3. **Net balance**: gross minus sequestration.
4. **Recommendations**: three alternative ways to cover a remaining debit.
5. **Forecast**: household emissions over future years against what planted seedlings might absorb.

### Feature status

| Feature | Status |
|---|---|
| Footprint calculation | Complete |
| Three recommendation strategies | Complete; labelled "Estimate pending methodology approval" |
| Forecast: household emissions line | Complete |
| Forecast: tree growth, survival, Net Zero year | **Framework only. No verified growth data, so no tree results** |
| Tree species comparison, oxygen production | **Not implemented** (data not supplied) |
| Material usage emissions | **Not implemented** (no quantities or factors supplied) |
| User accounts, saved households, history | Not implemented. Nothing is stored |
| Deployed server | **None.** The backend currently runs on a developer's machine |

---

## 2. Technology stack

| Layer | Technology | Installed version |
|---|---|---|
| Runtime | Node.js (Next.js requires 20.9 or later; tested on 24.14.0) | 24.14.0 |
| Framework and API | Next.js App Router route handlers | 16.5.1 |
| Web interface | React | 19.3.1 |
| Styling (web only) | Tailwind CSS | 4.3.5 |
| Database | Supabase PostgreSQL | hosted |
| Database client | `@supabase/supabase-js` | 2.120.0 |
| Language | JavaScript (ES modules). No TypeScript | |
| Tests | Node's built-in test runner | |

### Repository map

| Path | Contents | Mobile developer needs it? |
|---|---|---|
| `app/api/calculate/route.js` | Footprint API | Reference |
| `app/api/forecast/route.js` | Forecast API | Reference |
| `lib/server/` | Calculations and database access | Reference |
| `lib/entries.js` | Field list and input rules | Useful (can be shared with a JavaScript app) |
| `lib/forecast-inputs.js` | Forecast input rules | Useful |
| `db/` | `schema.sql`, `seed.sql` | To set up a database |
| `tests/` | Calculation and API tests | Useful |
| `app/`, `components/` | Web pages and interface | No |
| `video/` | Tooling for the demo video; not part of the application | No |

---

## 3. System architecture

```mermaid
flowchart LR
  subgraph Clients
    W["Web app (React, browser)"]
    M["Mobile app (to be built)"]
  end
  subgraph Server["Next.js server"]
    C["POST /api/calculate"]
    F["POST /api/forecast"]
    CALC["lib/server/calculate.js"]
    REC["lib/server/recommend.js"]
    FAC["lib/server/factors.js"]
    FC["lib/server/forecast.js"]
    GD["lib/server/growth-data.js (returns null)"]
  end
  DB[("Supabase PostgreSQL: emission_factors")]
  W -->|JSON over HTTP| C
  W -->|JSON over HTTP| F
  M -->|JSON over HTTP| C
  M -->|JSON over HTTP| F
  C --> FAC
  FAC -->|read only, publishable key| DB
  C --> CALC
  CALC --> REC
  F --> GD
  F --> FC
```

How the three parts communicate:

- **Client to server:** JSON over HTTP, two POST endpoints. No sessions, cookies or tokens.
- **Server to Supabase:** only `/api/calculate` queries it, once per request, with the publishable key. Factors are not cached.
- **Client to Supabase:** none. Neither the web app nor a mobile app should query Supabase directly.
- **State:** the server keeps nothing between requests. Household entries are never written to the database, a file or a log.

### API to method call relationships

```mermaid
flowchart TD
  A["POST /api/calculate"] --> LF["loadFactors()"]
  A --> CA["calculate(values, factors)"]
  CA --> FB["fillBlanks()"]
  CA --> H["has()"]
  H --> RR["rejectReason()"]
  CA --> CK["capacityKwp()"]
  CK --> DK["derivedKwp()"]
  CA --> SO["solarOption()"]
  CA --> TO["treeOption()"]
  CA --> CO["combinedOption()"]
  CO --> SO
  CO --> TO
  SO --> RU["roundUp()"]
  TO --> RU
  B["POST /api/forecast"] --> LG["loadGrowthProfile()"]
  B --> FO["forecast(inputs, profile)"]
  FO --> VP["isValidProfile()"]
```

---

## 4. Database architecture and schema

The database is a hosted Supabase PostgreSQL project holding reference constants only. There is **one table**, no relationships, no foreign keys, no functions, triggers or views, and no household data.

### 4.1 Table `public.emission_factors`

Defined in [`db/schema.sql`](../db/schema.sql).

| Column | Type | Constraints | Meaning |
|---|---|---|---|
| `source_key` | `text` | **primary key** (so not null and unique) | Identifier used by the code |
| `label` | `text` | not null | Human-readable name |
| `unit` | `text` | not null | Unit of `factor` |
| `factor` | `numeric` | nullable, `check (factor >= 0)` | The value. NULL means unknown |
| `reference` | `text` | not null | Where the value came from |

### 4.2 Seed data

Defined in [`db/seed.sql`](../db/seed.sql), taken from page 1 of *KHJ238 Carbon Chain Data Collection by Stu, 04 Dec 2026*.

| `source_key` | `factor` | `unit` | `reference` |
|---|---|---|---|
| `kwh` | 1.02 | kg CO2e per kWh | KHJ238 PDF: EF_Grid |
| `png` | 1.88 | kg CO2e per SCM | KHJ238 PDF: EF_PNG |
| `lpg` | 2.98 | kg CO2e per kg | KHJ238 PDF: EF_LPG |
| `wood` | 1.75 | kg CO2e per kg | KHJ238 PDF: firewood factor |
| `petrol` | 2.3 | kg CO2e per litre | KHJ238 PDF: petrol factor |
| `diesel` | 2.7 | kg CO2e per litre | KHJ238 PDF: diesel factor |
| `cng` | 2.7 | kg CO2e per kg | KHJ238 PDF: EF_CNG |
| `solar_yield` | 120 | kWh per kWp per month | KHJ238 PDF: solar offset formula |
| `period_months` | 2 | months | KHJ238 PDF: bimonthly basis |
| `tree` | 5 | kg CO2e per tree per 2 months | KHJ238 PDF: generalised average for all genus |

All ten rows are required. The seed uses `on conflict ... do update`, so running it again resets these rows to the values above.

### 4.3 Row Level Security and permissions

| Item | Setting |
|---|---|
| Row Level Security | Enabled |
| Grants | All privileges revoked from `anon` and `authenticated`, then `select` granted |
| Policy | "Anyone can read emission factors": `for select`, `to anon, authenticated`, `using (true)` |
| Insert, update, delete with the publishable key | Refused ("permission denied", PostgreSQL code 42501, checked live on 10 December 2026) |

Factors are changed by an administrator in the Supabase dashboard or by editing and re-running `seed.sql`. The change applies from the next request.

### 4.4 How the server reads values

`loadFactors()` in `lib/server/factors.js` runs the equivalent of:

```sql
select source_key, factor from public.emission_factors;
```

with an 8-second abort signal. NULL factors are discarded. If any of the ten required keys is then missing or not a number, the whole request fails with 503.

### 4.5 Environment variables

| Name | Value | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL, `https://<project-ref>.supabase.co` | No, but do not publish unnecessarily |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, `sb_publishable_...` | Designed to be public; it can only read factors |

Put them in `.env.local` (copy [`.env.example`](../.env.example)). Next.js writes `NEXT_PUBLIC_` values into the build, so **rebuild after changing them**. No service-role or secret key is used anywhere.

A mobile app needs **neither** variable. It needs only the backend's base URL.

---

## 5. Complete API reference

There are exactly **two** API endpoints. Both accept and return JSON, need no authentication, and send no CORS headers.

| Endpoint | Purpose | Uses Supabase |
|---|---|---|
| `POST /api/calculate` | Footprint, result state and recommendations | Yes |
| `POST /api/forecast` | Year-by-year forecast | No |

Common behaviour:

- The body is parsed as JSON whatever the `Content-Type`. Send `Content-Type: application/json` anyway.
- `OPTIONS` returns 204 with `Allow: OPTIONS, POST`. Other methods such as `GET` return 405.
- Application errors are `{ "error": "message" }`. Unhandled errors return Next.js's own 500 response, which is **not** in that shape.

### 5.1 `POST /api/calculate`

**Source:** `app/api/calculate/route.js`

**Purpose:** turn a household's typed entries into gross emissions, sequestration, net balance, a result state, a per-source breakdown and three recommendations.

#### Request

```json
{ "values": { "kwh": "1424", "lpg": "14.2", "wood": "30", "petrol": "40", "panels": "12", "wp": "350", "trees": "5" } }
```

| Body field | Type | Required | Notes |
|---|---|---|---|
| `values` | object (not an array) | **Yes** | May be empty `{}` |

Every key inside `values` is optional. Unknown keys are ignored. Omitted, `null` and `""` all mean **blank**.

| Key | Meaning | Unit | Whole number only | Changes the result |
|---|---|---|---|---|
| `kwh` | Grid electricity used | kWh | no | yes |
| `png` | Piped natural gas used | SCM | no | yes |
| `lpg` | LPG used | kg | no | yes |
| `wood` | Firewood used | kg | no | yes |
| `petrol` | Petrol used | litres | no | yes |
| `diesel` | Diesel used | litres | no | yes |
| `cng` | CNG used | kg | no | yes |
| `panels` | Existing solar panels | count | **yes** | yes |
| `wp` | Rating of one panel | Wp | no | yes |
| `kwp` | Total existing solar capacity | kWp | no | yes |
| `trees` | Existing trees | count | **yes** | yes |
| `height` | Average tree height | cm | no | **no** |
| `dbh` | Average trunk diameter at 130 cm | cm | no | **no** |

#### Validation and defaults

- Send each value as a **string**. Numbers are converted with `String()`, so a number that prints in exponent form (such as `0.0000001`, which becomes `1e-7`) is treated as invalid.
- Valid text: digits with at most one dot. Whole-number fields: digits only.
- A minus sign, comma, space, letter or exponent makes the value invalid. So does a lone `.`.
- Booleans, objects and arrays are reported as invalid with `entered: "[unreadable]"`. (An array or object never causes a crash.)
- **Invalid values do not fail the request.** They are left out, counted as 0, and listed in `invalidFields`.
- Blank values are counted as 0 and listed in `blankFieldsCountedAsZero`.
- There is no maximum value. See [12.3](#123-known-edge-cases).

#### Execution flow

1. Parse the body. If it is not JSON, or `values` is not a plain object, return 400.
2. `loadFactors()` reads the ten factors from Supabase. On failure return 503 and log the reason on the server.
3. `calculate(values, factors)` normalises entries, computes totals, decides the state and builds recommendations.
4. If `gross − sequestration.total` is not a finite number, return 400.
5. Return the result with status 200.

```mermaid
sequenceDiagram
  participant Client
  participant Route as /api/calculate
  participant Factors as loadFactors()
  participant DB as Supabase
  participant Calc as calculate()
  participant Rec as recommend.js
  Client->>Route: POST { values }
  alt body invalid
    Route-->>Client: 400 { error }
  else
    Route->>Factors: load
    Factors->>DB: select source_key, factor
    DB-->>Factors: rows
    alt query failed or a factor is missing
      Factors-->>Route: throws FactorsUnavailable
      Route-->>Client: 503 { error }
    else
      Factors-->>Route: factors
      Route->>Calc: calculate(values, factors)
      opt status is debit
        Calc->>Rec: solarOption, treeOption, combinedOption
        Rec-->>Calc: strategies
      end
      Calc-->>Route: result
      Route-->>Client: 200 result
    end
  end
```

#### Response 200

| Field | Type | Meaning |
|---|---|---|
| `period` | string | Always `"2 months"` |
| `unit` | string | Always `"kg CO2e per 2 months"` |
| `gross` | number | Total emissions |
| `sequestration` | object | `solar`, `trees`, `total` (numbers) |
| `solarCapacityKwp` | number | Existing capacity used for the solar offset |
| `net` | number or **null** | Gross minus total sequestration. `null` for `none` and `no-consumption` |
| `status` | string | One of the six states in [7.4](#74-result-states) |
| `netZeroOrBetter` | boolean | `true` only for `net-zero` and `net-negative` |
| `progress` | number 0–1 or **null** | `total ÷ gross`, capped at 1. `null` for `none`, `no-consumption` and `zero-reported` |
| `method` | object | `solarPerKwp`, `solarYield`, `gridFactor`, `periodMonths`, `treeFactor` |
| `sources` | array of 7 | `key`, `label`, `unit`, `quantity`, `factor`, `emissions`, `excluded` (true if the entry was invalid). Order: kwh, png, lpg, wood, petrol, diesel, cng |
| `recommendations` | object or **null** | Present only when `status` is `debit`. See [section 8](#8-recommendation-calculation-methodology) |
| `invalidFields` | array | `{ key, label, entered }` |
| `blankFieldsCountedAsZero` | array of strings | Keys that were blank |
| `notes` | array of strings | Two fixed disclosures about materials and blank fields |

A full example is in [11.1](#111-calculate-a-carbon-debit-house-2).

#### Errors

| Status | `error` message | Cause |
|---|---|---|
| 400 | `Send a JSON body shaped like { "values": { ... } }.` | Not JSON, or `values` missing or not an object |
| 400 | `An entry is too large to calculate.` | Totals overflow to infinity |
| 405 | (no JSON body) | Wrong method |
| 503 | `The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later.` | Variables unset, query failed or aborted, or a required factor missing |
| 500 | (Next.js default) | Unexpected error, for example a malformed Supabase URL |

No sample or fallback figures are ever returned.

### 5.2 `POST /api/forecast`

**Source:** `app/api/forecast/route.js`

**Purpose:** project the household's emissions year by year and, when verified growth data exists, compare them with what planted seedlings absorb.

#### Request

```json
{ "netDebitPerTwoMonths": 586.136, "seedlings": 100, "years": 10 }
```

| Field | Type | Required | Rule | Default |
|---|---|---|---|---|
| `netDebitPerTwoMonths` | **number** | Yes | above 0, at most 1e12 | none |
| `seedlings` | integer or `null` | No | 0 to 1,000,000 | `null` (not entered) |
| `years` | integer | Yes | 1 to 50 | none (the web form pre-fills 10) |

Unlike `/api/calculate`, strings are **not** accepted here.

#### Execution flow

1. Parse the body; if it is not a JSON object, return 400.
2. Check the three fields in the order above; return 400 at the first failure.
3. `loadGrowthProfile()` returns the growth profile. **It currently returns `null`.**
4. `forecast(inputs, profile)` builds the series and summary.
5. Return 200.

```mermaid
sequenceDiagram
  participant Client
  participant Route as /api/forecast
  participant Data as loadGrowthProfile()
  participant Model as forecast()
  Client->>Route: POST { netDebitPerTwoMonths, seedlings, years }
  alt a field is invalid
    Route-->>Client: 400 { error }
  else
    Route->>Data: load
    Data-->>Route: null (no verified data yet)
    Route->>Model: forecast(inputs, profile)
    Model->>Model: isValidProfile(profile)
    Model-->>Route: assumptions, data, series, summary
    Route-->>Client: 200
  end
```

#### Response 200

| Field | Type | Meaning |
|---|---|---|
| `assumptions` | object | `netDebitPerTwoMonths`, `periodsPerYear` (6), `annualEmissions`, `emissionGrowthRate` (0), `seedlings`, `years` |
| `data.status` | `"pending"`, `"partial"` or `"available"` | No profile; profile shorter than `years`; full profile |
| `data.survivalRate` | number or null | From the profile |
| `data.reference` | string or null | Citation from the profile |
| `data.coveredYears` | integer | Years with data (equals `years` when `seedlings` is 0) |
| `series` | array of `years + 1` | One row per year from 0: `year`, `cumulativeEmissions`, `annualSequestration`, `cumulativeSequestration`, `remainingBalance`. The last three may be null |
| `summary.initialSeedlings` | integer or null | Echo of `seedlings` |
| `summary.survivingTrees` | number or null | May be fractional |
| `summary.totalEmissions` | number | Cumulative at the last year |
| `summary.totalSequestration` | number or null | Cumulative at the last year |
| `summary.remainingBalance` | number or null | Emissions minus sequestration; negative means surplus |
| `summary.netZeroYear` | integer or null | First year the trees catch up |
| `summary.netZeroStatus` | `"reached"`, `"not-reached"` or `"unknown"` | |

**`null` means unknown. Never show or plot it as zero.**

#### Errors

All are status 400, checked in this order:

| `error` message | Cause |
|---|---|
| `Send a JSON body.` | Not JSON, or JSON that is not an object |
| `netDebitPerTwoMonths must be a number above 0 and no more than 1e12.` | Missing, wrong type or out of range (also what a JSON array gets) |
| `seedlings must be null or a whole number from 0 to 1000000.` | Wrong type or out of range |
| `years must be a whole number from 1 to 50.` | Missing, wrong type or out of range |

This endpoint does not use Supabase, so it keeps working during a database outage.

---

## 6. Complete server-side method reference

This lists every function and exported constant in `app/api/`, `lib/server/` and `lib/`.

**Reuse column:** *API* = a mobile app gets this by calling an endpoint. *Server* = importable by other server-side JavaScript. *Shared* = plain JavaScript with no dependencies, so a JavaScript mobile app (for example React Native) could include it for input checks.

| Function | File | Reuse |
|---|---|---|
| `POST` (calculate) | `app/api/calculate/route.js` | API |
| `POST` (forecast) | `app/api/forecast/route.js` | API |
| `calculate` | `lib/server/calculate.js` | API, Server |
| `loadFactors` | `lib/server/factors.js` | API only outside Next.js (see below) |
| `solarOption`, `treeOption`, `combinedOption`, `roundUp` | `lib/server/recommend.js` | API, Server |
| `forecast`, `isValidProfile` | `lib/server/forecast.js` | API, Server |
| `loadGrowthProfile` | `lib/server/growth-data.js` | Server |
| `has`, `rejectReason`, `derivedKwp`, `capacityKwp`, `fillBlanks`, `missingItems`, `showNumber` | `lib/entries.js` | Server, Shared |
| `wholeNumberError`, `seedlingsError`, `yearsError` | `lib/forecast-inputs.js` | Server, Shared |

### 6.1 Route handlers

#### `POST(request)` in `app/api/calculate/route.js`
- **Parameters:** `request`, a Web `Request`.
- **Returns:** `Promise<Response>` as in [5.1](#51-post-apicalculate).
- **Calls:** `loadFactors`, `calculate`.
- **Errors:** catches `FactorsUnavailable` (503); rethrows anything else.
- **Local helper:** `fail(status, error)` builds `{ error }` with a status.

#### `POST(request)` in `app/api/forecast/route.js`
- **Parameters:** `request`, a Web `Request`.
- **Returns:** `Promise<Response>` as in [5.2](#52-post-apiforecast).
- **Calls:** `loadGrowthProfile`, `forecast`. Imports `MAX_SEEDLINGS`, `MAX_YEARS`.
- **Local helpers:** `fail(error)` (always 400) and `whole(v, min, max)` (integer in range).

### 6.2 Footprint: `lib/server/calculate.js`

**Exports:** `SOURCES` = `["kwh","png","lpg","wood","petrol","diesel","cng"]`; `REQUIRED_KEYS` = `SOURCES` plus `"solar_yield"`, `"period_months"`, `"tree"`.

#### `calculate(input, factors)`
- **Purpose:** the whole footprint calculation. Pure: no I/O.
- **Parameters:** `input`, object of field values (may be `undefined`); `factors`, object `{ source_key: number }` containing all `REQUIRED_KEYS`.
- **Returns:** the response object in [5.1](#response-200).
- **Logic:** converts entries to text; records blanks; `fillBlanks`; records invalid fields; computes the seven source emissions, solar and tree sequestration and net; picks `status` from what was **typed**; builds recommendations only for `debit`.
- **Calls:** `fillBlanks`, `has`, `capacityKwp`, `solarOption`, `treeOption`, `combinedOption`.
- **Validation:** per field through `has`. It does not check `factors`; `loadFactors` does.
- **Local helpers:** `asText(v)`, `amount(key)` (number, or 0 if invalid), `typed(keys)` (any key typed and valid).
- **Constant:** `EPSILON = 1e-9`, tolerance around a zero balance.

This covers gross emissions, solar offset, existing-tree sequestration and net debit. There are no separate functions for those.

### 6.3 Factor retrieval: `lib/server/factors.js`

#### `loadFactors()`
- **Parameters:** none. Reads the two environment variables.
- **Returns:** `Promise<{ [source_key]: number }>`.
- **Calls:** `createClient` from `@supabase/supabase-js` (session persistence off), then a `select` with `AbortSignal.timeout(8000)`.
- **Errors:** throws `FactorsUnavailable` for unset variables, a query error, or missing keys. `createClient` itself throws a plain `Error` for a malformed URL, which becomes a 500.
- **Dependency:** starts with `import "server-only"`, which Next.js resolves to stop browser use. It is not an installed package, so this file **cannot be imported by plain Node** outside Next.js.

#### `class FactorsUnavailable extends Error`
Marks an expected "no factors" failure so the route can answer 503.

### 6.4 Recommendations: `lib/server/recommend.js`

All are pure. None validates its arguments: pass a positive `debit` and positive factors.

#### `roundUp(value, places = 0)`
- **Returns:** `value` rounded **up** to `places` decimals, after subtracting 1e-9 (in scaled units) so floating-point noise does not add a unit.

#### `solarOption(debit, solarPerKwp, panelWp)`
- **Purpose:** solar needed to cover `debit`.
- **Parameters:** `debit` (kg CO₂e per 2 months), `solarPerKwp` (244.8), `panelWp` (number, or `null`).
- **Returns:** `{ requiredKwp, panelWp, panels, actualKwp, offset, surplus }`.
- **Calls:** `roundUp`.

#### `treeOption(debit, treeFactor)`
- **Purpose:** established trees needed to cover `debit`.
- **Parameters:** `debit`, `treeFactor` (5).
- **Returns:** `{ count, sequestration, debitCovered, surplus }`.
- **Calls:** `roundUp`.

#### `combinedOption(debit, solarPerKwp, treeFactor, panelWp)`
- **Purpose:** the 50:50 strategy.
- **Returns:** `{ share, solar, trees, offset, surplus }`, where `solar` and `trees` have the shapes above.
- **Calls:** `solarOption`, `treeOption`.

Note the argument order differs from `solarOption`.

### 6.5 Forecast: `lib/server/forecast.js`

**Exports:** `PERIODS_PER_YEAR = 6`, `EMISSION_GROWTH_RATE = 0`.

#### `isValidProfile(profile)`
- **Returns:** truthy only if `survivalRate` is a number from 0 to 1, `sequestrationByAge` is a non-empty array of non-negative numbers, and `reference` is a non-blank string. (Returns `false` for `null` or `undefined`.)

#### `forecast({ netDebitPerTwoMonths, seedlings, years }, profile = null)`
- **Purpose:** household emissions projection and seedling sequestration. Pure.
- **Parameters:** the inputs of [5.2](#52-post-apiforecast); `seedlings` must be a number or `null` (not `undefined`).
- **Returns:** `{ assumptions, data, series, summary }`.
- **Logic:** [section 9](#9-tree-growth-forecast-methodology).
- **Calls:** `isValidProfile`.
- **Validation:** none on the inputs; the route does it. An invalid profile is silently treated as no data.

### 6.6 Growth data: `lib/server/growth-data.js`

#### `loadGrowthProfile()`
- **Returns:** `Promise<null>`. This is the single place where verified data should be added. It has no database access today.

### 6.7 Input rules: `lib/entries.js`

**Exports:** `FIELDS` (for each of the 13 keys: `label`, `short`, `unit`, optional `whole`, optional `tip`) and `STEPS` (the five form steps with `title`, `icon`, `intro`, `fields`).

| Function | Parameters | Returns | Logic and calls | Used on server |
|---|---|---|---|---|
| `has(values, key)` | object, field key | boolean | Non-blank, passes `rejectReason`, finite number | yes |
| `rejectReason(key, text)` | field key, **string** | `null` or message | Minus sign; whole-number pattern; decimal pattern. `""` returns `null`. Throws for an unknown key | via `has` |
| `derivedKwp(values)` | object | number or `null` | `panels × wp ÷ 1000` when both are valid. Calls `has` | via `capacityKwp` |
| `capacityKwp(values)` | object | number | `kwp` if valid and above 0, else `derivedKwp`, else 0 | yes |
| `fillBlanks(values)` | object | new object with all 13 keys | Falsy values become `"0"`; other keys are dropped | yes |
| `missingItems(values)` | object | array of names | Result-changing items not provided. Calls `has`, `derivedKwp` | no (web review screen) |
| `showNumber(n)` | number | string | Rounds to 3 decimals for display | no |

Messages from `rejectReason`: `Negative values are not allowed.`, `Enter a whole number.`, `Use digits only, with a dot for decimals.`

### 6.8 Forecast input rules: `lib/forecast-inputs.js`

**Exports:** `MAX_YEARS = 50`, `MAX_SEEDLINGS = 1000000`, `DEFAULT_YEARS = 10`.

| Function | Returns |
|---|---|
| `wholeNumberError(text, min, max)` | `null` for blank or a whole number in range, otherwise a message |
| `seedlingsError(text)` | `wholeNumberError(text, 0, MAX_SEEDLINGS)` |
| `yearsError(text)` | `wholeNumberError(text, 1, MAX_YEARS)` |

Messages: `Enter a whole number, not negative.` and `Enter a number from <min> to <max>.`

These check **form text** on the client. The API route uses only the two maximum constants and does its own type checks. A blank `years` passes `yearsError` but is rejected by the API.

---

## 7. Carbon calculation methodology

### 7.1 Gross emissions

```
E_Total = Σ quantity × factor
```

| Source | Quantity unit | Factor (kg CO₂e per unit) |
|---|---|---|
| Grid electricity | kWh | 1.02 |
| PNG | SCM | 1.88 |
| LPG | kg | 2.98 |
| Firewood | kg | 1.75 |
| Petrol | litre | 2.3 |
| Diesel | litre | 2.7 |
| CNG | kg | 2.7 |

All seven always count. Material usage is **not** included.

### 7.2 Sequestration

```
solarPerKwp = solar_yield × grid factor × period_months = 120 × 1.02 × 2 = 244.8
S_Solar     = existing capacity (kWp) × solarPerKwp
S_Trees     = existing tree count × 5
S_Total     = S_Solar + S_Trees
```

Existing capacity is `kwp` if above 0, otherwise `panels × wp ÷ 1000`, otherwise 0.

The 5 kg is a **generalised figure for an established tree** over two months, whatever its species or size. Height and DBH are collected but change nothing. This figure says nothing about seedlings.

### 7.3 Net balance

```
E_Net    = E_Total − S_Total
progress = min(S_Total ÷ E_Total, 1)        (1 if E_Total is 0 and S_Total is above 0)
```

### 7.4 Result states

The state depends on what was **typed**, not on blanks counted as zero. "Typed" means present, non-blank and valid.

```mermaid
flowchart TD
  A{"Any of the 7 consumption sources typed?"} -->|no| B{"panels, wp, kwp or trees typed?"}
  B -->|no| N["none"]
  B -->|yes| NC["no-consumption"]
  A -->|yes| C{"gross = 0 and sequestration = 0?"}
  C -->|yes| Z["zero-reported"]
  C -->|no| D{"E_Net"}
  D -->|"above 1e-9"| DEB["debit"]
  D -->|"below -1e-9"| NEG["net-negative"]
  D -->|otherwise| NZ["net-zero"]
```

| `status` | `net` | `progress` | `recommendations` | Web wording |
|---|---|---|---|---|
| `none` | null | null | null | No usage entered |
| `no-consumption` | null | null | null | No consumption entered |
| `zero-reported` | 0 | null | null | Zero emissions reported |
| `net-zero` | about 0 | number | null | Net Zero balance |
| `net-negative` | negative | number | null | Net-negative balance |
| `debit` | positive | number | object | Carbon debit remaining |

`zero-reported` is deliberately not presented as an achievement.

### 7.5 Rounding

The server returns **full precision** (for example `599.7600000000001`). Rounding is the client's job:

| Quantity | Display rule used by the web app |
|---|---|
| Carbon amounts | 2 decimals, thousands separators; treat \|n\| < 0.005 as 0 |
| Required solar kWp | Round **up** to 2 decimals: `ceil(n × 100 − 1e-9) ÷ 100` |
| Progress | `floor(progress × 100)` percent |
| Surviving trees | `floor(n + 1e-9)` |
| Panel and tree counts | Already whole |

### 7.6 Worked example (House 2)

```
E_Total = 1424×1.02 + 14.2×2.98 + 30×1.75 + 40×2.3 = 1452.48 + 42.316 + 52.5 + 92 = 1639.296
kWp     = 12 × 350 ÷ 1000 = 4.2
S_Total = 4.2 × 244.8 + 5 × 5 = 1028.16 + 25 = 1053.16
E_Net   = 1639.296 − 1053.16 = 586.136
```

---

## 8. Recommendation calculation methodology

Given only when `status` is `debit`. All are **estimates pending methodology approval**. The three are **alternatives**; each covers the whole debit.

### 8.1 Solar only (`recommendations.solarOnly`)

```
requiredKwp = E_Net ÷ 244.8
panels      = ceil(requiredKwp × 1000 ÷ panelWp)        (unrounded requiredKwp)
actualKwp   = panels × panelWp ÷ 1000
offset      = actualKwp × 244.8
surplus     = offset − E_Net
```

`panelWp` is the household's own `wp` entry. **No wattage is ever assumed.** If `wp` is blank, zero or invalid: `panelWp`, `panels` and `actualKwp` are `null`, and `offset = roundUp(requiredKwp, 2) × 244.8`. Tell the user the panel count cannot be estimated.

### 8.2 Trees only (`recommendations.treesOnly`)

```
count         = ceil(E_Net ÷ 5)
sequestration = count × 5
debitCovered  = min(sequestration, E_Net)
surplus       = sequestration − E_Net
```

These are **established-tree equivalents**, not a number of seedlings, and not a growth prediction.

### 8.3 Solar + trees, 50:50 (`recommendations.combined`)

```
share  = E_Net ÷ 2
solar  = solarOption(share)          trees = treeOption(share)
offset = solar.offset + trees.sequestration
surplus = offset − E_Net
```

Both parts are done together. Each is rounded up separately, so the surplus can be noticeably above zero.

---

## 9. Tree-growth forecast methodology

### 9.1 Formulas

```
annualEmissions         = netDebitPerTwoMonths × 6
cumulativeEmissions(y)  = annualEmissions × y                        (0% annual growth)
survivingTrees          = seedlings × survivalRate                   (applied once)
annualSequestration(y)  = survivingTrees × sequestrationByAge[y − 1]
cumulativeSequestration = running sum of annualSequestration
remainingBalance(y)     = cumulativeEmissions(y) − cumulativeSequestration(y)
netZeroYear             = first y ≥ 1 where cumulativeSequestration ≥ cumulativeEmissions (tolerance 1e-9)
```

### 9.2 Current limitation

**No verified growth data exists in the project.** `loadGrowthProfile()` returns `null`, so every live response has `data.status: "pending"`:

- Household emissions are returned for every year.
- Surviving trees, sequestration, remaining balance and Net Zero year are `null`.
- The one exception: with `seedlings: 0`, sequestration is 0 by arithmetic, so zeros are returned and `netZeroStatus` is `"not-reached"`.

The unit tests use an artificial profile to check the arithmetic. It is not tree data and the application never uses it.

### 9.3 Established trees versus seedlings

| | Existing trees | Newly planted seedlings |
|---|---|---|
| Where used | Footprint (`S_Trees`) and recommendations | Forecast only |
| Rate | Flat 5 kg CO₂e per tree per 2 months | Depends on age; **unknown** |
| Survival | Not modelled | `survivalRate`; **unknown** |

Do not apply the 5 kg figure to seedlings.

### 9.4 Assumptions

- The debit is taken **after** existing solar and trees, which are assumed to continue unchanged.
- A year is six identical two-month periods; no seasons.
- Household emissions do not grow; solar does not degrade.
- Years beyond the supplied data are `null`, never extrapolated.

### 9.5 Adding verified data later

Make `loadGrowthProfile()` return:

```js
{
  survivalRate,        // 0 to 1
  sequestrationByAge,  // kg CO2e per surviving tree per YEAR, first year first
  reference,           // citation
}
```

The API then fills in tree results with no change to the response shape. Limits: this holds **one** profile. Species selection would need a new request field, a data table and a change to this function. If the data gives survival as a yearly rate, the `survivingTrees` formula must change.

---

## 10. Mobile application integration guide

The mobile app should be an **input and display layer**. It sends what the user typed and shows what the server returns. Do not reimplement carbon formulas in the app: a second copy would drift from this one, and factor changes in Supabase would not reach it.

### 10.1 Base URL

There is **no hosted deployment**. Make the base URL a configuration value.

For development, run `npm run build` and `npm start` on a computer with `.env.local` set up (port 3000):

| Where the app runs | Base URL |
|---|---|
| iOS simulator on the same computer | `http://localhost:3000` |
| Android emulator on the same computer | `http://10.0.2.2:3000` |
| Physical phone on the same Wi-Fi | `http://<computer's LAN IP>:3000` |

Plain HTTP is blocked by default on Android and iOS. Allow cleartext traffic for development builds only, and use HTTPS in production. A firewall may need to permit port 3000.

CORS does not affect native requests. It **does** block a web build (for example Expo web) served from another origin; the backend would need CORS headers, which it does not have.

### 10.2 What stays on the server

| Server only | Fine on the client |
|---|---|
| Emission factors and constants | Input validation, to give early feedback |
| Gross, sequestration, net, state | Number formatting and the rounding in [7.5](#75-rounding) |
| All recommendation figures | A preview of `panels × wp ÷ 1000` while typing |
| Forecast series and Net Zero year | Drawing charts from the returned series |

Use `response.method` and `response.sources[].factor` if you want to show formulas, instead of hard-coding numbers.

### 10.3 A minimal client

Plain JavaScript using `fetch`, suitable for React Native:

```js
const TIMEOUT_MS = 15000; // a database outage takes about 7 seconds to report

export function createClient(baseUrl) {
  async function post(path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null); // a 500 may not be JSON
      if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status}).`);
      return data;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    // typed: only what the user actually entered, as strings
    calculate: (typed) => post("/api/calculate", { values: typed }),
    forecast: (netDebitPerTwoMonths, seedlings, years) =>
      post("/api/forecast", { netDebitPerTwoMonths, seedlings, years }),
  };
}
```

Usage:

```js
const api = createClient("http://10.0.2.2:3000");
const result = await api.calculate({ kwh: "1424", panels: "12", wp: "350", trees: "5" });
if (result.status === "debit") {
  const plan = await api.forecast(result.net, 100, 10); // pass net unrounded
}
```

With `curl`:

```bash
curl -X POST http://localhost:3000/api/calculate \
  -H "Content-Type: application/json" \
  -d '{"values":{"kwh":"1424","panels":"12","wp":"350","trees":"5"}}'
```

### 10.4 Blank, skipped and zero

The server must be able to tell "not answered" from "answered 0". It decides the result state from that.

**Rule: send a key only if the user typed something in it.**

| User did | Send | Server treats it as |
|---|---|---|
| Never opened the step | omit the keys | blank |
| Pressed "Skip step" | omit the keys | blank |
| Left a field empty, or cleared it | omit, or `""` | blank |
| Typed `0` | `"0"` | an explicit zero |
| Typed something invalid | the text as typed | invalid: excluded and reported |

How this changes the result:

| `values` sent | `status` |
|---|---|
| `{}` | `none` |
| `{"kwh":"0"}` | `zero-reported` |
| `{"trees":"5"}` | `no-consumption` |
| every field `"0"` | `zero-reported` |

The web app shows `0` in empty fields on its review screen. Those zeros are **display only**: it remembers which it added and does not send them. In a mobile app, keep the typed values as your state and show `0` only when drawing the review screen:

```js
const typed = {};                          // key -> string, only what the user entered
const setField = (key, text) => {
  if (text === "") delete typed[key];
  else typed[key] = text;
};
const shownOnReview = (key) => typed[key] ?? "0";   // never written back into typed
```

If the user retypes `0` over a displayed `0`, that is an explicit entry: store it.

All fields are optional. Never block the user from moving on.

### 10.5 Input formatting

- Strings of digits with an optional dot: `"14.2"`. Convert a comma decimal separator to a dot **before** sending.
- No thousands separators, units, spaces or signs.
- Whole numbers for `panels` and `trees`.
- Use a numeric keypad, and keep rejected text visible with a message rather than silently deleting characters (deleting `-` would turn `-5` into `5`).
- All usage is for **two months**. Say so on every input screen. A user billed monthly should add two bills.

### 10.6 Interpreting the calculation

| `status` | Show | Do not show |
|---|---|---|
| `none` | "No usage entered" | Any figures |
| `no-consumption` | "No consumption entered", plus solar, tree and total sequestration | Net balance, progress, recommendations, forecast |
| `zero-reported` | "Zero emissions reported", totals and breakdown | Anything suggesting an achievement |
| `net-zero` | "Net Zero balance", totals, breakdown, progress | Recommendations, forecast |
| `net-negative` | "Net-negative balance", totals, breakdown, progress | Recommendations, forecast |
| `debit` | "Carbon debit remaining", totals, breakdown, progress, three strategies, forecast | |

Always also:

- If `invalidFields` is not empty, label the result **incomplete** and name those entries.
- Disclose that material usage is not included and blanks count as 0 (`notes`).
- Label recommendations with `recommendations.status`.
- Say that tree figures assume established trees.
- Do not call a result verified or certified.

### 10.7 Using the forecast

- Offer it only when `status` is `debit`, and pass `result.net` unrounded.
- `seedlings` empty: send `null`. The emissions line still works.
- Do not call the API while a field is invalid. Debounce typing (the web waits 300 ms) and ignore out-of-date responses.
- While `data.status` is `"pending"`, say verified growth data is awaited. Draw only the emissions line. Show tree results as "awaiting data", never 0.
- Write your code to handle `"available"` and `"partial"` now, so no app update is needed when data arrives.

### 10.8 Loading, empty and error states

| Situation | Suggested handling |
|---|---|
| Calculating | Spinner; the web holds it for at least 1.2 s |
| 400 | A client bug or an absurdly large entry. Show the message |
| 503 | "Nothing was calculated", with Retry. Keep the user's entries |
| 500 or non-JSON | Generic failure with Retry |
| Timeout or offline | "The server could not be reached", with Retry |
| Calculation succeeded but forecast failed | Keep the results; show an error and Retry in the forecast area only |

Never show cached, sample or locally computed figures in place of a failed response. The app has no offline calculation.

Ignore a response if the user has since edited entries or left the screen.

### 10.9 Response shapes

These declarations summarise the API for the mobile developer. They are documentation only; the project is JavaScript.

```ts
type Status = "none" | "no-consumption" | "zero-reported" | "net-zero" | "net-negative" | "debit";

interface SolarOption { requiredKwp: number; panelWp: number | null; panels: number | null;
  actualKwp: number | null; offset: number; surplus: number; }
interface TreeOption { count: number; sequestration: number; debitCovered: number; surplus: number; }

interface CalculateResponse {
  period: string; unit: string;
  gross: number;
  sequestration: { solar: number; trees: number; total: number };
  solarCapacityKwp: number;
  net: number | null;
  status: Status;
  netZeroOrBetter: boolean;
  progress: number | null;
  method: { solarPerKwp: number; solarYield: number; gridFactor: number; periodMonths: number; treeFactor: number };
  sources: { key: string; label: string; unit: string; quantity: number; factor: number;
    emissions: number; excluded: boolean }[];
  recommendations: null | {
    status: string;
    solarOnly: SolarOption;
    treesOnly: TreeOption;
    combined: { share: number; solar: SolarOption; trees: TreeOption; offset: number; surplus: number };
  };
  invalidFields: { key: string; label: string; entered: string }[];
  blankFieldsCountedAsZero: string[];
  notes: string[];
}

interface ForecastResponse {
  assumptions: { netDebitPerTwoMonths: number; periodsPerYear: number; annualEmissions: number;
    emissionGrowthRate: number; seedlings: number | null; years: number };
  data: { status: "pending" | "partial" | "available"; survivalRate: number | null;
    reference: string | null; coveredYears: number };
  series: { year: number; cumulativeEmissions: number; annualSequestration: number | null;
    cumulativeSequestration: number | null; remainingBalance: number | null }[];
  summary: { initialSeedlings: number | null; survivingTrees: number | null; totalEmissions: number;
    totalSequestration: number | null; remainingBalance: number | null; netZeroYear: number | null;
    netZeroStatus: "reached" | "not-reached" | "unknown" };
}
```

---

## 11. Request and response examples

Captured from the backend on 10 December 2026. In the shortened examples, `sources` and `method` are omitted for space; they are always present.

### 11.1 Calculate: a carbon debit (House 2)

Request:

```json
{"values":{"kwh":"1424","lpg":"14.2","wood":"30","petrol":"40","panels":"12","wp":"350","trees":"5"}}
```

Full response (200):

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 1639.296,
  "sequestration": { "solar": 1028.16, "trees": 25, "total": 1053.16 },
  "solarCapacityKwp": 4.2,
  "net": 586.136,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0.6424465136253612,
  "method": { "solarPerKwp": 244.8, "solarYield": 120, "gridFactor": 1.02, "periodMonths": 2, "treeFactor": 5 },
  "sources": [
    {
      "key": "kwh",
      "label": "Electricity",
      "unit": "kWh",
      "quantity": 1424,
      "factor": 1.02,
      "emissions": 1452.48,
      "excluded": false
    },
    {
      "key": "png",
      "label": "PNG",
      "unit": "SCM",
      "quantity": 0,
      "factor": 1.88,
      "emissions": 0,
      "excluded": false
    },
    {
      "key": "lpg",
      "label": "LPG",
      "unit": "kg",
      "quantity": 14.2,
      "factor": 2.98,
      "emissions": 42.315999999999995,
      "excluded": false
    },
    {
      "key": "wood",
      "label": "Firewood",
      "unit": "kg",
      "quantity": 30,
      "factor": 1.75,
      "emissions": 52.5,
      "excluded": false
    },
    {
      "key": "petrol",
      "label": "Petrol",
      "unit": "litres",
      "quantity": 40,
      "factor": 2.3,
      "emissions": 92,
      "excluded": false
    },
    {
      "key": "diesel",
      "label": "Diesel",
      "unit": "litres",
      "quantity": 0,
      "factor": 2.7,
      "emissions": 0,
      "excluded": false
    },
    {
      "key": "cng",
      "label": "CNG",
      "unit": "kg",
      "quantity": 0,
      "factor": 2.7,
      "emissions": 0,
      "excluded": false
    }
  ],
  "recommendations": {
    "status": "Estimate pending methodology approval",
    "solarOnly": {
      "requiredKwp": 2.3943464052287577,
      "panelWp": 350,
      "panels": 7,
      "actualKwp": 2.45,
      "offset": 599.7600000000001,
      "surplus": 13.624000000000137
    },
    "treesOnly": { "count": 118, "sequestration": 590, "debitCovered": 586.136, "surplus": 3.8640000000000327 },
    "combined": {
      "share": 293.068,
      "solar": {
        "requiredKwp": 1.1971732026143789,
        "panelWp": 350,
        "panels": 4,
        "actualKwp": 1.4,
        "offset": 342.71999999999997,
        "surplus": 49.65199999999999
      },
      "trees": { "count": 59, "sequestration": 295, "debitCovered": 293.068, "surplus": 1.9320000000000164 },
      "offset": 637.72,
      "surplus": 51.58400000000006
    }
  },
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "kwp", "png", "diesel", "cng", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.2 Calculate: no panel wattage (House 1)

```json
{"values":{"kwh":"1680","lpg":"28.4","wood":"40","petrol":"10"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 1891.2320000000002,
  "sequestration": { "solar": 0, "trees": 0, "total": 0 },
  "solarCapacityKwp": 0,
  "net": 1891.2320000000002,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0,
  "recommendations": {
    "status": "Estimate pending methodology approval",
    "solarOnly": {
      "requiredKwp": 7.72562091503268,
      "panelWp": null,
      "panels": null,
      "actualKwp": null,
      "offset": 1892.304,
      "surplus": 1.071999999999889
    },
    "treesOnly": { "count": 379, "sequestration": 1895, "debitCovered": 1891.2320000000002, "surplus": 3.7679999999998017 },
    "combined": {
      "share": 945.6160000000001,
      "solar": {
        "requiredKwp": 3.86281045751634,
        "panelWp": null,
        "panels": null,
        "actualKwp": null,
        "offset": 947.3760000000001,
        "surplus": 1.759999999999991
      },
      "trees": { "count": 190, "sequestration": 950, "debitCovered": 945.6160000000001, "surplus": 4.383999999999901 },
      "offset": 1897.3760000000002,
      "surplus": 6.1440000000000055
    }
  },
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "panels", "wp", "kwp", "png", "diesel", "cng", "trees", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.3 Calculate: nothing entered

```json
{"values":{}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": { "solar": 0, "trees": 0, "total": 0 },
  "solarCapacityKwp": 0,
  "net": null,
  "status": "none",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "kwh", "panels", "wp", "kwp", "lpg", "png", "wood", "petrol", "diesel", "cng", "trees", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.4 Calculate: only offsets entered

```json
{"values":{"kwp":"1","trees":"2"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": { "solar": 244.8, "trees": 10, "total": 254.8 },
  "solarCapacityKwp": 1,
  "net": null,
  "status": "no-consumption",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "kwh", "panels", "wp", "lpg", "png", "wood", "petrol", "diesel", "cng", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.5 Calculate: explicit zero

```json
{"values":{"kwh":"0"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": { "solar": 0, "trees": 0, "total": 0 },
  "solarCapacityKwp": 0,
  "net": 0,
  "status": "zero-reported",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "panels", "wp", "kwp", "lpg", "png", "wood", "petrol", "diesel", "cng", "trees", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.6 Calculate: net-negative

```json
{"values":{"kwh":"10","kwp":"5"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 10.2,
  "sequestration": { "solar": 1224, "trees": 0, "total": 1224 },
  "solarCapacityKwp": 5,
  "net": -1213.8,
  "status": "net-negative",
  "netZeroOrBetter": true,
  "progress": 1,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": [ "panels", "wp", "lpg", "png", "wood", "petrol", "diesel", "cng", "trees", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.7 Calculate: an invalid entry

```json
{"values":{"kwh":"100","lpg":"-3"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 102,
  "sequestration": { "solar": 0, "trees": 0, "total": 0 },
  "solarCapacityKwp": 0,
  "net": 102,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0,
  "recommendations": {
    "status": "Estimate pending methodology approval",
    "solarOnly": {
      "requiredKwp": 0.41666666666666663,
      "panelWp": null,
      "panels": null,
      "actualKwp": null,
      "offset": 102.816,
      "surplus": 0.8160000000000025
    },
    "treesOnly": { "count": 21, "sequestration": 105, "debitCovered": 102, "surplus": 3 },
    "combined": {
      "share": 51,
      "solar": {
        "requiredKwp": 0.20833333333333331,
        "panelWp": null,
        "panels": null,
        "actualKwp": null,
        "offset": 51.408,
        "surplus": 0.40800000000000125
      },
      "trees": { "count": 11, "sequestration": 55, "debitCovered": 51, "surplus": 4 },
      "offset": 106.408,
      "surplus": 4.408000000000001
    }
  },
  "invalidFields": [ { "key": "lpg", "label": "LPG", "entered": "-3" } ],
  "blankFieldsCountedAsZero": [ "panels", "wp", "kwp", "png", "wood", "petrol", "diesel", "cng", "trees", "height", "dbh" ],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 11.8 Forecast: current response (no growth data)

```json
{"netDebitPerTwoMonths":586.136,"seedlings":100,"years":2}
```

```json
{
  "assumptions": {
    "netDebitPerTwoMonths": 586.136,
    "periodsPerYear": 6,
    "annualEmissions": 3516.816,
    "emissionGrowthRate": 0,
    "seedlings": 100,
    "years": 2
  },
  "data": { "status": "pending", "survivalRate": null, "reference": null, "coveredYears": 0 },
  "series": [
    {
      "year": 0,
      "cumulativeEmissions": 0,
      "annualSequestration": null,
      "cumulativeSequestration": null,
      "remainingBalance": null
    },
    {
      "year": 1,
      "cumulativeEmissions": 3516.816,
      "annualSequestration": null,
      "cumulativeSequestration": null,
      "remainingBalance": null
    },
    {
      "year": 2,
      "cumulativeEmissions": 7033.632,
      "annualSequestration": null,
      "cumulativeSequestration": null,
      "remainingBalance": null
    }
  ],
  "summary": {
    "initialSeedlings": 100,
    "survivingTrees": null,
    "totalEmissions": 7033.632,
    "totalSequestration": null,
    "remainingBalance": null,
    "netZeroYear": null,
    "netZeroStatus": "unknown"
  }
}
```

### 11.9 Forecast: zero seedlings

```json
{"netDebitPerTwoMonths":10,"seedlings":0,"years":2}
```

```json
{
  "assumptions": {
    "netDebitPerTwoMonths": 10,
    "periodsPerYear": 6,
    "annualEmissions": 60,
    "emissionGrowthRate": 0,
    "seedlings": 0,
    "years": 2
  },
  "data": { "status": "pending", "survivalRate": null, "reference": null, "coveredYears": 2 },
  "series": [
    {
      "year": 0,
      "cumulativeEmissions": 0,
      "annualSequestration": 0,
      "cumulativeSequestration": 0,
      "remainingBalance": 0
    },
    {
      "year": 1,
      "cumulativeEmissions": 60,
      "annualSequestration": 0,
      "cumulativeSequestration": 0,
      "remainingBalance": 60
    },
    {
      "year": 2,
      "cumulativeEmissions": 120,
      "annualSequestration": 0,
      "cumulativeSequestration": 0,
      "remainingBalance": 120
    }
  ],
  "summary": {
    "initialSeedlings": 0,
    "survivingTrees": 0,
    "totalEmissions": 120,
    "totalSequestration": 0,
    "remainingBalance": 120,
    "netZeroYear": null,
    "netZeroStatus": "not-reached"
  }
}
```

### 11.10 Errors

| Endpoint | Body | Status | `error` |
|---|---|---|---|
| `/api/calculate` | `not json` | 400 | `Send a JSON body shaped like { "values": { ... } }.` |
| `/api/calculate` | `{"values":[]}` | 400 | `Send a JSON body shaped like { "values": { ... } }.` |
| `/api/calculate` | `{"values":{"kwh":"178000... (309 digits)"}}` | 400 | `An entry is too large to calculate.` |
| `/api/forecast` | `not json` | 400 | `Send a JSON body.` |
| `/api/forecast` | `{"netDebitPerTwoMonths":0,"years":5}` | 400 | `netDebitPerTwoMonths must be a number above 0 and no more than 1e12.` |
| `/api/forecast` | `{"netDebitPerTwoMonths":10,"seedlings":-1,"years":5}` | 400 | `seedlings must be null or a whole number from 0 to 1000000.` |
| `/api/forecast` | `{"netDebitPerTwoMonths":10,"years":51}` | 400 | `years must be a whole number from 1 to 50.` |

503, captured during a simulated Supabase outage:

```json
{ "error": "The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later." }
```

---

## 12. Validation and error handling

### 12.1 Where validation happens

| Layer | Calculate | Forecast |
|---|---|---|
| Web form | `rejectReason` per field; shows a message, keeps the text | `seedlingsError`, `yearsError`; no request while invalid |
| API | Body shape only; field errors are **reported, not rejected** | Strict types and ranges; **rejects** with 400 |
| Database | `check (factor >= 0)` | not used |

### 12.2 Status codes

| Code | Meaning | Retry? |
|---|---|---|
| 200 | Calculated (check `invalidFields`) | |
| 204 | Reply to `OPTIONS` | |
| 400 | Bad request | Only after changing the input |
| 405 | Wrong method | No |
| 500 | Unexpected server error | Once, then report |
| 503 | Factors unavailable | Yes, later |

### 12.3 Known edge cases

These are current behaviour, recorded so they do not surprise you. None affects realistic household values.

- No upper limit on calculation inputs. A value long enough to overflow a JavaScript number is invalid; totals that overflow give 400; values just below that return enormous but valid figures.
- A vanishingly small non-zero `wp` can make `panels` infinite, which JSON writes as `null`. Limit panel wattage to a sensible range in the app.
- `/api/calculate` accepts any JSON number it can print without an exponent; `/api/forecast` rejects strings.
- No request size limit is set by the application.

---

## 13. Testing and verification

### 13.1 Tests in the repository

| Suite | File | Command | Needs | Latest result (10 December 2026) |
|---|---|---|---|---|
| Calculation unit tests | `tests/calculation.test.mjs` | `npm test` | Node only | **17 of 17 pass** |
| API integration tests | `tests/api.test.mjs` | `npm run test:api` | Running server and Supabase | **5 of 5 pass** |
| Browser tests | **not in the repository** | | | see 13.3 |

`tests/factors.mjs` reads the factors out of `db/seed.sql`, so unit tests check the seeded values. They do **not** check the live database; the API tests do.

```bash
npm test
npm run build && npm start          # terminal 1
npm run test:api                    # terminal 2
BASE_URL=http://host:3000 npm run test:api   # another server (Git Bash or macOS/Linux)
```

### 13.2 What is covered

**Unit (17):** seed values; all seven factors; House 1 and 2 nets; result states; invalid entries including objects; entry helpers; solar capacity precedence; three strategies for both houses; panel rounding; no growth data shipped; forecast without data; zero seedlings; forecast arithmetic and Net Zero year; partial data; invalid profiles; forecast input rules.

**API (5):** pages respond; live calculation for both houses; bad calculate requests and 405; forecast with pending data; bad forecast requests and 405.

**Not covered by automated tests:** the `loadFactors` failure paths, Supabase permissions, and all interface behaviour.

### 13.3 Checks run outside the repository

These were done with temporary scripts during development. They cannot be rerun from this repository; add them if you need them repeatable.

- **Browser run** (headless Edge, 26 checks: navigation, negative input, five result states, three strategies, forecast states, API error and retry, graph with artificial data, phone width, console errors): all passed on 10 December 2026.
- **Live permission check:** update with the publishable key refused.

### 13.4 Reproducing a Supabase outage

Save this as `outage.mjs` outside the project:

```js
const real = globalThis.fetch;
globalThis.fetch = (input, init) => String(input?.url ?? input).includes("supabase.co")
  ? Promise.reject(new TypeError("simulated outage")) : real(input, init);
```

Then, after `npm run build` (Git Bash syntax):

```bash
NODE_OPTIONS="--import file:///C:/path/to/outage.mjs" npm start
```

Result on 10 December 2026: `/api/calculate` returned 503 after about 7 seconds with no figures; `/api/forecast` still returned 200.

---

## 14. Security and deployment

### 14.1 What is in place

- Only a publishable Supabase key is used; it can only read ten reference values.
- Row Level Security is enabled and writes are refused.
- Calculation and database code is not in the browser bundle (checked after building).
- `.env.local` and PDF files are listed in `.gitignore`.
- Household entries are not stored or logged. The server logs only the reason factors could not be loaded.
- `npm audit` reported no known vulnerabilities on 10 December 2026.

### 14.2 What is missing

| Gap | Risk | Before production |
|---|---|---|
| No authentication | Anyone who can reach the server can use the API | Add if data or usage must be restricted |
| No rate limiting | Each calculation queries Supabase; easy to exhaust quotas | Limit at a proxy or in middleware; consider caching factors |
| No CORS headers | Other web origins are blocked | Add only if a web client needs it |
| No request size or value limits | Wasteful requests | Add limits |
| No security headers configured | | Configure at the host |
| No HTTPS by itself | Traffic readable on the network | Terminate TLS at the host |
| No monitoring or health endpoint | Failures go unnoticed | Add |

The source spreadsheet contains household names. Keep it out of any shared or public repository.

### 14.3 Deployment

There is **no deployment configuration** in the project (no Dockerfile, CI or hosting file) and nothing has been deployed. It is a standard Next.js app:

1. Use Node.js 20.9 or later.
2. Create the database with `db/schema.sql` then `db/seed.sql` in the Supabase SQL Editor.
3. Set both environment variables **before building**.
4. `npm ci`, then `npm run build`, then `npm start` (set `PORT` or use `npm start -- -p 8080` to change the port).
5. Put HTTPS in front.
6. Run `npm run test:api` against the deployed URL.

### 14.4 Production readiness checklist

- [ ] Methodology approved, and the "pending approval" label updated
- [ ] Spreadsheet questions resolved ([below](#open-data-questions))
- [ ] Hosted server with HTTPS
- [ ] Rate limiting and input limits
- [ ] Monitoring and a Supabase plan that will not pause the project
- [ ] Browser or device tests in the repository

### Open data questions

- Several spreadsheet rows total gross emissions without LPG or firewood. The app includes all seven sources, so House 2 is 586.14 here and 491.32 in the sheet.
- One column heading says "Monthly" while the figures are two-monthly. The app treats them as two-monthly.
- The sheet's "Suggested" columns have no stated formula and do not match this method.
- Growth, survival, species and oxygen data have not been supplied.

---

## 15. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| 503 from calculate | `.env.local` missing, or built before it was set | Fill it in and **rebuild** |
| 503, log says `Could not find the table` | Schema not run | Run `schema.sql`, then `seed.sql` |
| 503, log says `Missing factors: ...` | Rows missing or NULL | Run `seed.sql` |
| 503 after working before | Supabase project paused or unreachable | Check the Supabase dashboard |
| 500 from calculate | For example a malformed URL variable | Check the value starts with `https://`, rebuild, read the server log |
| Every result says "No usage entered" | Keys misspelled, or values nested wrongly | Body must be `{"values":{...}}` with the keys in [5.1](#51-post-apicalculate) |
| Everything is "Zero emissions reported" | The client sends auto-filled zeros | See [10.4](#104-blank-skipped-and-zero) |
| An entry is ignored | Comma, space, sign, or a decimal in a whole-number field | See `invalidFields` |
| Panel count is `null` | `wp` blank, zero or invalid | Ask for the panel rating |
| Forecast has no tree line | Expected: no growth data | See [9.2](#92-current-limitation) |
| Mobile app cannot connect | Wrong host, cleartext blocked, or firewall | See [10.1](#101-base-url) |
| Web build of the app is blocked | No CORS headers | See [10.1](#101-base-url) |
| `Cannot find package 'server-only'` | `lib/server/factors.js` imported outside Next.js | Use the API instead |
| Port 3000 in use | Another server running | `npm start -- -p 3001` |

Server-side messages appear in the terminal running `npm start` or `npm run dev`.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| CO₂e | Carbon dioxide equivalent, the common unit for greenhouse gases |
| Emission factor | kg CO₂e produced per unit of a source |
| Gross emissions (`E_Total`) | Emissions before any offset |
| Sequestration (`S_Total`) | Here: emissions avoided by solar plus carbon removed by trees |
| Net balance (`E_Net`) | Gross minus sequestration |
| Carbon debit | A positive net balance |
| Net Zero | A net balance of zero |
| Net-negative | Offsets exceed emissions |
| kWh | Kilowatt-hour, one electricity "unit" |
| kWp / Wp | Kilowatt-peak / watt-peak, rated solar capacity |
| SCM | Standard cubic metre, the PNG billing unit |
| PNG / LPG / CNG | Piped natural gas / liquefied petroleum gas / compressed natural gas |
| DBH | Diameter at breast height, about 130 cm above ground |
| Established tree | A grown tree, assumed to absorb 5 kg CO₂e per two months |
| Seedling | A newly planted tree, whose absorption is unknown here |
| RLS | Row Level Security, PostgreSQL's per-row access rules |
| Publishable key | Supabase's public, limited client key |
