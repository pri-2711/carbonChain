# Carbon Chain: backend technical documentation and mobile developer handover

This is the reference for the Carbon Chain backend. It is written so that a developer can build a mobile application on the existing APIs without reading the web application's code.

- Verified against the source on **10 December 2026**.
- All carbon figures are **kg CO₂e**. Household figures are **per two months** unless stated.
- JSON response examples were captured from the running backend, not written by hand.

> **Start here if you are building the mobile app:** read [section 9](#9-mobile-application-integration-guide), then use [section 5](#5-complete-api-reference) as reference. The most common mistake to avoid is [sending zeros the user never typed](#94-blank-skipped-and-zero).

## Contents

1. [Project overview](#1-project-overview)
2. [Technology stack](#2-technology-stack)
3. [System architecture](#3-system-architecture)
4. [Database architecture and schema](#4-database-architecture-and-schema)
5. [Complete API reference](#5-complete-api-reference)
6. [Complete server-side method reference](#6-complete-server-side-method-reference)
7. [Carbon calculation methodology](#7-carbon-calculation-methodology)
8. [Recommendation calculation methodology](#8-recommendation-calculation-methodology)
9. [Mobile application integration guide](#9-mobile-application-integration-guide)
10. [Request and response examples](#10-request-and-response-examples)
11. [Validation and error handling](#11-validation-and-error-handling)
12. [Testing and verification](#12-testing-and-verification)
13. [Security and deployment](#13-security-and-deployment)
14. [Troubleshooting](#14-troubleshooting)
15. [Glossary](#15-glossary)
16. [Localisation](#16-localisation)
17. [PDF export](#17-pdf-export)
18. [Input features](#18-input-features)
19. [Guided journey and community assessment](#19-guided-journey-and-community-assessment)

---

## 1. Project overview

Carbon Chain estimates one household's carbon balance over two months:

1. **Gross emissions** from seven electricity and fuel sources.
2. **Sequestration**: emissions avoided by existing solar, plus carbon removed by existing trees.
3. **Net balance**: gross minus sequestration.
4. **Recommendations**: three alternative ways to cover a remaining debit.

### Feature status

| Feature | Status |
|---|---|
| Footprint calculation | Complete |
| Three recommendation strategies | Complete; shown as three green buttons. The API still returns a `status` text, which no screen displays |
| Tree species plantation plans (inside Strategies 2 and 3) | Complete for **6 species**. Rates are the project team's supplied values; see [8.5](#85-species-dataset-and-research) |
| Prosopis juliflora and Samanea saman | **Excluded**: no rate was supplied and none could be established |
| Oxygen production | **Not implemented** |
| Material usage emissions | **Not implemented** (no quantities or factors supplied) |
| Guided journey: Home → choose assessment → calculator or workbook → results → report | Built. See [section 19](#19-guided-journey-and-community-assessment) |
| Village or city assessment from an uploaded Excel workbook (template, validation, preview, totals, report) | Built; tested with made-up households only |
| Accounts, sign-in, saved records, Sarpanch and city dashboards, CSV import, WhatsApp and email sharing | **Removed** in the revised workflow. `db/community.sql` is no longer used; see [19.2](#192-what-was-removed) |
| Plantation discovery | `/plantation`: a small OpenStreetMap map and cards of nearby nurseries, garden centres, forest offices and plantation-related organisations. **OpenStreetMap only, no key.** Verified live on 16 December 2026 (Gurugram 28 places, Vadodara 1, Surat 0 mapped). See [19.12](#1912-organisations) and [19.16](#1916-openstreetmap-only-discovery-and-live-test-results) |
| Fuel prices for the money-spent estimate | Per-city reference prices dated 15 December 2026 (Ahmedabad, Surat, Vadodara, Rajkot, Gandhinagar) from an aggregator website, **not a live feed and not an official price page**. See [19.5](#195-fuel-prices-and-the-vehicle-cards) |
| Electricity from money spent | Slab energy charges for the state DISCOMs as supplied in the brief. **Not checked against the GERC order** (the GERC site could not be opened). Fixed charge, electricity duty and fuel adjustment are not included. See [19.14](#1914-electricity-estimate-from-money-spent) |
| Deployed server | **None.** The backend currently runs on a developer's machine |
| English, Gujarati and Hindi interface | Complete; translations need review by a native speaker. See [section 16](#16-localisation) |
| PDF export (household, village, city) | Complete: Save as PDF opens a preview, the user names the file, Download PDF saves it. See [section 17](#17-pdf-export) |
| Electricity bill upload and OCR | Complete; tested with synthetic bills only, **not yet with real bills**. See [section 18](#18-input-features) |
| Fuel quantity estimated from money spent | Complete. See [18.3](#183-fuel-estimate-from-money-spent) |
| Default panel capacity | 350 Wp, configurable. See [18.2](#182-defaults-and-configuration) |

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
| `app/api/species/route.js` | Species list and plantation-plan API | Reference |
| `app/api/bill/route.js` | Bill upload API | Reference |
| `app/api/community/` | Workbook check and calculation; `template/` returns the blank workbook | Reference |
| `app/assess/`, `app/assess/community/` | Assessment choice and village or city pages | Reference |
| `components/assess/` | Choice page, community workflow, community report, shared page shell | Reference |
| `lib/server/workbook.js`, `lib/server/community.js` | Template, workbook reading and checking; community totals | Reference |
| `data/fuel-prices.json`, `lib/fuel-prices.js` | Reference fuel prices | Edit to update prices |
| `db/community.sql`, `db/community-setup-example.sql`, `tests/rls.test.mjs` | From the removed account workflow. **Not used by the app.** Kept so nothing is deleted without a decision | Unused |
| `lib/server/` | Calculations and database access | Reference |
| `data/tree-species.json` | Species dataset: names, rates, sources | Reference |
| `lib/entries.js` | Field list and input rules | Useful (can be shared with a JavaScript app) |
| `lib/i18n/` | `messages.json` (all translations) and `translate.js` | **Reuse** |
| `components/i18n/`, `components/report/` | Language switching and the printable report (web only) | No |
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
    CALC["lib/server/calculate.js"]
    REC["lib/server/recommend.js"]
    FAC["lib/server/factors.js"]
    SPC["GET and POST /api/species"]
    SP["lib/server/species.js"]
  end
  DATA[("data/tree-species.json")]
  DB[("Supabase PostgreSQL: emission_factors")]
  W -->|JSON over HTTP| C
  M -->|JSON over HTTP| C
  W -->|JSON over HTTP| SPC
  M -->|JSON over HTTP| SPC
  SPC --> SP
  SP --> DATA
  SP --> REC
  C --> FAC
  FAC -->|read only, publishable key| DB
  C --> CALC
  CALC --> REC
```

How the three parts communicate:

- **Client to server:** JSON over HTTP; `/api/bill` and `/api/community` take a file. No endpoint needs sign-in, cookies or tokens.
- **Server to Supabase:** `/api/calculate` queries it once per request, with the publishable key. Factors are not cached.
- **Species endpoint:** does not use Supabase. It reads the species dataset from `data/tree-species.json`.
- **Client to Supabase:** none. Neither the web app nor a mobile app should query Supabase directly.
- **State:** the server keeps nothing between requests. Household entries and uploaded workbooks are never written to the database, a file or a log.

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
  SPA["POST /api/species"] --> SPN["speciesPlan()"]
  SPN --> RU
  SPG["GET /api/species"] --> LS["listSpecies()"]
```

---

## 4. Database architecture and schema

The database is a hosted Supabase PostgreSQL project. This section covers `emission_factors`, the reference constants used by every calculation, and it is the only table the app uses. The tables of the earlier account workflow are described in [19.2](#192-what-was-removed).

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

### 4.6 Species data is not in the database

The species dataset is the file [`data/tree-species.json`](../data/tree-species.json), not a Supabase table. The database schema was not changed. Updating species means editing that file and redeploying (see [8.5](#85-species-dataset-and-research)).

---

## 5. Complete API reference

There are ten endpoints and none needs sign-in: `/api/calculate` (optional `tariff`, [19.14](#1914-electricity-estimate-from-money-spent)), `/api/species`, `/api/bill`, `/api/community` (with `/api/community/template`), `/api/fuel-prices` ([19.5](#195-fuel-prices-and-the-vehicle-cards)), `/api/places` ([19.16](#1916-openstreetmap-only-discovery-and-live-test-results)) the read-only `/api/organisations`, and `/api/location` with `/api/location/suggest` ([19.15](#1915-location-state-district-and-settlement)). They send no CORS headers. `/api/bill` takes a file ([18.1](#181-post-apibill)); `/api/community` takes a workbook ([19.7](#197-api-reference)).

| Endpoint | Purpose | Uses Supabase |
|---|---|---|
| `POST /api/calculate` | Footprint, result state and recommendations | Yes |

Common behaviour:

- The body is parsed as JSON whatever the `Content-Type`. Send `Content-Type: application/json` anyway.
- `OPTIONS` returns 204 with `Allow: OPTIONS, POST`. Other methods such as `GET` return 405.
- Application errors are `{ "error": "message" }`. Unhandled errors return Next.js's own 500 response, which is **not** in that shape.

### 5.1 `POST /api/calculate`

**Source:** `app/api/calculate/route.js`

**Purpose:** turn a household's typed entries into gross emissions, sequestration, net balance, a result state, a per-source breakdown and three recommendations.

#### Request

```json
{ "values": { "kwh": "1424", "lpgCylinders": "1", "wood": "30", "petrol": "40", "panels": "12", "wp": "350", "trees": "5" } }
```

| Body field | Type | Required | Notes |
|---|---|---|---|
| `values` | object (not an array) | **Yes** | May be empty `{}` |

Every key inside `values` is optional. Unknown keys are ignored. Omitted, `null` and `""` all mean **blank**.

| Key | Meaning | Unit | Whole number only | Changes the result |
|---|---|---|---|---|
| `kwh` | Grid electricity used | kWh | no | yes |
| `png` | Piped natural gas used | SCM | no | yes |
| `lpgCylinders` | LPG cylinders used (each counted as 14.2 kg) | cylinders | no | yes |
| `wood` | Firewood used | kg | no | yes |
| `petrol` | Petrol used | litres | no | yes |
| `diesel` | Diesel used | litres | no | yes |
| `cng` | CNG used | kg | no | yes |
| `panels` | Existing solar panels | count | **yes** | yes |
| `wp` | Rating of one panel | Wp | no | yes |
| `petrolSpend`, `petrolPrice`, `dieselSpend`, `dieselPrice`, `cngSpend`, `cngPrice` | Money spent in two months, and price per litre (CNG: per kg). See [18.3](#183-fuel-estimate-from-money-spent) | ₹, ₹ per unit | no | only when the quantity is blank |
| `trees` | Existing trees | count | **yes** | yes |

#### Validation and defaults

- Send each value as a **string**. Numbers are converted with `String()`, so a number that prints in exponent form (such as `0.0000001`, which becomes `1e-7`) is treated as invalid.
- Valid text: digits with at most one dot. Whole-number fields: digits only.
- A minus sign, comma, space, letter or exponent makes the value invalid. So does a lone `.`.
- Booleans, objects and arrays are reported as invalid with `entered: "[unreadable]"`. (An array or object never causes a crash.)
- **Invalid values do not fail the request.** They are left out, counted as 0, and listed in `invalidFields`.
- Blank values are counted as 0 and listed in `blankFieldsCountedAsZero`.
- There is no maximum value. See [11.3](#113-known-edge-cases).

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
| `sources` | array of 7. Vehicle fuels also have `estimated` (boolean) and, if true, `estimate: { spend, price }` | `key`, `label`, `unit`, `quantity`, `factor`, `emissions`, `excluded` (true if the entry was invalid). Order: kwh, png, lpg, wood, petrol, diesel, cng. The `lpg` item also has `cylinders`; its `quantity` is in kg |
| `recommendations` | object or **null** | Present only when `status` is `debit`. See [section 8](#8-recommendation-calculation-methodology) |
| `invalidFields` | array | `{ key, label, entered }` |
| `blankFieldsCountedAsZero` | array of strings | Keys that were blank |
| `defaultedFields` | array | `{ key, value }` for blank fields that took a default (`wp` = 350) |
| `incompleteEstimates` | array of strings | Fuels with spend or price but not both (or a price of 0) and no quantity |
| `notes` | array of strings | Two fixed disclosures about materials and blank fields |

A full example is in [10.1](#101-calculate-a-carbon-debit-house-2).

#### Errors

| Status | `error` message | Cause |
|---|---|---|
| 400 | `Send a JSON body shaped like { "values": { ... } }.` | Not JSON, or `values` missing or not an object |
| 400 | `An entry is too large to calculate.` | Totals overflow to infinity |
| 405 | (no JSON body) | Wrong method |
| 503 | `The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later.` | Variables unset, query failed or aborted, or a required factor missing |
| 500 | (Next.js default) | Unexpected error, for example a malformed Supabase URL |

No sample or fallback figures are ever returned.

### 5.2 `GET /api/species` and `POST /api/species`

**Source:** `app/api/species/route.js`

**Purpose:** the optional tree-species feature inside **Strategy 2 (Trees only)** and **Strategy 3 (Solar + trees, 50:50)**. `GET` lists the selectable species. `POST` works out how many plants of each chosen species cover the strategy's tree target. It does not use Supabase and does not change the footprint or the existing recommendations.

#### `GET /api/species`

No parameters. Response 200:

| Field | Type | Meaning |
|---|---|---|
| `reportingPeriod` | string | `"2 months"` |
| `unit` | string | `"kg CO2e per tree per 2 months"` |
| `datasetSource` | string | Where the table came from |
| `notes` | array of strings | Disclosures to show with any species figure |
| `species` | array | The **active** species only. Each has `id`, `commonName`, `scientificName`, `co2PerTreePerTwoMonths`, `reportingPeriod`, `source`, `publicationYear` (number or `null`), `methodology`, `verification` |

Species that were excluded are never returned.

#### `POST /api/species`

```json
{ "strategy": "trees-only", "debit": 586.136, "speciesIds": ["neem", "mango"] }
```

| Field | Type | Required | Rule |
|---|---|---|---|
| `strategy` | string | Yes | `"trees-only"` (target is the whole debit) or `"solar-trees"` (target is half the debit) |
| `debit` | number | Yes | The remaining carbon debit: `net` from `/api/calculate` when `status` is `debit`. Above 0 and at most 1e12 |
| `speciesIds` | array of strings | Yes | At least one; no repeats; every id must be an active species id from `GET /api/species` |

Send the **whole** debit in both cases. For `"solar-trees"` the server halves it. Do not divide it yourself.

**Execution flow:**

1. Parse the body; if it is not a JSON object, return 400.
2. `speciesPlan(body)` validates everything and returns the plan. Any rule broken returns 400 with that rule's message.
3. Return 200.

```mermaid
sequenceDiagram
  participant Client
  participant Route as /api/species
  participant Plan as speciesPlan()
  Client->>Route: POST { strategy, debit, speciesIds }
  alt body is not a JSON object
    Route-->>Client: 400 { error }
  else
    Route->>Plan: speciesPlan(body)
    alt any input rule broken
      Plan-->>Route: throws SpeciesInputError
      Route-->>Client: 400 { error }
    else
      Plan-->>Route: plan
      Route-->>Client: 200 plan
    end
  end
```

**Response 200:**

| Field | Type | Meaning |
|---|---|---|
| `strategy`, `debit` | | Echo of the request |
| `target` | number | Carbon the trees must cover: `debit` or `debit ÷ 2` |
| `speciesCount` | integer | Number of species chosen |
| `share` | number | `target ÷ speciesCount`: the equal carbon share per species |
| `species` | array | In the order requested: `id`, `commonName`, `scientificName`, `co2PerTreePerTwoMonths`, `reportingPeriod`, `targetShare`, `treesRequired` (whole number, rounded up), `sequestration` |
| `totals.trees` | integer | Plants of all species |
| `totals.sequestration` | number | Sum of the species' sequestration |
| `totals.surplus` | number | `totals.sequestration − target` |
| `totals.coversTarget` | boolean | `totals.sequestration ≥ target` (with a 1e-9 tolerance) |
| `notes` | array of strings | The same disclosures as the `GET` response |

#### Errors

| Status | Cause |
|---|---|
| 400 | `Send a JSON body.`, or any rule above broken. The message names the problem (see [10.10](#1010-errors)) |
| 405 | A method other than `GET`, `POST` or `OPTIONS` |

Unlike `/api/calculate`, nothing invalid is ignored: a bad request is refused whole.

---

## 6. Complete server-side method reference

This lists every function and exported constant in `app/api/`, `lib/server/` and `lib/`.

**Reuse column:** *API* = a mobile app gets this by calling an endpoint. *Server* = importable by other server-side JavaScript. *Shared* = plain JavaScript with no dependencies, so a JavaScript mobile app (for example React Native) could include it for input checks.

| Function | File | Reuse |
|---|---|---|
| `POST` (calculate) | `app/api/calculate/route.js` | API |
| `calculate` | `lib/server/calculate.js` | API, Server |
| `loadFactors` | `lib/server/factors.js` | API only outside Next.js (see below) |
| `solarOption`, `treeOption`, `combinedOption`, `roundUp` | `lib/server/recommend.js` | API, Server |
| `listSpecies`, `speciesPlan`, `SpeciesInputError`, `STRATEGY_SHARE` | `lib/server/species.js` | API, Server |
| `GET`, `POST` (species) | `app/api/species/route.js` | API |
| `has`, `rejectReason`, `derivedKwp`, `capacityKwp`, `fillBlanks`, `missingItems`, `showNumber` | `lib/entries.js` | Server, Shared |
| `estimatedQuantity`, `incompleteEstimates` | `lib/entries.js` | Server, Shared |
| `parseBill` | `lib/server/bill-parser.js` | API, Server, Shared |
| `readBill`, `fileKind`, `BillError` | `lib/server/bill-reader.js` | API, Server |
| `POST` (bill) | `app/api/bill/route.js` | API |

### 6.1 Route handlers

#### `POST(request)` in `app/api/calculate/route.js`
- **Parameters:** `request`, a Web `Request`.
- **Returns:** `Promise<Response>` as in [5.1](#51-post-apicalculate).
- **Calls:** `loadFactors`, `calculate`.
- **Errors:** catches `FactorsUnavailable` (503); rethrows anything else.
- **Local helper:** `fail(status, error)` builds `{ error }` with a status.

#### `GET()` in `app/api/species/route.js`
- **Returns:** `Response` with `listSpecies()`.

#### `POST(request)` in `app/api/species/route.js`
- **Parameters:** `request`, a Web `Request`.
- **Returns:** `Promise<Response>` as in [5.2](#52-get-apispecies-and-post-apispecies).
- **Calls:** `speciesPlan`.
- **Errors:** catches `SpeciesInputError` (400); rethrows anything else.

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

### 6.5 Input rules: `lib/entries.js`

**Exports:** `FIELDS` (for each of the 16 keys: `label`, `short`, `unit`, optional `whole`, optional `tip`) and `STEPS` (the five form steps, ordered electricity, kitchen, vehicle, solar, trees, each with `id`, `title`, `icon`, `intro`, `fields`).

| Function | Parameters | Returns | Logic and calls | Used on server |
|---|---|---|---|---|
| `has(values, key)` | object, field key | boolean | Non-blank, passes `rejectReason`, finite number | yes |
| `rejectReason(key, text)` | field key, **string** | `null` or message | Minus sign; whole-number pattern; decimal pattern. `""` returns `null`. Throws for an unknown key | via `has` |
| `derivedKwp(values)` | object | number or `null` | `panels × wp ÷ 1000` when both are valid. Calls `has` | via `capacityKwp` |
| `capacityKwp(values)` | object | number | `derivedKwp`, else 0. A typed total is not accepted | yes |
| `fillBlanks(values)` | object | new object with all 16 keys | Blank values become the field default, else `"0"`; spend, price and estimated fuels stay blank; other keys are dropped | yes |
| `missingItems(values)` | object | array of names | Result-changing items not provided. Calls `has`, `derivedKwp` | no (web review screen) |
| `showNumber(n)` | number | string | Rounds to 3 decimals for display | no |

`LPG_CYLINDER_KG`, `DEFAULT_PANEL_WP` and `FUELS` are also exported from this file.

Messages from `rejectReason`: `Negative values are not allowed.`, `Enter a whole number.`, `Use digits only, with a dot for decimals.`

### 6.6 Species plans: `lib/server/species.js`

Pure: no I/O, no React. Imports the dataset `data/tree-species.json` and `roundUp` from `recommend.js`.

**Exports:** `STRATEGY_SHARE` = `{ "trees-only": 1, "solar-trees": 0.5 }`.

#### `class SpeciesInputError extends Error`
Marks an invalid request so the route can answer 400.

#### `listSpecies()`
- **Returns:** `{ reportingPeriod, unit, datasetSource, notes, species }` with the **active** species.

#### `speciesPlan({ strategy, debit, speciesIds })`
- **Purpose:** plants needed per species so that, together, they cover the strategy's tree target.
- **Parameters:** `strategy` (a key of `STRATEGY_SHARE`), `debit` (number), `speciesIds` (array of strings).
- **Returns:** the response in [5.2](#52-get-apispecies-and-post-apispecies).
- **Logic:** [8.4](#84-species-plantation-plans-strategies-2-and-3).
- **Calls:** `roundUp`.
- **Validation:** throws `SpeciesInputError` for an unknown strategy; a debit that is not a finite number above 0 and at most 1e12; `speciesIds` that is not a non-empty array, contains a non-string, repeats an id, or contains an id that is not an active species (including excluded species and `"__proto__"`).
- **Reuse:** callable by other server-side JavaScript. A mobile app uses it through `POST /api/species`.

### 6.x Methods added in the revision of 15 December 2026

| Method | File | Purpose |
|---|---|---|
| `buildTemplate()` | `lib/server/workbook.js` | Returns the blank workbook as a `Buffer` |
| `readTable(buffer)` | `workbook.js` | Checks size and zip signature, opens the workbook, returns `{ table }` of trimmed text or `{ fileError }` |
| `checkTable(table)` | `workbook.js` | Checks columns and rows; returns `{ total, ready, errors, preview }` or `{ fileError }` ([19.8](#198-workbook-template)) |
| `COLUMNS`, `HEADER`, `MAX_BYTES`, `MAX_ROWS`, `MAX_VALUE` | `workbook.js` | The template definition and limits |
| `assess(ready, factors, excludedRows)` | `lib/server/community.js` | Calculates each household with `calculate()`, then adds up ([19.10](#1910-community-calculation)) |
| `strategies(net, factors)` | `community.js` | Trees Only, Solar Only and Both Combined for a community debit, or `null` |
| `fuelPricesFor({ city })` | `lib/fuel-prices.js` | Prices for a listed city from `data/fuel-prices.json`, or `{ available: false, reason }` |
| `useProfile()`, `saveProfile(p)`, `readProfile()` | `lib/profile.js` | Name, city, district and urban or rural, kept in `sessionStorage` (replaces `lib/assessor-name.js`) |
| `LPG_CHOICES` | `lib/entries.js` | The numbers offered in the LPG dropdown |

Removed: `signedIn`, `check`, `fetchAll`, `jsonBody`, `ApiError`, `getMe`, `requireRole`, `householdFor`, `householdRecords`, `villageOverview`, `cityOverview`, `cleanInputs`, `checkImport`, `parseCsv` and `toCsv`.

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

Existing capacity is always `panels × wp ÷ 1000` (0 if either is missing). LPG mass is `lpgCylinders × 14.2` kg; the 14.2 is a constant in `lib/entries.js`, taken from the household data sheet.

The 5 kg is a **generalised figure for an established tree** over two months, whatever its species or size. This figure says nothing about seedlings.

### 7.3 Net balance

```
E_Net    = E_Total − S_Total
progress = min(S_Total ÷ E_Total, 1)        (1 if E_Total is 0 and S_Total is above 0)
```

### 7.4 Result states

The state depends on what was **typed**, not on blanks counted as zero. "Typed" means present, non-blank and valid.

```mermaid
flowchart TD
  A{"Any of the 7 consumption sources typed?"} -->|no| B{"panels, wp or trees typed?"}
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
| `net-negative` | 0 (the surplus is not shown as a negative) | 1 | null | Net Zero reached: offsets exceed emissions |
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

**Which strategies are returned.** Whenever there is a remaining debit, all three: `treesOnly`, `solarOnly` and `combined`. A home without solar gets them too: its required capacity is the full debit ÷ solar per kWp, and panels use the typed or default (350 Wp) rating. If a typed panel rating of `0` is sent, `panels` is `null` and only the kWp figures are given. (Before the revision of 15 December 2026 the two solar strategies were `null` for homes without solar.) The web app shows all three at once, in the order Trees Only, Solar Only, Both Combined, each with its offset, surplus and remaining debit; each keeps its own species selection.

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

### 8.4 Species plantation plans (Strategies 2 and 3)

An optional refinement of the two tree strategies. It adds nothing to the three strategies and changes none of their figures. It appears in exactly two places on the results page: a **Choose Tree Species** button inside the Trees Only card, and one inside the **50% through trees** sub-card of the Solar + Trees card. The two selections are independent. Solar Only has no such button.

Let `D` be the remaining carbon debit, `T` the strategy's tree target, `N` the number of chosen species, and `Rᵢ` the rate of species `i` in kg CO₂e per tree per two months.

```
T       = D          (Strategy 2, trees only)
T       = D ÷ 2      (Strategy 3, the tree half)
Targetᵢ = T ÷ N                      equal carbon share per species
Treesᵢ  = ceil(Targetᵢ ÷ Rᵢ)         whole plants, always rounded up
Sᵢ      = Treesᵢ × Rᵢ
S_Total = Σ Sᵢ
Surplus = S_Total − T
```

- Carbon values are kept at full precision and shown to 2 decimals. Plant counts are whole numbers.
- `roundUp` ignores floating-point noise below 1e-9, so an exact multiple does not gain a plant.
- The solar half of Strategy 3 is not touched.
- This is a **CO₂ sequestration** estimate only. Oxygen production is not calculated.
- The rates describe **established trees**. They are not seedling growth predictions. The same disclosures are returned in `notes` by the species endpoint.

**Worked example** (House 2, `D = 586.136`, Neem 11.49 and Mango 9.51):

```
Trees only:   T = 586.136, share = 293.068
              Neem  ceil(293.068 ÷ 11.49) = 26  →  298.74
              Mango ceil(293.068 ÷ 9.51)  = 31  →  294.81
              total 57 plants, 593.55 kg, surplus 7.41 kg
Solar + trees: T = 293.068, share = 146.534
              Neem  ceil(146.534 ÷ 11.49) = 13  →  149.37
              Mango ceil(146.534 ÷ 9.51)  = 16  →  152.16
              total 29 plants, 301.53 kg, surplus 8.46 kg
```

### 8.5 Species dataset and research

The dataset is [`data/tree-species.json`](../data/tree-species.json). Each active species has: `id`, `commonName`, `scientificName`, `co2PerTreePerTwoMonths`, `reportingPeriod`, `source`, `publicationYear`, `methodology` and `verification`. The file also lists `excluded` species with a `reason`, which are never selectable. To add or change a species, edit this file only.

#### Active species (6)

| `id` | Common name | Scientific name | kg CO₂e / tree / 2 months |
|---|---|---|---:|
| `indian-almond` | Indian Almond (Badam) | *Terminalia catappa* | 4.75 |
| `banyan` | Banyan (Vad) | *Ficus benghalensis* | 11.67 |
| `false-ashoka` | Ashopalav (False Ashoka) | *Monoon longifolium* | 4.04 |
| `date-palm` | Date Palm | *Phoenix dactylifera* | 11.19 |
| `mango` | Mango | *Mangifera indica* | 9.51 |
| `neem` | Neem | *Azadirachta indica* | 11.49 |

#### Excluded

| Species | Reason |
|---|---|
| Copperpod (*Peltophorum pterocarpum*) | Removed from the list at the project team's request |
| Vilayati Babul (*Prosopis juliflora*) | No rate was supplied, and none could be established from published studies |
| Rain Tree (*Samanea saman*) | As above |
| "Unconfirmed" entry in the original spreadsheet | Its identity is unknown, so it is not included at all |

#### Provenance: please read

- **Source of the rates:** the table supplied by the project team. The original spreadsheet's title, authors, publication year, method and tree-size assumptions were **not provided**, so `publicationYear` is `null` and `methodology` says it is not stated. This is deliberately not filled in with guesses.
- **Period:** all rates are already per two months, the same period as the rest of the application. No conversion was applied.
- **Independent verification:** **not achieved.** The rates are labelled "not independently corroborated" in the data file.

#### Literature check (11 December 2026)

Web searches were made for each species and for the two missing rates. This is a record of what was found, taken from search summaries. **The full papers were not read** (one page was refused, HTTP 403), so none of it is verified detail.

| Finding | Why it cannot confirm or replace the supplied rates |
|---|---|
| A 2025 Porbandar (Gujarat) study of 40 urban tree species reports about 4,477 kg CO₂ "per tree annually" for banyan | That figure equals the tree's stored carbon (1,221.08 kg C) × 3.667, so it is a lifetime stock for a mature tree, not an annual rate |
| An Indian mango orchard study reports 30.78 to 78.30 kg of **carbon** per tree per year (average 50.55) | Carbon, not CO₂ (×3.667), for orchard trees; the range is far from the supplied 9.51 per two months (about 57 per year) |
| An ICAR study of 10-year-old dryland neem reports 31.82 kg C above ground and 17.97 kg C below ground per tree | Total biomass carbon at one age, not an annual rate |
| An Odisha urban study reports 3,355 kg C per tree per year for banyan | Implausibly large and in carbon units; not usable |
| A date palm study reports carbon stocks by palm age (for example 159.5 kg C per mature palm) | Stocks, not annual rates |
| A Surabaya study reports about 255 kg CO₂ stored per *Polyalthia longifolia* tree | Stored CO₂ (this species is the synonym of *Monoon longifolium*), not an annual rate |
| Studies of copperpod disagree on units and tree size | No comparable per-tree figure |
| For *Terminalia catappa*, *Prosopis juliflora* and *Samanea saman* no per-tree annual rate was found | |

Published values mix carbon with CO₂, stored carbon with annual uptake, and trees of very different ages, with results that differ by orders of magnitude. **No source was found that confirms or contradicts any supplied rate, so none was changed.** Prosopis and Samanea were excluded because there is no value to use.

**Second search, 15 December 2026** (Peepal, Jamun, Amla, Tamarind and other local species): no per-tree annual figure was found that states CO₂ rather than carbon, an annual rate rather than a stored total, and tree size or age, consistently enough to use. One Gujarat study reports averages by age for all species together, which is not a species factor. **No species was added.**

Recommended next step: obtain the original spreadsheet's source and method from whoever prepared it, then fill in `source`, `publicationYear` and `methodology` and update `verification`.

---

## 9. Mobile application integration guide

**Changes of 14 December 2026** (update any client written before this): `lpg` (kg) was replaced by `lpgCylinders`; `kwp`, `height` and `dbh` are no longer accepted; `net` is never negative; `solarOnly` and `combined` can be `null`; Copperpod was removed from the species list.

The mobile app should be an **input and display layer**. It sends what the user typed and shows what the server returns. Do not reimplement carbon formulas in the app: a second copy would drift from this one, and factor changes in Supabase would not reach it.

### 9.1 Base URL

There is **no hosted deployment**. Make the base URL a configuration value.

For development, run `npm run build` and `npm start` on a computer with `.env.local` set up (port 3000):

| Where the app runs | Base URL |
|---|---|
| iOS simulator on the same computer | `http://localhost:3000` |
| Android emulator on the same computer | `http://10.0.2.2:3000` |
| Physical phone on the same Wi-Fi | `http://<computer's LAN IP>:3000` |

Plain HTTP is blocked by default on Android and iOS. Allow cleartext traffic for development builds only, and use HTTPS in production. A firewall may need to permit port 3000.

CORS does not affect native requests. It **does** block a web build (for example Expo web) served from another origin; the backend would need CORS headers, which it does not have.

### 9.2 What stays on the server

| Server only | Fine on the client |
|---|---|
| Emission factors and constants | Input validation, to give early feedback |
| Gross, sequestration, net, state | Number formatting and the rounding in [7.5](#75-rounding) |
| All recommendation figures | A preview of `panels × wp ÷ 1000` while typing |

Use `response.method` and `response.sources[].factor` if you want to show formulas, instead of hard-coding numbers.

### 9.3 A minimal client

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
  };
}
```

Usage:

```js
const api = createClient("http://10.0.2.2:3000");
const result = await api.calculate({ kwh: "1424", panels: "12", wp: "350", trees: "5" });
```

With `curl`:

```bash
curl -X POST http://localhost:3000/api/calculate \
  -H "Content-Type: application/json" \
  -d '{"values":{"kwh":"1424","panels":"12","wp":"350","trees":"5"}}'
```

### 9.4 Blank, skipped and zero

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

### 9.5 Input formatting

- Strings of digits with an optional dot: `"14.2"`. Convert a comma decimal separator to a dot **before** sending.
- No thousands separators, units, spaces or signs.
- Whole numbers for `panels` and `trees`.
- Use a numeric keypad, and keep rejected text visible with a message rather than silently deleting characters (deleting `-` would turn `-5` into `5`).
- All usage is for **two months**. Say so on every input screen. A user billed monthly should add two bills.

### 9.6 Interpreting the calculation

| `status` | Show | Do not show |
|---|---|---|
| `none` | "No usage entered" | Any figures |
| `no-consumption` | "No consumption entered", plus solar, tree and total sequestration | Net balance, progress, recommendations |
| `zero-reported` | "Zero emissions reported", totals and breakdown | Anything suggesting an achievement |
| `net-zero` | "Net Zero balance", totals, breakdown, progress | Recommendations |
| `net-negative` | "Net-negative balance", totals, breakdown, progress | Recommendations |
| `debit` | "Carbon debit remaining", totals, breakdown, progress, three strategies | |

Always also:

- If `invalidFields` is not empty, label the result **incomplete** and name those entries.
- Disclose that material usage is not included and blanks count as 0 (`notes`).
- Label recommendations with `recommendations.status`.
- Say that tree figures assume established trees.
- Do not call a result verified or certified.

### 9.7 Loading, empty and error states

| Situation | Suggested handling |
|---|---|
| Calculating | Spinner; the web holds it for at least 1.2 s |
| 400 | A client bug or an absurdly large entry. Show the message |
| 503 | "Nothing was calculated", with Retry. Keep the user's entries |
| 500 or non-JSON | Generic failure with Retry |
| Timeout or offline | "The server could not be reached", with Retry |

Never show cached, sample or locally computed figures in place of a failed response. The app has no offline calculation.

Ignore a response if the user has since edited entries or left the screen.

### 9.8 Response shapes

These declarations summarise the API for the mobile developer. They are documentation only; the project is JavaScript.

```ts
type Status = "none" | "no-consumption" | "zero-reported" | "net-zero" | "net-negative" | "debit";

interface SolarOption { requiredKwp: number; panelWp: number | null; panels: number | null;
  actualKwp: number | null; offset: number; surplus: number; }
interface TreeOption { count: number; sequestration: number; debitCovered: number; surplus: number; }

interface CalculateResponse {
  defaultedFields: { key: string; value: string }[];
  incompleteEstimates: ("petrol" | "diesel" | "cng")[];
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
    emissions: number; excluded: boolean; cylinders?: number; estimated?: boolean; estimate?: { spend: number; price: number } }[];
  recommendations: null | {
    status: string;
    solarOnly: SolarOption | null;
    treesOnly: TreeOption;
    combined: null | { share: number; solar: SolarOption; trees: TreeOption; offset: number; surplus: number };
  };
  invalidFields: { key: string; label: string; entered: string }[];
  blankFieldsCountedAsZero: string[];
  notes: string[];
}

interface Species { id: string; commonName: string; scientificName: string; co2PerTreePerTwoMonths: number;
  reportingPeriod: string; source: string; publicationYear: number | null; methodology: string; verification: string; }
interface SpeciesList { reportingPeriod: string; unit: string; datasetSource: string; notes: string[]; species: Species[]; }

interface SpeciesPlan {
  strategy: "trees-only" | "solar-trees"; debit: number; target: number; speciesCount: number; share: number;
  species: { id: string; commonName: string; scientificName: string; co2PerTreePerTwoMonths: number; reportingPeriod: string;
    targetShare: number; treesRequired: number; sequestration: number }[];
  totals: { trees: number; sequestration: number; surplus: number; coversTarget: boolean };
  notes: string[];
}
```

### 9.9 Tree species plans (Strategies 2 and 3)

Show a **Choose Tree Species** control in exactly two places: inside your Trees Only strategy and inside the tree half of your Solar + Trees strategy. Do not add it to Solar Only, to a separate screen, or anywhere else. Keep the two selections **independent**: choosing Neem in one must not choose it in the other.

1. Call `GET /api/species` once and list the returned species. Never hard-code species or rates in the app, and never show a species that the endpoint does not return.
2. Show for each species: the common name large and bold, the scientific name smaller and in italics underneath, then the rate as "11.49 kg CO₂e / tree / 2 months". Let the user pick one or several, and un-pick.
3. Whenever the selection changes (and is not empty) call `POST /api/species` with:
   - the `strategy` of that location: `"trees-only"` or `"solar-trees"`;
   - `debit`: **`result.net` from `/api/calculate`, unrounded and undivided.** The server halves it for `"solar-trees"`;
   - the selected `speciesIds`.
4. Show per species the common name, scientific name, rate, `treesRequired` and `sequestration`. Then show `target`, `totals.trees`, `totals.sequestration`, `totals.surplus` and whether `totals.coversTarget` is true.
5. Always show the response's `notes`: the figures are estimates for established trees, actual results depend on age, growth, survival, health and climate, and new seedlings do not immediately reach these rates. Never describe the figures as a seedling growth prediction.
6. Do not calculate plant counts in the app. If the user clears the selection, hide the plan; do not call the endpoint with an empty list (it returns 400).
7. Offer the control only when `status` is `debit`, as the strategies themselves are only returned then.
8. Handle a 400 or a failed request by showing a message and a Retry. Ignore a response that arrives after the selection has changed again.

```js
const species = await (await fetch(base + "/api/species")).json();           // list for the checkboxes
const plan = await api.post("/api/species", {                                  // `api.post` as in 9.3
  strategy: "solar-trees", debit: result.net, speciesIds: ["neem", "mango"],
});
```

Add this to the client in [9.3](#93-a-minimal-client) by returning `post` from `createClient` if you want a shared helper.

---

## 10. Request and response examples

Captured from the backend on 10 December 2026. In the shortened examples, `sources` and `method` are omitted for space; they are always present.

### 10.1 Calculate: a carbon debit (House 2)

Request:

```json
{"values":{"kwh":"1424","lpgCylinders":"1","wood":"30","petrol":"40","panels":"12","wp":"350","trees":"5"}}
```

Full response (200):

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 1639.296,
  "sequestration": {"solar": 1028.16, "trees": 25, "total": 1053.16},
  "solarCapacityKwp": 4.2,
  "net": 586.136,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0.6424465136253612,
  "method": {
    "solarPerKwp": 244.8,
    "solarYield": 120,
    "gridFactor": 1.02,
    "periodMonths": 2,
    "treeFactor": 5,
    "lpgCylinderKg": 14.2,
    "defaultPanelWp": 350
  },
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
      "cylinders": 1,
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
      "estimated": false,
      "factor": 2.3,
      "emissions": 92,
      "excluded": false
    },
    {
      "key": "diesel",
      "label": "Diesel",
      "unit": "litres",
      "quantity": 0,
      "estimated": false,
      "factor": 2.7,
      "emissions": 0,
      "excluded": false
    },
    {
      "key": "cng",
      "label": "CNG",
      "unit": "kg",
      "quantity": 0,
      "estimated": false,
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
    "treesOnly": {"count": 118, "sequestration": 590, "debitCovered": 586.136, "surplus": 3.8640000000000327},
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
      "trees": {"count": 59, "sequestration": 295, "debitCovered": 293.068, "surplus": 1.9320000000000164},
      "offset": 637.72,
      "surplus": 51.58400000000006
    }
  },
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["png", "diesel", "cng"],
  "defaultedFields": [],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.2 Calculate: no solar, petrol estimated from spending

```json
{"values":{"kwh":"1680","lpgCylinders":"2","wood":"40","petrolSpend":"1000","petrolPrice":"100"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 1891.2320000000002,
  "sequestration": {"solar": 0, "trees": 0, "total": 0},
  "solarCapacityKwp": 0,
  "net": 1891.2320000000002,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0,
  "recommendations": {
    "status": "Estimate pending methodology approval",
    "solarOnly": null,
    "treesOnly": {"count": 379, "sequestration": 1895, "debitCovered": 1891.2320000000002, "surplus": 3.7679999999998017},
    "combined": null
  },
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["panels", "png", "diesel", "cng", "trees"],
  "defaultedFields": [{"key": "wp", "value": "350"}],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.3 Calculate: nothing entered

```json
{"values":{}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": {"solar": 0, "trees": 0, "total": 0},
  "solarCapacityKwp": 0,
  "net": null,
  "status": "none",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["kwh", "panels", "lpgCylinders", "png", "wood", "petrol", "diesel", "cng", "trees"],
  "defaultedFields": [{"key": "wp", "value": "350"}],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.4 Calculate: only offsets entered

```json
{"values":{"panels":"4","trees":"2"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": {"solar": 342.71999999999997, "trees": 10, "total": 352.71999999999997},
  "solarCapacityKwp": 1.4,
  "net": null,
  "status": "no-consumption",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["kwh", "lpgCylinders", "png", "wood", "petrol", "diesel", "cng"],
  "defaultedFields": [{"key": "wp", "value": "350"}],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.5 Calculate: explicit zero

```json
{"values":{"kwh":"0"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 0,
  "sequestration": {"solar": 0, "trees": 0, "total": 0},
  "solarCapacityKwp": 0,
  "net": 0,
  "status": "zero-reported",
  "netZeroOrBetter": false,
  "progress": null,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["panels", "lpgCylinders", "png", "wood", "petrol", "diesel", "cng", "trees"],
  "defaultedFields": [{"key": "wp", "value": "350"}],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.6 Calculate: net-negative

```json
{"values":{"kwh":"10","panels":"20","wp":"250"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 10.2,
  "sequestration": {"solar": 1224, "trees": 0, "total": 1224},
  "solarCapacityKwp": 5,
  "net": 0,
  "status": "net-negative",
  "netZeroOrBetter": true,
  "progress": 1,
  "recommendations": null,
  "invalidFields": [],
  "blankFieldsCountedAsZero": ["lpgCylinders", "png", "wood", "petrol", "diesel", "cng", "trees"],
  "defaultedFields": [],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.7 Calculate: an invalid entry

```json
{"values":{"kwh":"100","lpgCylinders":"-3"}}
```

```json
{
  "period": "2 months",
  "unit": "kg CO2e per 2 months",
  "gross": 102,
  "sequestration": {"solar": 0, "trees": 0, "total": 0},
  "solarCapacityKwp": 0,
  "net": 102,
  "status": "debit",
  "netZeroOrBetter": false,
  "progress": 0,
  "recommendations": {
    "status": "Estimate pending methodology approval",
    "solarOnly": null,
    "treesOnly": {"count": 21, "sequestration": 105, "debitCovered": 102, "surplus": 3},
    "combined": null
  },
  "invalidFields": [{"key": "lpgCylinders", "label": "LPG cylinders used", "entered": "-3"}],
  "blankFieldsCountedAsZero": ["panels", "png", "wood", "petrol", "diesel", "cng", "trees"],
  "defaultedFields": [{"key": "wp", "value": "350"}],
  "incompleteEstimates": [],
  "notes": [
    "Material usage is not included because no material quantities or emission factors were supplied.",
    "Fields left blank are counted as 0."
  ]
}
```

### 10.8 Species: the list

`GET /api/species`. Only the first two of the six species are shown; the others have the same shape.

```json
{
  "reportingPeriod": "2 months",
  "unit": "kg CO2e per tree per 2 months",
  "datasetSource": "Species table supplied by the Carbon Chain project team. The original spreadsheet's title, authors, year and method were not provided with it.",
  "notes": [
    "CO2 sequestration only. Oxygen production is not calculated.",
    "Figures are estimates based on the stated established-tree sequestration rates.",
    "Actual sequestration depends on tree age, growth, survival, health, local climate and environmental conditions.",
    "Newly planted seeds or seedlings do not immediately reach the rate of an established tree."
  ],
  "species": [
    {
      "id": "indian-almond",
      "commonName": "Indian Almond (Badam)",
      "scientificName": "Terminalia catappa",
      "co2PerTreePerTwoMonths": 4.75,
      "reportingPeriod": "2 months",
      "source": "Supplied by the project team (species spreadsheet)",
      "publicationYear": null,
      "methodology": "Not stated in the supplied spreadsheet. Tree size and age are not stated.",
      "verification": "Not independently corroborated. The literature search found no comparable per-tree figure for a two-month period."
    },
    {
      "id": "banyan",
      "commonName": "Banyan (Vad)",
      "scientificName": "Ficus benghalensis",
      "co2PerTreePerTwoMonths": 11.67,
      "reportingPeriod": "2 months",
      "source": "Supplied by the project team (species spreadsheet)",
      "publicationYear": null,
      "methodology": "Not stated in the supplied spreadsheet. Tree size and age are not stated.",
      "verification": "Not independently corroborated. Published figures found are stored carbon or per-tree totals for mature trees and are not comparable."
    }
  ]
}
```

### 10.9 Species: plantation plans

Strategy 2, Neem and Mango (House 2, `debit` is `net`):

```json
{ "strategy": "trees-only", "debit": 586.136, "speciesIds": ["neem", "mango"] }
```

```json
{
  "strategy": "trees-only",
  "debit": 586.136,
  "target": 586.136,
  "speciesCount": 2,
  "share": 293.068,
  "species": [
    {
      "id": "neem",
      "commonName": "Neem",
      "scientificName": "Azadirachta indica",
      "co2PerTreePerTwoMonths": 11.49,
      "reportingPeriod": "2 months",
      "targetShare": 293.068,
      "treesRequired": 26,
      "sequestration": 298.74
    },
    {
      "id": "mango",
      "commonName": "Mango",
      "scientificName": "Mangifera indica",
      "co2PerTreePerTwoMonths": 9.51,
      "reportingPeriod": "2 months",
      "targetShare": 293.068,
      "treesRequired": 31,
      "sequestration": 294.81
    }
  ],
  "totals": {"trees": 57, "sequestration": 593.55, "surplus": 7.413999999999987, "coversTarget": true},
  "notes": [
    "CO2 sequestration only. Oxygen production is not calculated.",
    "Figures are estimates based on the stated established-tree sequestration rates.",
    "Actual sequestration depends on tree age, growth, survival, health, local climate and environmental conditions.",
    "Newly planted seeds or seedlings do not immediately reach the rate of an established tree."
  ]
}
```

Strategy 3, three species (the target is half the debit):

```json
{ "strategy": "solar-trees", "debit": 586.136, "speciesIds": ["neem", "banyan", "date-palm"] }
```

```json
{
  "strategy": "solar-trees",
  "debit": 586.136,
  "target": 293.068,
  "speciesCount": 3,
  "share": 97.68933333333332,
  "species": [
    {
      "id": "neem",
      "commonName": "Neem",
      "scientificName": "Azadirachta indica",
      "co2PerTreePerTwoMonths": 11.49,
      "reportingPeriod": "2 months",
      "targetShare": 97.68933333333332,
      "treesRequired": 9,
      "sequestration": 103.41
    },
    {
      "id": "banyan",
      "commonName": "Banyan",
      "scientificName": "Ficus benghalensis",
      "co2PerTreePerTwoMonths": 11.67,
      "reportingPeriod": "2 months",
      "targetShare": 97.68933333333332,
      "treesRequired": 9,
      "sequestration": 105.03
    },
    {
      "id": "date-palm",
      "commonName": "Date Palm",
      "scientificName": "Phoenix dactylifera",
      "co2PerTreePerTwoMonths": 11.19,
      "reportingPeriod": "2 months",
      "targetShare": 97.68933333333332,
      "treesRequired": 9,
      "sequestration": 100.71
    }
  ],
  "totals": {"trees": 27, "sequestration": 309.15, "surplus": 16.081999999999994, "coversTarget": true},
  "notes": [
    "CO2 sequestration only. Oxygen production is not calculated.",
    "Figures are estimates based on the stated established-tree sequestration rates.",
    "Actual sequestration depends on tree age, growth, survival, health, local climate and environmental conditions.",
    "Newly planted seeds or seedlings do not immediately reach the rate of an established tree."
  ]
}
```

### 10.10 Errors

| Endpoint | Body | Status | `error` |
|---|---|---|---|
| `/api/calculate` | `not json` | 400 | `Send a JSON body shaped like { "values": { ... } }.` |
| `/api/calculate` | `{"values":[]}` | 400 | `Send a JSON body shaped like { "values": { ... } }.` |
| `/api/calculate` | `{"values":{"kwh":"178000... (309 digits)"}}` | 400 | `An entry is too large to calculate.` |
| `/api/species` | `{"strategy":"solar-only","debit":100,"speciesIds":["neem"]}` | 400 | `strategy must be one of: trees-only, solar-trees.` |
| `/api/species` | `{"strategy":"trees-only","debit":0,"speciesIds":["neem"]}` | 400 | `debit must be a number above 0 and no more than 1e12.` |
| `/api/species` | `{"strategy":"trees-only","debit":100,"speciesIds":[]}` | 400 | `speciesIds must be a list with at least one species id.` |
| `/api/species` | `{"strategy":"trees-only","debit":100,"speciesIds":["neem","neem"]}` | 400 | `speciesIds must not repeat a species.` |
| `/api/species` | `{"strategy":"trees-only","debit":100,"speciesIds":["oak"]}` | 400 | `Unknown species id: oak` |
| `/api/species` | `{"strategy":"trees-only","debit":100,"speciesIds":["rain-tree"]}` | 400 | `Unknown species id: rain-tree` |
| `/api/species` | `{"strategy":"trees-only","debit":100,"speciesIds":[5]}` | 400 | `speciesIds must contain only text ids.` |
| `/api/species` | `not json` | 400 | `Send a JSON body.` |

503, captured during a simulated Supabase outage:

```json
{ "error": "The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later." }
```

---

## 11. Validation and error handling

### 11.1 Where validation happens

| Layer | Calculate |
|---|---|
| Web form | `rejectReason` per field; shows a message, keeps the text |
| API | Body shape only; field errors are **reported, not rejected** |
| Database | `check (factor >= 0)` |

### 11.2 Status codes

| Code | Meaning | Retry? |
|---|---|---|
| 200 | Calculated (check `invalidFields`) | |
| 204 | Reply to `OPTIONS` | |
| 400 | Bad request | Only after changing the input |
| 405 | Wrong method | No |
| 500 | Unexpected server error | Once, then report |
| 503 | Factors unavailable | Yes, later |

### 11.3 Known edge cases

These are current behaviour, recorded so they do not surprise you. None affects realistic household values.

- No upper limit on calculation inputs. A value long enough to overflow a JavaScript number is invalid; totals that overflow give 400; values just below that return enormous but valid figures.
- A vanishingly small non-zero `wp` can make `panels` infinite, which JSON writes as `null`. Limit panel wattage to a sensible range in the app.
- `/api/calculate` accepts any JSON number it can print without an exponent.
- No request size limit is set by the application.

### 11.4 Species endpoint validation

`/api/species` refuses a bad request completely, with status 400 and one message:

| Rule | Message |
|---|---|
| Body is not a JSON object | `Send a JSON body.` |
| `strategy` not `trees-only` or `solar-trees` | `strategy must be one of: trees-only, solar-trees.` |
| `debit` not a number above 0 and at most 1e12 (so no strings, zero, negatives, NaN or Infinity) | `debit must be a number above 0 and no more than 1e12.` |
| `speciesIds` empty or not an array | `speciesIds must be a list with at least one species id.` |
| `speciesIds` holds a non-string | `speciesIds must contain only text ids.` |
| `speciesIds` repeats an id | `speciesIds must not repeat a species.` |
| An id that is not an active species (including excluded species) | `Unknown species id: <id>` (the id is cut to 40 characters) |

---

## 12. Testing and verification

### 12.1 Tests in the repository

| Suite | File | Command | Needs | Latest result (15 December 2026) |
|---|---|---|---|---|
| Calculation unit tests | `tests/calculation.test.mjs` | `npm test` | Node only | **50 of 50 pass** |
| API integration tests | `tests/api.test.mjs` | `npm run test:api` | Running server and Supabase | **11 of 11 pass** |
| Browser tests | **not in the repository** | | | see 13.3 |

`tests/factors.mjs` reads the factors out of `db/seed.sql`, so unit tests check the seeded values. They do **not** check the live database; the API tests do.

```bash
npm test
npm run build && npm start          # terminal 1
npm run test:api                    # terminal 2
BASE_URL=http://host:3000 npm run test:api   # another server (Git Bash or macOS/Linux)
```

### 12.2 What is covered

**Unit (54):** seed values; all seven factors; House 1 and 2 nets; result states; invalid entries including objects; entry helpers; solar capacity from panels × Wp; LPG cylinders; surplus reported as 0; all three strategies offered with or without solar; panel rounding and default; bill parser; periods; **workbook template matches the calculator fields; blank cells kept apart from an entered 0; missing, invalid, negative, duplicate, empty, solar-only and incomplete-estimate rows all reported; bad files refused; community totals equal the sum of the households; averages; localities; a community is not one household times a count; community strategies; fuel price file has no invented values**; translations (every string in three languages, same placeholders, correct script); database access rules of the unused `community.sql` on an embedded Postgres.

**API (16):** pages respond (including `/assess`, `/assess/community`, `/plantation`); live calculation for both houses; bad calculate requests and 405; species list and plans; bill upload and bad files; panel default and fuel estimate; **template download; workbook validate then calculate with live factors; rejected requests (wrong file, bad details, bad period, no valid rows, 413 over 5 MB, no file, unknown column); privacy (no route returns an earlier upload, nothing left in the temp folder, no file or database writes in the community code); removed routes return 404**; organisations list.

**Not covered by automated tests:** the `loadFactors` failure paths, Supabase permissions, and all interface behaviour.

### 12.3 Checks run outside the repository

These were done with temporary scripts during development. They cannot be rerun from this repository; add them if you need them repeatable.

- **Browser journey, 15 December 2026** (85 checks, `tests/browser-journey.mjs`, rerunnable, real server and Supabase factors, made-up workbook): home → assessment choice → name → five steps (LPG dropdown 1 to 10 and "28.4 kg LPG", vehicle cards, estimate, actual-quantity priority, edited price, incomplete diesel estimate) → results with all three strategies in order → report title with and without a name; village flow: details, template link, bad file, preview with errors, calculate, totals, no household rows in the report; language kept across navigation, back and reload; no leftover English in Gujarati and Hindi; fixed language selector does not move or overlap at phone width; no sideways scroll; no console errors. All passed.
- **Removed with the account workflow:** the 37-check browser run of 15 December 2026 for dashboards. The 14 December language run and the 15 December input run were written for the earlier screens (LPG as a typed field, one strategy at a time, a link instead of a button for the estimate); their checks that still apply are covered by the journey above.
- **Browser run, input features, 15 December 2026** (41 checks, temporary script, **synthetic** bill pictures): default and editable panel capacity, OCR of a picture, review and edit, adding a second bill, amount-only bill leaves units empty, bad file, manual entry, fuel estimate and precedence, results and report labels, translated tab titles across navigation, reload and back, phone width, no console errors. All passed.
- **Browser run, languages and PDF, 14 December 2026** (41 checks, temporary script: every screen in Gujarati and Hindi with no leftover English words, saved language across pages, Save as PDF, report contents, PDFs rendered in three languages, phone width, no console errors): all passed.
- **Browser run, 14 December 2026** (17 checks, temporary script: step order, removed fields, calculated solar total, cylinder conversion, negative input, radio selection, hidden solar strategies, surplus shown as 0, species list, phone width): all passed.
- **Browser run, general** (headless Edge, 16 checks: navigation, negative input, five result states, three strategies, phone width, console errors): all passed on 12 December 2026.
- **Browser run, species** (39 checks: exactly two Choose Tree Species buttons, none in Solar Only, calculator, landing or onboarding pages; expand and collapse; single and multiple selection and deselection; Strategy 2 and 3 plans; independent selections; Strategy 1 text unchanged after all interactions; no panel for net-negative, offsets-only or empty results; phone width): all passed on 12 December 2026.
- **Live permission check:** update with the publishable key refused.

### 12.4 Reproducing a Supabase outage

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

Result on 10 December 2026: `/api/calculate` returned 503 after about 7 seconds with no figures.

---

## 13. Security and deployment

### 13.1 What is in place

- Only a publishable Supabase key is used; it can only read ten reference values.
- Row Level Security is enabled and writes are refused.
- Calculation and database code is not in the browser bundle (checked after building).
- `.env.local` and PDF files are listed in `.gitignore`.
- Household entries and uploaded workbooks are not stored or logged. The community route reads the workbook from memory and discards it with the request ([19.9](#199-privacy)).
- `npm audit` reported no known vulnerabilities on 10 December 2026.
- The species dataset is a public data file. It is sent to the browser, which lists species from it, and contains no secrets. `/api/species` has the same missing authentication and rate limiting as `/api/calculate`.

### 13.2 What is missing

| Gap | Risk | Before production |
|---|---|---|
| No authentication | Anyone who can reach the server can calculate and upload files | Add rate limits and, if needed, sign-in before a public deployment |
| No rate limiting | Each calculation queries Supabase; easy to exhaust quotas | Limit at a proxy or in middleware; consider caching factors |
| No CORS headers | Other web origins are blocked | Add only if a web client needs it |
| No request size or value limits | Wasteful requests | Add limits |
| No security headers configured | | Configure at the host |
| No HTTPS by itself | Traffic readable on the network | Terminate TLS at the host |
| No monitoring or health endpoint | Failures go unnoticed | Add |

The source spreadsheet contains household names. Keep it out of any shared or public repository.

### 13.3 Deployment

There is **no deployment configuration** in the project (no Dockerfile, CI or hosting file) and nothing has been deployed. It is a standard Next.js app:

1. Use Node.js 20.9 or later.
2. Create the database with `db/schema.sql` then `db/seed.sql` in the Supabase SQL Editor.
3. Set both environment variables **before building**.
4. `npm ci`, then `npm run build`, then `npm start` (set `PORT` or use `npm start -- -p 8080` to change the port).
5. Put HTTPS in front.
6. Run `npm run test:api` against the deployed URL.

### 13.4 Production readiness checklist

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
- Oxygen production data has not been supplied.
- The species table's original source (title, authors, year, method and tree size) was not provided. The six rates are labelled as supplied and **not independently verified**; the literature check could not confirm or replace them ([8.5](#85-species-dataset-and-research)).
- No rate could be established for Prosopis juliflora or Samanea saman, so they are not selectable.

---

## 14. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| 503 from calculate | `.env.local` missing, or built before it was set | Fill it in and **rebuild** |
| 503, log says `Could not find the table` | Schema not run | Run `schema.sql`, then `seed.sql` |
| 503, log says `Missing factors: ...` | Rows missing or NULL | Run `seed.sql` |
| 503 after working before | Supabase project paused or unreachable | Check the Supabase dashboard |
| 500 from calculate | For example a malformed URL variable | Check the value starts with `https://`, rebuild, read the server log |
| Every result says "No usage entered" | Keys misspelled, or values nested wrongly | Body must be `{"values":{...}}` with the keys in [5.1](#51-post-apicalculate) |
| Everything is "Zero emissions reported" | The client sends auto-filled zeros | See [9.4](#94-blank-skipped-and-zero) |
| An entry is ignored | Comma, space, sign, or a decimal in a whole-number field | See `invalidFields` |
| Panel count is `null` | `wp` blank, zero or invalid | Ask for the panel rating |
| 400 from `/api/species` | Empty, repeated or unknown `speciesIds`, a `debit` of 0 or less, or a wrong `strategy` | See [11.4](#114-species-endpoint-validation) |
| A species is missing from the list | It is excluded or not in `data/tree-species.json` | See [8.5](#85-species-dataset-and-research) |
| Mobile app cannot connect | Wrong host, cleartext blocked, or firewall | See [9.1](#91-base-url) |
| Web build of the app is blocked | No CORS headers | See [9.1](#91-base-url) |
| `Cannot find package 'server-only'` | `lib/server/factors.js` imported outside Next.js | Use the API instead |
| Port 3000 in use | Another server running | `npm start -- -p 3001` |

Server-side messages appear in the terminal running `npm start` or `npm run dev`.

---

## 15. Glossary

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
| Established tree | A grown tree, assumed to absorb 5 kg CO₂e per two months |
| Species plan | The number of plants of each chosen species needed to cover a strategy's tree target |
| Tree target | The carbon the trees must cover: the whole debit (Strategy 2) or half of it (Strategy 3) |
| RLS | Row Level Security, PostgreSQL's per-row access rules |
| Publishable key | Supabase's public, limited client key |

---

## 16. Localisation

The interface is available in **English, Gujarati and Hindi**. The API is unchanged and always answers in English; each client translates what it displays.

> The Gujarati and Hindi texts were written for this project and have **not been reviewed by a native speaker**.

### 16.1 Parts

| File | Role | Reusable by mobile |
|---|---|---|
| `lib/i18n/messages.json` | Every translatable string: `{ "English text": { "gu": "…", "hi": "…" } }` | **Yes, use it as is** |
| `lib/i18n/translate.js` | Lookup and placeholders. No React | **Yes**, in a JavaScript app |
| `components/i18n/LanguageProvider.js` | Web: current language, `useT()`, `<T k>` | No |
| `components/i18n/LanguageSwitcher.js` | Web: the three-button switch | No |

### 16.2 Methods

| Method | Signature | Behaviour |
|---|---|---|
| `LANGUAGES` | constant | `[{ code: "en"\|"gu"\|"hi", name, locale }]` |
| `lookup(lang, text)` | strings | Translation, or the English text if missing |
| `parts(lang, text, params)` | | Translation split at `{name}` placeholders, with `params` substituted. Lets a client insert styled elements |
| `translate(lang, text, params)` | | `parts(...)` joined to a string |
| `LanguageProvider`, `useLanguage()` | web | Holds `lang`; saves it in `localStorage` under `carbon-chain-language`; sets `<html lang>` |
| `useT()` | web | Returns `t(text, params)` |
| `T({ k })` | web | `t(k)` as an element, for server components |

### 16.3 Rules

- The **key is the English sentence**. Placeholders such as `{n}` must appear in all three.
- What is translated: interface text, field labels and hints, validation messages, result wording, strategy names, species common names, the report.
- Not translated: the brand name, unit symbols (`kWh`, `Wp`, `kWp`, `SCM`), formula names (`E_Net`, `E_Total`, `S_Total`), scientific names, and digits.
- The browser tab title and meta description are translated in the browser (see [16.6](#166-tab-titles-and-consistency)). The server-rendered metadata, which search engines read, is English.
- The server renders English first; the saved language applies as soon as the page loads.

### 16.4 Using the translations in the mobile app

API responses carry English strings. Pass them through `translate`:

| Response value | Translate |
|---|---|
| `sources[].label`, `invalidFields[].label` | yes |
| `recommendations.status` | yes |
| `status` (a code) | map to the wording in [9.6](#96-interpreting-the-calculation), then translate |
| species `commonName` | yes (never the scientific name) |
| `error` | yes; known messages are in the file, others fall back to English |
| `notes` | not in the message file; show your own translated disclosures |

```js
import { translate } from "./translate.js";   // copy translate.js and messages.json together
translate("gu", "Step {n} of 5", { n: 2 });   // "5 માંથી પગલું 2"
```

To change or add a string, edit `messages.json` and run `npm test`, which fails on a missing language, a wrong script or a mismatched placeholder.

### 16.5 Fonts

The web app loads Noto Sans Gujarati and Noto Sans Devanagari (only when needed). A mobile app must use fonts that shape these scripts; letter spacing should not be tightened.

### 16.6 Tab titles and consistency

`LanguageProvider` exports `PAGE_TITLES` (by path) and `PAGE_DESCRIPTION`. An effect sets `document.title` and the description for the current path and language, and a `MutationObserver` on `<head>` re-applies them when Next.js writes the English metadata during navigation. The choice is stored in `localStorage`, so it survives reloads and navigation, and a `storage` listener updates other open tabs. A new page must be added to `PAGE_TITLES`.

A mobile app should likewise keep one saved language setting and apply it to screen titles.

---

## 17. PDF export

### 17.1 How it works

**Save as PDF** (household, village and city results) opens a **preview page**, `/report`. Nothing is printed or downloaded at that point. The page shows the actual report, a file-name box and two buttons: **Back to Results** and **Download PDF**. No server and no API endpoint is involved; the PDF is built in the browser.

```mermaid
flowchart LR
  A["Results page"] -->|Save as PDF| S["sessionStorage: carbon-chain-report"]
  S --> P["/report preview<br/>Report.js or CommunityReport.js"]
  P -->|rename| F["lib/filename.js"]
  P -->|Download PDF| G["lib/pdf-export.js"]
  G --> PDF["A4 PDF with the chosen file name"]
  P -->|Back to Results| B["calculator or community page<br/>restored from sessionStorage, no recalculation"]
```

- `Report` (household) and `CommunityReport` (village or city) render the report as an ordinary element, `#report-sheet`, 794 px wide (A4 at 96 dpi). The preview shows that element and the PDF is a capture of that same element (`html2canvas-pro`, then `jsPDF`, split into A4 pages that avoid cutting a table row or paragraph, `lib/pdf-pages.js`). So the preview and the PDF match, and Gujarati and Hindi are drawn by the browser exactly as on screen. The old print styles and `window.print()` were removed.
- **File name.** The box starts as `Carbon_Chain_<name>_Report.pdf` (`Carbon_Chain_<place>_Village_Report.pdf` or `..._City_Report.pdf`). `cleanFilename` removes characters not allowed in file names (`< > : " / \ | ? *` and control characters), turns spaces into underscores, drops a typed `.pdf` and adds it again, trims dots, avoids names Windows reserves (CON, NUL and similar), limits the length and keeps Gujarati and Hindi letters. An empty result is refused with a message and nothing is downloaded. The file name never changes the report's title.
- **Keeping the result.** The household result and the choices made on the page (strategy button, ticked species) are kept in `sessionStorage` (`carbon-chain-results`, with `extras`). A village or city result is kept in `carbon-chain-community-results` **without household rows and without values from rejected rows**; the restored page says the household table is not kept. The report payload (`carbon-chain-report`) holds totals only. These stay in the browser tab, are never sent anywhere and vanish when the tab is closed.
- Libraries: `html2canvas-pro` 2.6.6 and `jspdf` 4.2.1, loaded only when Download PDF is pressed. `npm audit` reports no vulnerabilities.

### 17.2 Report contents

Carbon Chain heading, the report title (with the person's name when given), date and reporting period (two months; the village or city period is the one chosen), location (household: place, district, state from the assessment profile; village or city: name, district, state), gross emissions, breakdown by category, solar offset, tree sequestration, net debit and progress towards Net Zero, every field with what was entered (household), the strategies available and, when one was chosen on the results page, "Selected strategy: ...", any species plans the user built, and method and limitations. The language is the one selected on screen.

### 17.3 For the mobile app

The web report cannot be called from outside the browser. A mobile app must build its own PDF from the same `/api/calculate` and `/api/species` responses (for example from an HTML template), using `messages.json` for wording. It must not recalculate any figure.

### 17.4 Limitations

- The PDF is made of page pictures, so its text cannot be selected or searched, and the files are larger (about 0.6 to 0.9 MB for two or three pages).
- The file is saved by the browser's normal download, in the folder and with whatever "ask where to save" setting the browser has. If creating the file fails the page says "The PDF could not be created".
- The preview needs the report kept in this tab; opening `/report` directly shows "There is no report to preview".
- WhatsApp and email sharing were removed with the account workflow.

---

## 18. Input features

### 18.1 `POST /api/bill`

**Source:** `app/api/bill/route.js`. Reads an electricity bill and returns what it found, for the user to check. It does **not** calculate anything or fill in `/api/calculate`.

**Request:** `multipart/form-data` with one part named `file`.

| Rule | Value |
|---|---|
| Types | JPG, PNG, WebP, PDF, decided from the file's first bytes |
| Size | at most 5 MB |
| PDF | at most 3 pages, containing real text. Scanned PDFs are refused; send a photo |
| Language | English text. Gujarati-only bills are not read |

```bash
curl -X POST http://localhost:3000/api/bill -F "file=@bill.jpg"
```

**Execution flow:**

```mermaid
flowchart TD
  A["POST /api/bill"] --> B{"file present and at most 5 MB?"}
  B -->|no| E["400 or 413"]
  B -->|yes| C["readBill: fileKind"]
  C -->|unknown| U["415"]
  C -->|pdf| P["unpdf: text of up to 3 pages"]
  C -->|image| O["tesseract.js OCR, 45 s limit"]
  P --> Q["parseBill"]
  O --> Q
  Q --> R["200: fields, candidates, warnings"]
```

**Response 200** (captured from a synthetic test bill):

```json
{
  "source": "pdf-text",
  "confidence": null,
  "fields": {
    "unitsKwh": {"value": 412, "line": "Units Consumed: 412"},
    "period": {
      "start": "2026-09-01",
      "end": "2026-10-31",
      "days": 61,
      "line": "Billing Period: 01-09-2026 to 31-10-2026"
    },
    "amountPayable": {"value": 2845.5, "line": "Net Amount Payable Rs. 2,845.50"},
    "tariff": {"value": "RGPR", "line": "Tariff: RGPR"}
  },
  "unitCandidates": [],
  "warnings": []
}
```

| Field | Meaning |
|---|---|
| `source` | `"ocr"` (picture) or `"pdf-text"` |
| `confidence` | OCR confidence 0–100, or `null` for PDF text |
| `fields.unitsKwh` | `{ value, line }` or `null`. `line` is the bill text it came from |
| `fields.period` | `{ start, end, days, line }` or `null`; dates as `YYYY-MM-DD` |
| `fields.amountPayable`, `fields.tariff` | `{ value, line }` or `null` |
| `unitCandidates` | Filled when different units figures were found; `unitsKwh` is then `null` |
| `warnings` | Codes below |

| Warning | Meaning |
|---|---|
| `units_not_found` | No units. The user must type them |
| `units_ambiguous` | Choose among `unitCandidates` |
| `units_unlabelled` | Taken from a bare "NNN kWh" |
| `period_not_found` | Billing period unknown |
| `one_month_bill` | Under 46 days: add the other month |
| `long_period` | Over 75 days |
| `low_confidence` | OCR confidence under 60 |

**Errors** are `{ "error", "code" }`:

| Status | `code` |
|---|---|
| 400 | `no_file`, `unreadable`, `too_many_pages` |
| 413 | `too_large` |
| 415 | `unsupported_type` |
| 422 | `scanned_pdf` |
| 504 | `timeout` |

**Units are never worked out from the amount payable** or from meter readings. A total includes fixed charges, taxes, subsidies and slab rates.

#### Methods

| Method | File | Behaviour |
|---|---|---|
| `parseBill(text)` | `bill-parser.js` | Pure. Returns `{ fields, unitCandidates, warnings }`. Looks for labels such as "Units Consumed"; ignores lines about averages, previous periods, rates and load |
| `readBill(bytes)` | `bill-reader.js` | Detects the type, gets text (`unpdf` or `tesseract.js`), calls `parseBill`, adds `source` and `confidence` |
| `fileKind(bytes)` | `bill-reader.js` | `"pdf"`, `"image"` or `null` |
| `class BillError` | `bill-reader.js` | `code`, `message`, HTTP `status` |
| `MAX_BYTES`, `MAX_PDF_PAGES` | `bill-reader.js` | 5 MB, 3 |

**Dependencies:** `tesseract.js` 7.0.0, `@tesseract.js-data/eng` 1.0.0 (the model, installed with the app, so no internet is needed), `unpdf` 3.1.0. `next.config.mjs` lists `tesseract.js` in `serverExternalPackages`. The host must run a normal Node.js process; OCR may exceed the limits of small serverless plans.

**Privacy:** the file is held in memory for the request only. It is not written to disk, stored or logged. Only the matched lines are returned.

#### Mobile integration

1. Send the photo or PDF as above. Resize very large camera photos below 5 MB, keeping text sharp.
2. Show each field **editable**, with its `line`, and every warning.
3. Fill the consumption field only after the user confirms. Offer to add to a value already entered (two monthly bills).
4. Keep manual entry available at all times.
5. Send only `kwh` to `/api/calculate`; the period, amount and tariff are for the user's information.

```js
const form = new FormData();
form.append("file", { uri, name: "bill.jpg", type: "image/jpeg" }); // React Native
const res = await fetch(base + "/api/bill", { method: "POST", body: form }); // no Content-Type header
const bill = await res.json();
```

### 18.2 Defaults and configuration

| Variable | Default | Effect |
|---|---|---|
| `NEXT_PUBLIC_DEFAULT_PANEL_WP` | 350 | Used when `wp` is blank |
| `NEXT_PUBLIC_LPG_CYLINDER_KG` | 14.2 | kg per LPG cylinder |

Set in `.env.local` and rebuild. A missing or non-positive value gives the default.

- A blank `wp` is counted as the default by the server and listed in `defaultedFields`. A typed value, including `0`, is used as typed.
- The default alone is not an entry: an empty form is still `none`.
- A client should **show** 350 in the field but **not send it** unless the user typed it.
- Solar capacity is `panels × wp ÷ 1000`. Because of the default, entering only a panel count now counts as having solar.

### 18.3 Fuel estimate from money spent

```
estimated quantity = money spent ÷ price per litre (CNG: per kg)
```

Precedence for each of petrol, diesel and CNG:

| Sent | Used | `estimated` |
|---|---|---|
| a valid quantity (including `0`) | the quantity | false |
| no valid quantity; spend and a price above 0 | spend ÷ price | true |
| spend or price only, or price 0 | 0, and the fuel is listed in `incompleteEstimates` | false |
| nothing | 0 | false |

- Spend must cover the same **two months**. The server uses only the price it is sent. The web app looks the price up itself for the assessment city ([19.5](#195-fuel-prices-and-the-vehicle-cards)) and sends it with the amount spent; the user never sees or types it.
- Spend and price are validated like other numbers; invalid ones appear in `invalidFields`.
- `estimatedQuantity(values, fuel)` returns the number or `null`. `incompleteEstimates(values)` returns the fuel list. Both are pure, in `lib/entries.js`.
- Clients must label each figure as entered or estimated, using `sources[].estimated`.

### 18.4 Known limitations

- Bill reading has been tested only with synthetic bills. Real layouts from Gujarat suppliers have not been tried, so expect missed fields until the labels are tuned on samples.
- Electricity can be estimated from money spent only through the tariff estimate in [19.14](#1914-electricity-estimate-from-money-spent); it is approximate.
- A price that changed during the two months gives an approximate quantity.

---

## 19. Guided journey and community assessment

This chapter replaces the earlier account, dashboard and CSV-import design. Revision of 15 December 2026.

### 19.1 The journey

```mermaid
flowchart LR
  A["/ Onboarding"] --> B["/home"]
  B -->|Calculate Your Carbon Footprint| C["/assess<br/>choose assessment"]
  C -->|Individual / Household<br/>optional name| D["/calculator<br/>five steps"]
  D --> E["Results and<br/>three strategies"]
  E --> F["Save as PDF<br/>Name's Carbon Footprint Report"]
  C -->|Village / City| G["/assess/community"]
  G --> H["Village or city<br/>details"]
  H --> I["Upload Excel"]
  I --> J["Check and preview"]
  J -->|Confirm| K["Results"]
  K --> L["Save as PDF<br/>community report"]
  D -. Back to Home .-> B
  G -. Back to Home .-> B
```

| Route | Purpose |
|---|---|
| `/` | Onboarding (unchanged) |
| `/home` | Landing page; one primary button, "Calculate Your Carbon Footprint" |
| `/assess` | Two choices. The household card asks for an optional name, the city or village, the district and whether the home is in a city or a Gram Panchayat village |
| `/calculator` | The five steps, review and results (calculation unchanged) |
| `/assess/community` | Village or city workflow |
| `/plantation` | Find Plantation Organisations & Nurseries Near You; linked from the recommendations |

There is **no navigation bar**. Every page after the home page has a "Back to Home" link (except the bottom of the results and report pages, where it was removed; the page header and the Edit / Save as PDF / Start again buttons remain) that does not depend on the browser's Back button. The language selector is rendered once in `app/layout.js`, `position: fixed`, outside every page, so it stays in the same place while the page scrolls and is hidden when printing. Pages leave 4 rem at the top for it, so it overlaps no heading or field (checked at 375 px wide). The chosen language is kept in `localStorage` and applied on every page, on reload and on browser back and forward.

**Name and location.** Entered on `/assess` and kept in `sessionStorage` for the browser tab only (`lib/profile.js`: name, state, district, place, and the resolved `settlement`). The name titles the report and is never sent to the server. State, district and place are required before the calculator opens; the state and district are dropdowns ([19.15](#1915-location-state-district-and-settlement)). The place is sent only to `/api/location`, `/api/location/suggest`, `/api/fuel-prices` and `/api/places`. No street address is asked for. A village or city assessment asks for the same State, District and place name, validated on the server. The location is not printed on the household report; the village or city report prints it. No name gives "Household Carbon Footprint Report".

### 19.2 What was removed

| Removed | Notes |
|---|---|
| `/account`, `/dashboard` and all links to them | |
| "Save this record" and the saved-record workflow | Nothing is saved |
| `/api/me`, `/api/household/*`, `/api/village/*`, `/api/city` | Now return 404 |
| Sarpanch, village and city dashboards, drives, CSV import, WhatsApp and email sharing | The Excel workflow replaces the dashboards |
| `lib/server/api.js`, `lib/server/import.js`, `lib/csv.js`, browser Supabase client | |

**Kept, but unused:** `db/community.sql`, `db/community-setup-example.sql` and `tests/rls.test.mjs` (it tests that SQL on an embedded Postgres). `lib/server/aggregate.js` and `lib/period.js` are still used. `@supabase/supabase-js` is still used by the server to read `emission_factors`.

**Database cleanup, only if you ran `db/community.sql` in Supabase.** The app no longer reads or writes these tables. Dropping them is a separate decision and loses any data in them. To remove them:

```sql
drop table if exists public.drives, public.assessments, public.memberships, public.households,
  public.localities, public.villages, public.cities cascade;
drop function if exists public.city_records(uuid, date), public.claim_household(text),
  public.release_household(uuid), public.can_use_household(uuid), public.is_city_admin(uuid),
  public.is_sarpanch(uuid), public.stamp_assessment() cascade;
```

Check the function signatures in `db/community.sql` before running it. Registered users remain in Supabase Authentication until deleted there. `emission_factors` is untouched.

### 19.3 LPG input

`lpgCylinders` is a dropdown: no choice, or 1 to 10 cylinders. Choosing a count shows the weight in large type and the formula beneath it: **28.4 kg LPG** / "2 cylinders × 14.2 kg per cylinder". The weight comes from `LPG_CYLINDER_KG` (`NEXT_PUBLIC_LPG_CYLINDER_KG`, default 14.2), not from a number typed into the interface. The field stays optional, and the value sent is still the string `"2"`, so validation and the LPG calculation are unchanged. Part cylinders can no longer be entered in the web form; the API and the workbook still accept them.

### 19.4 Vehicle cards

Petrol, diesel and CNG each show an icon, the fuel name, the quantity box and a button, "Estimate using money spent". Pressing it reveals one box, the amount spent (₹). The price is not shown, not asked for and not explained. As the amount is typed the quantity box fills with spend ÷ price and is marked "Estimated"; it updates at once when the amount changes. A quantity the user types always wins, with the note "Your actual quantity is used, not the estimate." If no price is held for the city, the box is replaced by "Automatic estimation is temporarily unavailable. Please enter the quantity." and the quantity box works as before. The results say "entered by you" or "estimated from ₹spend spent" per fuel. The two are never added. Source names, dates and formulas appear only in this document.

### 19.5 Fuel prices and the vehicle cards

One file, `data/fuel-prices.json`, read through `lib/fuel-prices.js`, served by `GET /api/fuel-prices?city=&district=` (cacheable for an hour). No component holds a price. The page `Calculator.js` fetches the prices once for the assessment city and gives them to the cards.

| City | Petrol ₹/litre | Diesel ₹/litre | CNG ₹/kg |
|---|---|---|---|
| Ahmedabad | 102.15 | 98.27 | 100.77 |
| Surat | 101.82 | 97.95 | 93.76 |
| Vadodara | 101.46 | 97.57 | 98.95 |
| Rajkot | 101.59 | 97.72 | 93.76 |
| Gandhinagar | 102.04 | 98.15 | 93.76 |

**Source and trust.** Read on 15 December 2026 from GoodReturns city pages (an aggregator, not an oil company or government site). The pages showed that date. One other aggregator (BankBazaar) gave ₹101.83 for Ahmedabad petrol on the same date against ₹102.15, so these figures can differ from the pump by some rupees. No oil-company or government price feed was found, so **prices are not fetched live**. The file is the cache: edit `asOf` and the values to refresh it.

**Rules.** Only an exact city match gets a price; a town in the same district does not borrow its neighbour's price (`reason: no_data`). A price older than `FUEL_PRICE_MAX_AGE_DAYS` (default 30) is refused (`reason: stale`). In both cases the card says automatic estimation is temporarily unavailable and keeps the quantity box. The held price is sent to `/api/calculate` only once an amount spent is typed.

**To update:** replace the values and `asOf` in `data/fuel-prices.json` and rebuild. `tests/tariff-fuel-places.test.mjs` checks the file (dated, every price above 0) and the refusal rules.

**Limitations:** five cities only; prices are as of one date; a regional price change after that date is not reflected.

### 19.6 The three strategies

The recommendation section first shows only three buttons (tabs): **Trees Only**, **Solar Only** and **Both Combined (Solar + Trees)**. Nothing is open at first. Choosing one highlights it and shows only its card (requirements, expected offset, surplus and remaining debit after the strategy); the other two are hidden but stay mounted, so a species selection is kept when switching. The same tabs are used for the village or city results. The formulas, factors, rounding and species selection are unchanged ([section 8](#8-recommendation-calculation-methodology)). Under the tabs, a button-style card, "Connect with Plantation Organisations & Nurseries →", opens `/plantation` (in a new tab for the village or city results, so the page is not lost).

### 19.7 API reference

#### `POST /api/community`

`multipart/form-data`. Needs no sign-in. Every response has `Cache-Control: no-store`.

| Field | Required | Notes |
|---|---|---|
| `file` | yes | An `.xlsx` workbook, up to 5 MB |
| `mode` | yes | `validate` checks only. `calculate` checks and calculates |
| `kind` | calculate | `village` or `city` |
| `name` | calculate | Village or city name, 1 to 100 characters |
| `district` | no | Up to 100 characters |
| `state` | calculate | 1 to 100 characters |
| `period` | calculate | First day of a two-month period, for example `2026-11-01` ([`lib/period.js`](../lib/period.js)) |

The same file is sent again for `calculate`, because the server keeps nothing between requests.

**`validate` returns** `{ summary: { rows, ready, excluded }, errors: [{ line, code, column?, value?, firstLine? }], preview: [{ line, id, locality, inputs }] }`. `preview` holds the first 10 ready rows. `inputs` holds only what was typed.

**`calculate` returns**

```json
{
  "details": { "kind": "village", "name": "Rampura", "district": "Anand", "state": "Gujarat", "period": "2026-11-01" },
  "summary": { "rows": 5, "ready": 3, "excluded": 2 },
  "errors": [ { "line": 4, "code": "duplicate_household", "column": "household_id", "value": "H-2", "firstLine": 3 } ],
  "households": 3,
  "excludedRows": 2,
  "totals": { "participating": 3, "gross": 3836.53, "solar": 1028.16, "trees": 25, "sequestration": 1053.16, "net": 2783.37,
              "progress": 0.27, "netZero": false, "categories": { "kwh": 3472.08, "png": 0, "lpg": 126.95, "wood": 122.5, "petrol": 115, "diesel": 0, "cng": 0 },
              "solarHouseholds": 1, "solarKwp": 4.2, "treeHouseholds": 1, "treeCount": 5 },
  "averages": { "gross": 1278.84, "net": 927.79 },
  "distribution": { "inDebit": 3, "netZeroOrBetter": 0 },
  "incomplete": { "householdsWithBlanks": 3, "blankEntriesCountedAsZero": 12, "bySource": { "kwh": 0, "png": 3, "lpg": 1, "wood": 1, "petrol": 1, "diesel": 3, "cng": 3 } },
  "localities": [ { "name": "North", "households": 2, "gross": 3530.53, "sequestration": 1053.16, "net": 2477.37 } ],
  "rows": [ { "id": "H-1", "locality": "North", "status": "debit", "gross": 1891.23, "solar": 0, "trees": 0, "sequestration": 0, "net": 1891.23 } ],
  "strategies": { "status": "Estimate pending methodology approval", "panelWp": 350,
                  "treesOnly": {}, "solarOnly": {}, "combined": {} },
  "method": { "gridFactor": 1.02, "solarYield": 120, "treeFactor": 5 }
}
```

`strategies` is `null` when nothing remains. `treesOnly`, `solarOnly` and `combined` have the shapes in [section 8](#8-recommendation-calculation-methodology). `rows` is for the uploader's own screen; the printed report does not include it.

**Errors** (`{ "error", "code" }`; file problems found while checking return `{ "fileError", "columns" }` with status 400):

| Status | `code` or `fileError` | Meaning |
|---|---|---|
| 400 | `invalid_request` | No file, bad `mode`, body not multipart |
| 400 | `invalid_details` | `kind`, `name`, `state` or `period` missing or invalid, `district` too long |
| 400 | `not_xlsx` | The file is not a zip-based `.xlsx` |
| 400 | `unreadable` | The workbook could not be opened |
| 400 | `no_sheet` | Several sheets and none named `Households` |
| 400 | `missing_columns` | No `household_id` column in the first row |
| 400 | `unknown_columns` | A column name that is not in the template (`columns` lists up to 10) |
| 400 | `repeated_columns` | A column appears twice |
| 400 | `no_rows`, `too_many_rows` | Nothing below the header, or more than 5,000 rows |
| 400 | `nothing_to_calculate` | `calculate` found no valid row |
| 405 | | `GET /api/community` |
| 413 | `too_large` | Over 5 MB |
| 503 | `no_factors` | Emission factors could not be loaded from Supabase |

#### `GET /api/community/template`

Returns `carbon-chain-community-template.xlsx` as an attachment (`Cache-Control: no-store`).

### 19.8 Workbook template

Three sheets:

| Sheet | Content |
|---|---|
| `Instructions` | Rules, and a table of every column with its unit, whether it is required and notes |
| `Example` | The header and three made-up rows (`EX-001` to `EX-003`) |
| `Households` | The header only. This is the sheet that is read |

A workbook with a single sheet of any name is also accepted. The first row holds the column names (case-insensitive). One row per household, all for the **same two-month period**. Numbers only: no units, commas or negative values.

| Column | Unit | Required | Calculator field |
|---|---|---|---|
| `household_id` | text, unique | **yes** | none (identifies the row; use a house number, not a name) |
| `locality` | text | no | none (used for the comparison) |
| `electricity_kwh` | kWh | no | `kwh` |
| `lpg_cylinders` | cylinders | no | `lpgCylinders` |
| `png_scm` | SCM | no | `png` |
| `firewood_kg` | kg | no | `wood` |
| `petrol_litres`, `petrol_spend_inr`, `petrol_price_inr_per_litre` | litres, ₹, ₹ per litre | no | `petrol`, `petrolSpend`, `petrolPrice` |
| `diesel_litres`, `diesel_spend_inr`, `diesel_price_inr_per_litre` | litres, ₹, ₹ per litre | no | `diesel`, `dieselSpend`, `dieselPrice` |
| `cng_kg`, `cng_spend_inr`, `cng_price_inr_per_kg` | kg, ₹, ₹ per kg | no | `cng`, `cngSpend`, `cngPrice` |
| `solar_panels` | whole number | no | `panels` |
| `panel_wp` | Wp | no | `wp` (blank = 350) |
| `trees` | whole number | no | `trees` |

Units are part of each column name and are listed on the Instructions sheet, so they are checked by name; a value cannot carry a unit.

**Row checks** (`lib/server/workbook.js`, `checkTable`). A row with any problem is left out whole, never assessed in part, and is listed:

| Code | Rule |
|---|---|
| `missing_value` | No `household_id` |
| `invalid_value` | Not a number or whole number as the column requires; above 1,000,000,000; `household_id` over 40 or `locality` over 80 characters; an Excel date, boolean or formula error |
| `negative_value` | Contains a minus sign |
| `duplicate_household` | Same `household_id` (ignoring case and spaces) as an earlier row. The first is kept; `firstLine` gives its line |
| `no_data` | A household id and nothing else |
| `no_consumption` | Only solar or trees entered, so there is nothing to assess |
| `incomplete_estimate` | Money spent or a price given for a fuel without both, and no quantity |

**Blank and zero.** A blank cell means "not reported". It is counted as 0 in the calculation, as in the calculator, and is **counted and reported** (`incomplete`). A typed `0` is an entered value, is not counted as blank, and a household with only zeros is assessed as "zero reported". A fuel estimated from spend and price counts as entered.

**Terms.** "Households assessed" are the valid rows. "Excluded" are rows with problems. "Partially assessed" means a valid household with at least one source left blank; the report gives how many, and how many blank entries were counted as 0.

### 19.9 Privacy

- The workbook is read from memory (`request.formData()`, `Buffer`) and discarded with the request. No file is written, so there is no temporary file to delete. A test checks that the community code imports no file-system or database write calls, and that the temp folder gains no upload.
- No route lists, returns or stores an earlier upload. There is no public folder for uploads. `GET /api/community` is 405, and the replies are `no-store`.
- Nothing about the households is logged (the only logging is the existing factor-loading error).
- Household ids appear only on the uploader's own screen. The printed report has totals, localities and validation counts only, with no ids, names, phone numbers or addresses.
- The server reads emission factors from Supabase as before; it sends nothing about households to Supabase.
- There is no sign-in. Anyone who can reach the server can use the upload; add rate limiting before a public deployment.

### 19.10 Community calculation

Each valid row is calculated on its own with `calculate()`, the engine the household calculator uses (`lib/server/community.js`, `assess`). Only then are results added. With households *i* = 1…n, all in kg CO₂e per two months:

```
gross_i   = Σ quantity × emission factor              (household engine)
solar_i   = kWp × 120 × 1.02 × 2                       (kWp = panels × Wp ÷ 1000)
trees_i   = trees × 5
reduction_i = solar_i + trees_i

Total gross     = Σ gross_i
Total solar     = Σ solar_i
Total trees     = Σ trees_i
Total net debit = max(Total gross − (Total solar + Total trees), 0)
Average gross per household    = Total gross ÷ n
Average net debit per household = Total net debit ÷ n
```

Surplus in one household offsets debit in another in the community total; a surplus is shown as 0. `n` is the households assessed, not the rows uploaded. Totals are never one household multiplied by a count. The locality table repeats the same sums per locality; the localities add up to the totals. `categories` add up to `gross`. "Households still in debit" counts households whose own balance is a debit.

**Community strategies** use the community's net debit *D* and the household formulas with the default 350 Wp panel (`strategies()`):

```
Trees Only      trees = ceil(D ÷ 5)
Solar Only      kWp = D ÷ (120 × 1.02 × 2);  panels = ceil(kWp × 1000 ÷ 350)
Both Combined   each method covers D ÷ 2, rounded up on its own
```

Species selection is not offered for communities.

### 19.11 Mobile reuse

`POST /api/community` and `GET /api/community/template` are plain HTTP and can be reused by a mobile app: pick a file, send the multipart form, draw `totals`, `averages`, `localities` and `strategies` from the reply, and build the report natively from the same response. Do not add figures up in the app. The household flow is unchanged: `POST /api/calculate` with only typed values. The name, the LPG dropdown and the fuel price lookup are client behaviour: a mobile app should call `GET /api/fuel-prices`, show the LPG weight as count × configured cylinder weight, and send the price only once an amount spent is entered. For electricity it sends `tariff` with `values.kwhSpend` ([19.14](#1914-electricity-estimate-from-money-spent)).

### 19.12 Organisations

**Page.** `/plantation`, "Find Plantation Organisations & Nurseries Near You". It shows the assessment city and district (asking for them if missing), a small map (not full screen) and compact cards. A "Back to Results" button returns to the finished result without calculating again: when a result is produced, `Calculator.js` keeps the typed values and the server's result in `sessionStorage` (`carbon-chain-results`), and `/calculator?results=1` restores them. A village or city result is kept in the tab too, without household rows, for its own Back to Results ([section 17](#17-pdf-export)); that page still opens the plantation page in a new tab. Starting a new calculation clears the kept result.

**Map.** Leaflet with OpenStreetMap tiles, loaded only in the browser. Pins are plain coloured circles. Clicking a pin highlights its card and scrolls to it; clicking a card highlights its pin and moves the map to it. The map is centred on the city and shows a pin only for a place the provider returned.

**Data.** OpenStreetMap only; see [19.16](#1916-openstreetmap-only-discovery-and-live-test-results) for the architecture, tags, endpoints, fallback, caching and live results. The three organisations in `data/plantation-organisations.json` (checked on their own websites on 15 December 2026) appear separately as "National organisations" and are labelled as not a verified local presence; they have no pins because no coordinates were supplied. Nothing is fabricated: a place appears only if OpenStreetMap returned it with a name and coordinates.

### 19.13 Limitations

- The community report PDF is generated in the browser from the preview page ([section 17](#17-pdf-export)), not by the server.
- Community results are not saved. Reopening the page starts again.
- Workbook checks have been tried only on made-up workbooks, not on real village data.
- Cells with Excel formulas are read as their last saved values.
- Plausibility is not checked beyond the 1,000,000,000 limit; an implausibly large but valid value is accepted.
- Fuel prices are a dated reference for five cities from an aggregator website, and the electricity tariff has not been checked against the GERC order ([19.14](#1914-electricity-estimate-from-money-spent)).
- Gujarati and Hindi texts have not been reviewed by a native speaker.

### 19.14 Electricity estimate from money spent

The step is titled **Electricity Bill** (it was "Grid Electricity"; stored field names such as `kwh` are unchanged). It shows the kWh box and the button "Estimate using money spent". Pressing it reveals one box, the amount spent (₹), and an estimated kWh figure, labelled "Estimated consumption" with a note that it is an approximate estimate, not a meter reading. No price, slab, tariff table or source is shown. Units typed by the user, or filled from a bill, always win over the estimate ("Your units are used, not the estimate of N kWh."), and the estimate is never added to them.

**Method (`lib/tariff.js`).** The assessment is two months and the slabs apply per month. The amount is split evenly over the two months (the usual meter reading for each month is not known), the monthly units whose slab bill equals that amount are found by bisection, and the result is doubled. The charge for one month's units is built slab by slab, not by one flat rate:

| Category | First 50 | Next 50 | Next 150 | Above 250 (₹ per unit, per month) |
|---|---|---|---|---|
| RGP (urban residential) | 3.05 | 3.50 | 4.15 | 5.20 |
| RGP Rural (Gram Panchayat) | 2.65 | 3.10 | 3.75 | 4.90 |

Example: ₹1,900 for two months is ₹950 a month, which is exactly 250 units a month on the urban slabs, so 500 kWh.

**Which tariff (`lib/location.js`).** The category comes from the resolved settlement ([19.15](#1915-location-state-district-and-settlement)); there is no "Your home is in" question any more. The district gives the DISCOM (UGVCL north, MGVCL central, DGVCL south, PGVCL west, following GUVNL's regional description) and the settlement gives the category: a village is RGP Rural, a city or town RGP. A city served by Torrent Power (Ahmedabad, Gandhinagar, Surat in the file) is **refused** for the city choice, because no Torrent Power tariff is held; the user is told automatic estimation is not available and enters the units. An unknown district or a missing choice is refused too. The DISCOM is never assumed.

**What is not included.** `data/gujarat-electricity-tariff.json` holds `null` for the fixed charge, electricity duty and fuel adjustment, because no values were available. They are not guessed. They are named in `notAccounted` in the estimate, and the estimate is flagged `approximate`. A bill that includes them means the true units are lower than estimated.

**Not verified.** The slab rates are those supplied in the project brief for FY 2026-27. https://gercin.org/tariff_schedule could not be opened from the build machine (a certificate error) and the DISCOM sites were mostly unreachable, so the rates, any newer order superseding them, the district lists per DISCOM (`supplyAreas`, marked `unverified`) and the Torrent Power areas were **not confirmed**. Check them against the current GERC order before relying on the estimate, and edit the JSON file only.

**API.** `POST /api/calculate` accepts an optional `tariff` (`rgp-urban` or `rgp-rural`; anything else is a 400). With `values.kwhSpend` and no `kwh`, the electricity row is estimated (`sources[].estimated: true`, `estimate.approximate: true`). Without `tariff`, nothing is estimated: the row is 0 and electricity is listed in `incompleteEstimates`. Tests: `tests/tariff-fuel-places.test.mjs` and the API tests.

### 19.15 Location: state, district and settlement

**Data.** `data/india-geography.json` is the only list of states and districts, read through `lib/geography.js`. It holds all 28 states and 8 union territories (36) with **792 districts**, taken on 16 December 2026 from the Government of India's Local Government Directory (LGD) web service (lgdirectory.gov.in, the `stateList` and `districtList` calls) and cross-checked against the Wikipedia lists of districts. Each state has `kind`, `lgdCode`, `districts`, optional `aliases` (alternate spellings per district) and an optional `note`. LGD names were tidied (brackets removed). Counts include Gujarat 34 (kept exactly as before), Haryana 23, Uttar Pradesh 75, Maharashtra 36, Tamil Nadu 38 and Kerala 14. **Haryana** has the 22 districts of the state's district page (haryana.gov.in/districts, last updated 19 May 2020) plus **Hansi**, which LGD lists as a 23rd district; the file's note says so. **Delhi** uses LGD's 13 names (for example Central North and Old Delhi), which differ from the 11 revenue districts older lists give. **Puducherry**: LGD lists Karaikal and Puducherry; Mahé and Yanam (parts of the union territory, from the Census) were added and noted. Nagaland (17 against 16 elsewhere) and West Bengal follow LGD. A state whose list were missing or empty would show "Districts for this state are not available yet." and could not proceed; none is missing now. **Location support is not tariff support:** only Gujarat has an electricity tariff (`tariffFor` refuses every other state), and fuel prices exist for five Gujarat cities. The dropdowns, validation, the village and city form, the plantation search form and the DISCOM mapping all read it; no component has its own list. The DISCOM of each Gujarat district stays in the tariff file, and a test checks that its districts are exactly the geography file's. Each Gujarat name was looked up in OpenStreetMap on 16 December 2026 and found inside Gujarat (some under other spellings, kept as `aliases`, such as Baroda, Kachchh, Dohad, Panch Mahals, The Dangs, Chhota Udaipur and Dwarka). No free district API was used; the list is a checked file, so it does not depend on a service being up.

**Form.** `components/assess/LocationFields.js` is shared by the household form, the village or city form and the plantation page. State is a dropdown; District is disabled until a state is chosen and lists only that state's districts; changing the state clears the district. A state whose district list is missing shows "Districts for this state are not available yet." and cannot proceed. The place is a text box with suggestions after three letters (`GET /api/location/suggest`, Photon from OpenStreetMap, limited to the chosen state, hints only).

**Matching names.** `fold()` compares names without case, spaces, hyphens, accents or doubled vowels (so "Gir-Somnath", " baroda " and "Ahmadabad" match), plus the listed alternate spellings.

**Settlement type (`lib/server/settlement.js`, `GET /api/location`).**
1. The place has the district's name (or an alternate spelling): **urban**, `basis: "district"`. No lookup.
2. Otherwise Nominatim (OpenStreetMap) is asked for "place, district, state". Only a result whose district is the chosen one counts (a "Karjan" village in Surat is not the town in Vadodara). City, town and parts of a city are urban; village and hamlet are rural. `basis: "geocoder"`.
3. If Nominatim does not answer, or finds nothing in that district, the first rule decides: not the district's name means **rural**, `basis: "assumed"`. Assumed answers are not cached, so a retry can improve them. When an assumed result is used for electricity, the estimate box says the place is treated as a village and suggests entering the units instead.

The household form waits for this (10 second limit) and falls back to rule 3 locally if the call fails. Known weak spot: a locality inside a city that is not found (for example a neighbourhood name) is treated as a village.

**Reaching the services.** The saved profile `{ state, district, city, settlement }` is read by the calculator. `tariffFor(profile)` gives the DISCOM and category (`rgp-urban` or `rgp-rural`); Torrent Power cities and states other than Gujarat are refused. The fuel-price lookup uses the place name. The plantation page searches around the place within the chosen state and district. The tariff values and the estimate method are unchanged.

**Checked.** Unit tests (`tests/tariff-fuel-places.test.mjs`) cover state and district rules, name matching, the resolver with a stubbed geocoder, suggestions and tariff mapping; the API tests and browser journey cover the dropdown behaviour and the rural tariff path. The live Nominatim and Photon calls were also tried by hand (Karjan in Vadodara resolved as a town, Kamrej in Surat as a village). The browser journey stubs `/api/location` for the rural cases so it does not depend on those services.

**Limitations.** Districts are as LGD lists them on 16 December 2026; districts are created and renamed from time to time, so the file must be refreshed with the same LGD calls to follow. Only Gujarat has an electricity tariff. Nominatim and Photon are shared public services with usage limits. OpenStreetMap's village or town label may differ from the legal Gram Panchayat or municipality status that decides the tariff.

### 19.16 OpenStreetMap-only discovery and live test results

**Why.** Google Places needs a billing account, so it was removed completely: no Google code, key, setting or instruction remains (a unit test checks the source). Discovery now uses OpenStreetMap services that need no key.

**Flow (`lib/server/places.js`, `GET /api/places?city=&district=&state=`).**
1. **Geocoding.** Nominatim (`nominatim.openstreetmap.org/search`, `countrycodes=in`) is asked for "place, district, state, India", then "place, state, India". The result must lie in the chosen state, or the API answers 404 `not_found`. If Nominatim fails the answer is 502 `geocoder_unavailable`.
2. **Overpass.** One query around the coordinates (25 km; if nothing is found, once more at 50 km) for `shop=garden_centre|garden|nursery`, `landuse=plant_nursery|nursery`, `office=forestry`, `government=forestry`, `office=government` whose name contains "forest" or "van vibhag", and `office=ngo|foundation|association|research` kept only when the name is about trees, plants, forests, plantation, nature, environment or ecology. `amenity=nursery` is **not** used: it normally means a children's nursery. `landuse=nursery` is not a documented value but is mapped (Gurugram has examples), so it is included.
3. **Result cleaning.** Only elements with a name, one of those categories and coordinates are kept; those outside the radius are dropped; the same name at nearly the same place (a node and a building, or a double entry) counts once; sorted by distance, at most 40. Only returned fields are shown (name, category, address from `addr:*` tags, phone, website, distance computed from the coordinates, link to the OpenStreetMap object). No ratings or other details are made up. "View Details" opens the place's website, or its OpenStreetMap page; "Get Directions" opens openstreetmap.org directions.

**Endpoints (configurable).** `OVERPASS_ENDPOINTS` (comma separated, https only) replaces the default list, tried in this order:
1. `https://overpass-api.de/api/interpreter`, the main public server
2. `https://overpass.openstreetmap.fr/api/interpreter`, worldwide data, working on 16 December 2026
3. `https://overpass.kumi.systems/api/interpreter`
4. `https://overpass.private.coffee/api/interpreter`

Tested and **not** used: `https://api.overpass.ch/api/interpreter` answers 404 (overpass.ch is a commercial service, not a public Overpass endpoint) and `https://overpass.osm.ch/api/interpreter` holds Switzerland only (zero elements for India).

**Fallback, retries, limits.** Servers are asked one at a time, never together. A server that times out (request limit 18 s), answers 429 (its `Retry-After` is honoured, otherwise 60 s), answers any other error status, or answers HTTP 200 with an HTML error page or a truncated reply is set aside for 60 seconds and the next is asked; if all fail, one more round runs after 2 seconds. When all are unavailable the API answers 502 `places_unavailable` with the list of attempts (host, status or error, milliseconds; no secrets exist to leak) and the page shows "The map service is not responding" with a **Retry** button; the national organisations stay visible. Successful searches are cached in memory for six hours, failures are never cached, and identical searches at the same moment share one request. An empty list is not an error: the page explains that OpenStreetMap does not map every nursery and keeps the national organisations. If map tiles fail to load, a note says the places are still listed.

**Cause of the earlier failure (diagnosed 16 December 2026).** Every configured Overpass server was failing at once: `overpass-api.de` answered HTTP 502 "server is currently at capacity", and `overpass.kumi.systems` and `overpass.private.coffee` answered HTTP 200 with an HTML page "runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base" (their database was broken); the old code treated that as a failure and the earlier list had no other server. The geocoder and the map tiles (HTTP 200) were fine. `overpass.openstreetmap.fr` answered correctly and is now the first fallback. During the final test `overpass-api.de` also timed out once (18 s) and answered 502 twice; the fallback worked each time.

**Live results, 16 December 2026** (real services, `lib/server/places.js` called directly, then the same pages in a headless browser against the production build):

| Place | Geocoding (Nominatim, HTTP 200) | Overpass used | Time | Places | Pins in the browser |
|---|---|---|---|---|---|
| Surat, Gujarat | 21.2094892, 72.8317058 | `overpass-api.de` timed out after 18 s, then `overpass.openstreetmap.fr` (HTTP 200, 0.6-1.0 s); 25 km and 50 km both empty | about 20 s (about 4 s when the first server answers quickly) | **0** | 0, empty-results message shown |
| Vadodara, Gujarat | 22.2973142, 73.1942567 | `overpass-api.de` 502, then `overpass.openstreetmap.fr` HTTP 200 (0.9 s); 25 km empty, 50 km one | 4.2 s | **1**: VNC, Vidyanagar Nature Club / Voluntary Nature Conservancy, 22.5473781, 72.9286242 (39 km) | 1 |
| Gurugram, Haryana | 28.4646148, 77.0299194 | `overpass-api.de` 502, then `overpass.openstreetmap.fr` HTTP 200 (1.4 s) | 4.0 s | **28**, including District Forest Depart, Gurgaon (28.451663, 77.0297723), Pooja Nursery, Sunrise Nursery, Ganga Nursery, Ruby Green Nursery, Bhagwan Das Nursery and World Agroforestry Center | 28 pins, 28 cards |

What this means: the pipeline works end to end and the fallback works, but **OpenStreetMap coverage is uneven**. Surat and Vadodara have almost no nurseries mapped, so the page mostly shows the empty-results explanation there. The Gurugram radius also reaches into Delhi, so some of its places are in Delhi, within 25 km. These counts are a snapshot; public servers change.

**Not claimed.** Not every nursery or NGO is in OpenStreetMap. Public Overpass servers have no uptime guarantee and apply fair-use limits; for a busy deployment, run your own Overpass server and put it first in `OVERPASS_ENDPOINTS`. Tests: `tests/places.test.mjs` (stubbed network: success, timeout, 429, 502/504, HTML error, all down, empty, widening, duplicates, radius filter, caching, sequential calls, endpoint override, no Google), the API tests and the browser journey (map, pins, cards, selection; the browser journey stubs the places response so it does not depend on public servers).

### 19.17 Plant trees with an organisation

**What it is.** An additive feature at `/plant-trees` (organisations and "My Plantation Drives"), `/plant-trees/organisation?id=` (profile) and `/plant-trees/drive?id=` or `?new=1` (plan, view, change). Entry points: a card on the Home page, and a "Plant with an organisation" button under **Trees Only** and under the tree half of **Solar + Trees** on the results page. The buttons pass the strategy's own tree count (`recommendations.treesOnly.count` and `recommendations.combined.trees.count`, as the server returned them) in the URL; the page shows it with a note that new saplings count only after they have grown and are entered in the Tree count step. The existing plantation discovery page (OpenStreetMap map, [19.12](#1912-organisations)) was not changed.

**Organisation data.** `data/plant-with-organisations.json` holds five organisations in three groups. Each tag (Saplings, Plants for you, Plantation drives, Online tracking) has a written basis (`tagBasis`) and the filters use only those tags; a unit test checks every tag has a basis and that no basis exists without a tag. Each profile lists its sources with the date checked, and an "unverified" list that the page shows under "Not confirmed". Gujarat Forest Department, Grow-Trees and SankalpTaru come from the earlier organisation data (checked 15 December 2026). **Sadbhavna Vrudhashram** and **Ek Ped Maa Ke Naam** were not in the project, so they were researched on 16 December 2026: Sadbhavna from a PTI report (Tribune India) and its Give.do profile (website `sadbhavnadham.org`, address at Mota Rampar), with **no public phone or email confirmed, so none is shown**; Ek Ped Maa Ke Naam from search-result summaries and the Eco Clubs portal, because the PIB and USOF pages returned HTTP 403 and could not be read. SankalpTaru's tracking text comes from its FAQ page (16 December 2026). Grow-Trees' website only says "Track the impact through Dashboard and Satellite-Based Monitoring", so its tracking text quotes that and says individual tracking was not confirmed. No WhatsApp number is recorded for any organisation, so no WhatsApp contact button is shown; WhatsApp appears only as a way to share a message (`wa.me/?text=`).

**Hand-off to the user's own apps.** Call: `tel:`. Email: `mailto:` with the organisation's public address (or none, when none is recorded) and the message as the body. Map: `geo:0,0?q=<address>` (opens the phone's maps app) plus an OpenStreetMap search link; no coordinates are invented. Share…: `navigator.share` where the browser has it. Copy and WhatsApp share are also offered. Carbon Chain sends nothing; every message is an editable text box and the user sends it from their own app.

**Drives and local storage.** `lib/drives.js` holds the pure logic (validation, percentages, status, messages) and storage. Drives are an array in `localStorage` under `carbon-chain-plantation-drives`: name, date (YYYY-MM-DD), place, saplings, one of seven species, organisation id or `own`, notes, planted flag, planted count and date, and survival checks (alive, date). Nothing else is stored: no household name, emissions or results. Reading and writing are wrapped so that blocked, full, missing or damaged storage never crashes the page: unreadable items are skipped with a notice, and a failed save says drives will be lost when the page is left. No drive data goes to an API, Supabase or analytics (a unit test scans the feature's files for network calls, and the browser test checks that no POST or `/api` request is made while using it). Marking "Back to planned" keeps the planting record and survival checks; they reappear when the drive is marked planted again. Deleting a drive or a survival check asks for confirmation first.

**Rules.** At least one of name, date, place or number of saplings is required. A planted count above the plan shows a warning first. Alive cannot exceed the number planted, and a check cannot be before the planting date. Percentage alive = alive ÷ planted, shown only when planted is above zero.

**Separation from carbon results.** Drives never feed the calculator, results or reports: the feature does not import any calculation code, and the calculation files do not mention drives. The browser test saves 5,000 planted saplings and checks that gross, net, sequestration and the tree requirement from `/api/calculate` are identical. The reminder "Newly planted saplings are not included in your carbon results..." is shown in the drives area.

**Tests.** `tests/drives.test.mjs` (16 tests) and `tests/browser-plant-trees.mjs` (80 checks, run like the journey against a production server).

**Limitations.** Organisation facts are as found on the dates above and must be confirmed by the user with the organisation. Gujarati and Hindi texts have not been reviewed by a native speaker. The date picker is the browser's own calendar. Drives exist only in one browser on one device.
