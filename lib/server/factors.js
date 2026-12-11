import "server-only";
import { createClient } from "@supabase/supabase-js";
import { REQUIRED_KEYS } from "./calculate.js";

export class FactorsUnavailable extends Error {}

// Returns { source_key: factor }. Throws rather than falling back to any other values.
export async function loadFactors() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new FactorsUnavailable("Supabase environment variables are not set.");

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("emission_factors")
    .select("source_key, factor")
    .abortSignal(AbortSignal.timeout(8000));
  if (error) throw new FactorsUnavailable(`Supabase query failed: ${error.message}`);

  const factors = Object.fromEntries(
    data.filter((row) => row.factor !== null).map((row) => [row.source_key, Number(row.factor)]),
  );
  const absent = REQUIRED_KEYS.filter((k) => !Number.isFinite(factors[k]));
  if (absent.length) throw new FactorsUnavailable(`Missing factors: ${absent.join(", ")}`);
  return factors;
}
