import { canonicalDistrict, canonicalState } from "@/lib/geography";
import { findPlaces, PlacesError } from "@/lib/server/places";

export const dynamic = "force-dynamic";

// GET ?city=Vadodara&district=Vadodara&state=Gujarat
//   200 { center, provider: "openstreetmap", radiusKm, places: [...], source: { endpoint, ms } }   (places may be empty)
//   400 bad input, 404 { error: "not_found" } place not found in that state,
//   502 { error: "geocoder_unavailable" | "places_unavailable", attempts: [{ host, status?, error?, ms? }] }
// Only OpenStreetMap services are used and no key is needed. `attempts` names the servers tried and what they answered.
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const city = (params.get("city") ?? "").trim().slice(0, 60);
  const state = canonicalState(params.get("state"));
  const district = state && canonicalDistrict(state, params.get("district"));
  if (!city || !district) return Response.json({ error: "Enter a place and choose a state and district." }, { status: 400 });
  try {
    return Response.json(await findPlaces(city, district, state, params.get("scope") === "district" ? { scope: "district" } : {}), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (!(error instanceof PlacesError)) throw error;
    const status = error.code === "not_found" ? 404 : 502;
    return Response.json({ error: error.code, ...(error.attempts.length && { attempts: error.attempts }) }, { status });
  }
}
