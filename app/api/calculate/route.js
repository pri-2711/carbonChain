import { isTariff } from "@/lib/location";
import { calculate } from "@/lib/server/calculate";
import { FactorsUnavailable, loadFactors } from "@/lib/server/factors";

const fail = (status, error) => Response.json({ error }, { status });

// POST { values: { kwh: "1680", ... } }
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const values = body?.values;
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return fail(400, "Send a JSON body shaped like { \"values\": { ... } }.");
  }

  const tariff = body.tariff ?? undefined;
  if (tariff !== undefined && !isTariff(tariff)) return fail(400, "Unknown tariff category.");
  try {
    const result = calculate(values, await loadFactors(), { tariff });
    if (!Number.isFinite(result.gross - result.sequestration.total)) return fail(400, "An entry is too large to calculate.");
    return Response.json(result);
  } catch (error) {
    if (!(error instanceof FactorsUnavailable)) throw error;
    console.error(error.message);
    return fail(503, "The emission factors could not be loaded from Supabase, so nothing was calculated. Please try again later.");
  }
}
