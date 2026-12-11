# Carbon Chain: build prompt

Build Carbon Chain, a carbon footprint transparency web app for one household. It is a university project demonstration. It is user-facing, not an admin dashboard.

## Before writing code
1. Read the files in `design-reference/`. `Main.dc.html` is onboarding, `Landing.dc.html` is the landing page, `Calculator.dc.html` is the calculator, results and recommendations. They are the source of truth for layout, copy, illustrations and behaviour. They use a design-tool template format (`sc-if`, `sc-for`, `{{ }}`, `support.js`), so rebuild them as React components. Do not run or copy that format.
2. Check for an emission-factor spreadsheet in the project folder.
3. Show me a short plan and ask your open questions. Wait for my answer.

Do not add features, pages or libraries I have not asked for. If something is unclear, ask.

## Tech stack
- Next.js (React)
- Tailwind CSS
- Node.js APIs, as Next.js route handlers
- MySQL, using the `mysql2` driver

Ask me whether to use JavaScript or TypeScript.

## Visual style
- Colours: Forest `#173D32`, Primary `#286B4B`, Leaf `#8BBF63`, Background `#F4F7F2`, Surface `#FFFFFF`, Text `#242D29`
- Fonts: Manrope for headings, Inter for body, tabular figures for numbers
- White-dominant with green accents, rounded corners, soft shadows, subtle transitions
- No dark theme. Responsive.

## Screens
1. **Onboarding** (`/`): logo, environmental background, Enter button. Keep it ready for an animation I will provide later. Do not invent one.
2. **Landing** (`/home`): no navigation bar. Hero with the headline "Every Footprint Matters. Every Action Counts.", How it works, Why Carbon Chain?, Net Zero approach (solar and trees), final call to action. Main button: "Calculate Carbon Footprints".
3. **Calculator** (`/calculator`): five steps, review, loading transition, results, recommendations.

## Calculator behaviour
- A vertical stepper stays on the left on desktop: five numbered circles joined by lines. Completed circles fill green with a checkmark and their lines fill smoothly.
- Steps and units:
  1. Grid Electricity: consumption (kWh), optional bill period of 1 or 2 months
  2. Solar Energy: number of panels, existing PV capacity (kWp), capacity per panel (Wp), power outage (hours per month)
  3. Kitchen Usage: LPG (kg), PNG (SCM), firewood (kg)
  4. Vehicle Usage: petrol (litres), diesel (litres), CNG (kg)
  5. Tree Count: tree count, height (m), DBH (cm) with an info tooltip
- The units and the monthly basis are assumptions. Replace them with the spreadsheet's units.
- No field is compulsory. Back, Next and Skip step never block.
- A blank field is not zero. Show it as "Not provided", leave it out of the calculation, and state that the result uses only the information given. Never call it verified or complete.
- Do not accept negative values.

## Calculation
- Core equation: `E_Net = E_Total - S_Total`
- `E_Total` is gross emissions. `S_Total` is solar avoided emissions plus tree sequestration.
- Run all calculations on the server.
- Take every factor and formula from the spreadsheet. **Never invent or adjust a factor, formula or tree species value.**
- Without the spreadsheet, return the sample values used in `Calculator.dc.html`, mark the response as illustrative, and show that label on screen.

## Results
Net carbon debit (most prominent), gross emissions, solar offset, existing tree sequestration, total sequestration, a Net Zero progress ring and a breakdown by source, all with units.

## Recommendations
- Suggested solar PV capacity and its carbon offset
- Suggested number of trees and their sequestration
- Alternative scenario if solar cannot be installed: trees needed to cover the whole remaining debit
- Tree species comparison: sequestration, oxygen production, trees required

## MySQL setup
- Read connection details from `.env.local`. Provide `.env.example` and keep real credentials out of git.
- Provide `db/schema.sql`, `db/seed.sql` and the commands to run them.
- Starting tables:
  - `emission_factors`: source key, label, unit, factor (nullable), reference
  - `tree_species`: name, CO2 per tree per year (nullable), O2 per tree per year (nullable), reference
- Leave unknown values as NULL.
- Ask me whether household entries should be saved. Create a table for them only if I say yes.

## Out of scope
Admin dashboard, village maps, household comparison, tree growth tracking, plantation monitoring, IoT, mobile app, chatbot.

## Order of work
1. Project setup and design tokens
2. Onboarding and landing page
3. Calculator form and stepper
4. MySQL schema and calculation API
5. Results and recommendations
6. Test: all fields blank, some fields filled, zero values, phone width

Pause after each step so I can check it.
