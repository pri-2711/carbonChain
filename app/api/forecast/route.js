import { MAX_SEEDLINGS, MAX_YEARS } from "@/lib/forecast-inputs";
import { forecast } from "@/lib/server/forecast";
import { loadGrowthProfile } from "@/lib/server/growth-data";

const fail = (error) => Response.json({ error }, { status: 400 });
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// POST { netDebitPerTwoMonths: 586.136, seedlings: 100 | null, years: 10 }
export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Send a JSON body.");

  const { netDebitPerTwoMonths, seedlings = null, years } = body;
  if (!Number.isFinite(netDebitPerTwoMonths) || netDebitPerTwoMonths <= 0 || netDebitPerTwoMonths > 1e12) {
    return fail("netDebitPerTwoMonths must be a number above 0 and no more than 1e12.");
  }
  if (seedlings !== null && !whole(seedlings, 0, MAX_SEEDLINGS)) {
    return fail(`seedlings must be null or a whole number from 0 to ${MAX_SEEDLINGS}.`);
  }
  if (!whole(years, 1, MAX_YEARS)) return fail(`years must be a whole number from 1 to ${MAX_YEARS}.`);

  return Response.json(forecast({ netDebitPerTwoMonths, seedlings, years }, await loadGrowthProfile()));
}
