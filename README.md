# Carbon Chain

A carbon footprint transparency web app for one household (university project). It calculates a two-month carbon balance, suggests three ways to reach Net Zero, and has a tree-growth forecast that is waiting for verified growth data.

## Setup

Needs Node.js 20.9 or later and a Supabase project.

1. `npm install`
2. In the Supabase SQL Editor, run `db/schema.sql`, then `db/seed.sql`.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.
4. `npm run dev` and open http://localhost:3000

For a production run: `npm run build`, then `npm start`. Rebuild after changing `.env.local`.

## Tests

```
npm test            # calculations; no server or database needed
npm run test:api    # API and database; start the server first
```

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/calculate` | Footprint, result state and recommendations |
| `POST /api/forecast` | Year-by-year forecast |

## Documentation

- [Technical documentation](docs/TECHNICAL.md): architecture, database, methods, formulas, security and troubleshooting
- [Mobile developer integration guide](docs/TECHNICAL.md#10-mobile-application-integration-guide)
- [API reference](docs/TECHNICAL.md#5-complete-api-reference)
- [Demo video](video/README.md)
