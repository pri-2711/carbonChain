# Carbon Chain

A carbon footprint transparency web app (university project). It calculates a two-month carbon balance for one household, or for a whole village or city from an Excel workbook, and suggests three ways to reach Net Zero. English, Gujarati and Hindi. No account is needed.

## How it works

**Home → choose an assessment → calculator or workbook → results and recommendations → report**

- **Individual / Household:** optional name, then five steps (electricity, kitchen, vehicles, solar, trees). Report: "[Name]'s Carbon Footprint Report".
- **Village / City:** enter the details, upload an Excel workbook (a template is provided), check the preview and errors, confirm, and get totals, averages, localities, three reduction strategies and a report. The workbook is processed in memory and never saved.

## Setup

Needs Node.js 20.9 or later and a Supabase project (it holds the emission factors).

1. `npm install`
2. In the Supabase SQL Editor, run `db/schema.sql`, then `db/seed.sql`.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
4. `npm run dev` and open http://localhost:3000

For a production run: `npm run build`, then `npm start`. Rebuild after changing `.env.local`.

`db/community.sql` belongs to an earlier account workflow that was removed. Do not run it.

## Estimates from money spent

- **Vehicle fuel.** The price for the assessment city comes from `data/fuel-prices.json` (five Gujarat cities, one dated reference from an aggregator website, not a live feed). The user only types the amount spent; the quantity box fills in as an estimate. If no price is held for the city, the user is asked to enter the quantity.
- **Electricity.** The "Electricity Bill" step can estimate kWh from the amount spent using the Gujarat residential slab tariff in `data/gujarat-electricity-tariff.json`. It is approximate: fixed charges, duty and fuel adjustment are not included, and the rates have **not been checked against the GERC order**. Torrent Power cities are not estimated.
- Typed quantities and bill units always win over an estimate.

## Location

State and District are dropdowns fed by `data/india-geography.json` (all 28 states and 8 union territories with their districts, from the Local Government Directory). The place is classified as urban or rural automatically: the district's own name is a city, otherwise OpenStreetMap is asked, otherwise it is treated as a village. This decides the electricity tariff category. No keys are needed.

## Location

State and District are dropdowns fed by `data/india-geography.json` (all 28 states and 8 union territories with their districts, from the Local Government Directory). The place is classified as urban or rural automatically: the district's own name is a city, otherwise OpenStreetMap is asked, otherwise it is treated as a village. This decides the electricity tariff category. No keys are needed.

## Plantation discovery

`/plant-trees` ("Plant trees with an organisation") lists five organisations with filters and profiles (call, email, website, map, tracking information, sources) and lets you plan plantation drives, record what was planted and check how many survive. Drives stay in your browser (localStorage) and are never sent anywhere, and planted saplings are never added to your carbon results.

`/plantation` shows a small map and nearby plant nurseries, garden centres, forest offices and plantation-related organisations. It uses OpenStreetMap only (Nominatim to find the place, public Overpass servers for the data): **no API key, account or billing is needed**. These public services have usage limits and no uptime guarantee; if they are down the page says so and offers a Retry button. Only places mapped in OpenStreetMap are shown, and OpenStreetMap does not map every nursery. Optional: `OVERPASS_ENDPOINTS` replaces the list of Overpass servers.

## Tests

```
npm test                      # unit tests, translations and database-rule tests; no server needed
npm run test:api              # API tests; start the server first (npm run build && npm start)
node tests/browser-journey.mjs http://localhost:3000 <folder outside the project>   # full browser journey
```

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/calculate` | Household footprint, result state and three strategies |
| `GET /api/species` | Tree species list |
| `POST /api/species` | Tree plan for a debit |
| `POST /api/bill` | Read the units from an electricity bill picture or PDF |
| `POST /api/community` | Check (`mode=validate`) or calculate (`mode=calculate`) a village or city workbook |
| `GET /api/community/template` | The blank Excel workbook |
| `GET /api/organisations` | National plantation organisations |
| `GET /api/fuel-prices` | Fuel prices for a listed Gujarat city |
| `GET /api/location` | Whether a place is urban or rural (district rule, then OpenStreetMap) |
| `GET /api/location/suggest` | Place-name hints for the typing box |
| `GET /api/location` | Whether a place is urban or rural (district rule, then OpenStreetMap) |
| `GET /api/location/suggest` | Place-name hints for the typing box |
| `GET /api/places` | Nurseries, garden centres and forest offices around a place (OpenStreetMap, no key) |

## Documentation

- [Technical documentation](docs/TECHNICAL.md): architecture, database, methods, formulas, security and troubleshooting
- [Guided journey and community assessment](docs/TECHNICAL.md#19-guided-journey-and-community-assessment)
- [Mobile developer integration guide](docs/TECHNICAL.md#9-mobile-application-integration-guide)
- [Poster methodology document](docs/Carbon_Chain_Poster_Methodology.docx)
- [Demo video](video/README.md) (shows the earlier version of the app)
