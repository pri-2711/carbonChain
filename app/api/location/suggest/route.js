import { canonicalState } from "@/lib/geography";
import { suggestPlaces } from "@/lib/server/settlement";

export const dynamic = "force-dynamic";

// GET ?state=Gujarat&q=Karj -> { suggestions: ["Karjan", ...] }. Hints only; the place is checked when the form is submitted.
export async function GET(request) {
  const p = new URL(request.url).searchParams;
  const state = canonicalState(p.get("state"));
  if (!state) return Response.json({ suggestions: [] });
  try {
    return Response.json({ suggestions: await suggestPlaces(state, p.get("q")) });
  } catch {
    return Response.json({ suggestions: [] }); // suggestions are optional
  }
}
