import { canonicalDistrict, canonicalState } from "@/lib/geography";
import { resolveSettlement } from "@/lib/server/settlement";

export const dynamic = "force-dynamic";

// GET ?state=Gujarat&district=Vadodara&city=Karjan -> { type: "urban" | "rural", basis: "district" | "geocoder" | "assumed" }
export async function GET(request) {
  const p = new URL(request.url).searchParams;
  const state = canonicalState(p.get("state"));
  const district = state && canonicalDistrict(state, p.get("district"));
  const city = (p.get("city") ?? "").trim().slice(0, 60);
  if (!state || !district || !city) return Response.json({ error: "Choose a state and district and enter the place." }, { status: 400 });
  return Response.json(await resolveSettlement({ state, district, city }));
}
