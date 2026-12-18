import { readFileSync } from "node:fs";

// Read from db/seed.sql so tests check the values that are really seeded.
const sql = readFileSync(new URL("../db/seed.sql", import.meta.url), "utf8");
export const FACTORS = Object.fromEntries(
  [...sql.matchAll(/\('(\w+)',\s*'[^']*',\s*'[^']*',\s*([\d.]+),/g)].map((m) => [m[1], Number(m[2])]),
);

export const HOUSE_1 = { kwh: "1680", lpgCylinders: "2", wood: "40", petrol: "10" };
export const HOUSE_2 = { kwh: "1424", lpgCylinders: "1", wood: "30", petrol: "40", panels: "12", wp: "0.35", trees: "5" };
