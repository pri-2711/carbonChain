import { canonicalDistrict } from "@/lib/location";
import { findPlaces } from "@/lib/server/places";

export const dynamic = "force-dynamic";

// GET ?city=Vadodara&district=Vadodara -> { center, provider, radiusKm, places: [...] }
// The Google key (GOOGLE_PLACES_API_KEY) is read here on the server and never sent to the browser.
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const city = (params.get("city") ?? "").trim().slice(0, 60);
  const district = canonicalDistrict(params.get("district"));
  if (!city || !district) return Response.json({ error: "Enter a city and choose a district." }, { status: 400 });
  try {
    return Response.json(await findPlaces(city, district), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    const known = error.message === "not_found";
    return Response.json({ error: known ? "not_found" : "provider_unavailable" }, { status: known ? 404 : 502 });
  }
}
