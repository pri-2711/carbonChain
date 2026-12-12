import { listSpecies, speciesPlan, SpeciesInputError } from "@/lib/server/species";

// GET: the selectable species and their disclosures.
export async function GET() {
  return Response.json(listSpecies());
}

// POST { strategy: "trees-only" | "solar-trees", debit: 586.136, speciesIds: ["neem", "mango"] }
export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Send a JSON body." }, { status: 400 });
  }
  try {
    return Response.json(speciesPlan(body));
  } catch (error) {
    if (!(error instanceof SpeciesInputError)) throw error;
    return Response.json({ error: error.message }, { status: 400 });
  }
}
