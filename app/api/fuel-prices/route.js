import { fuelPricesFor } from "@/lib/fuel-prices";

// GET ?city=Surat&district=Surat -> { available: true, city, asOf, prices: { petrol, diesel, cng } }
//                                 or { available: false, reason: "no_location" | "no_data" | "stale" }
// Prices come from data/fuel-prices.json, so the answer is the same for everyone and can be cached.
export function GET(request) {
  const params = new URL(request.url).searchParams;
  const city = (params.get("city") ?? "").slice(0, 60);
  const district = (params.get("district") ?? "").slice(0, 60);
  return Response.json(fuelPricesFor({ city, district }), { headers: { "cache-control": "public, max-age=3600" } });
}
