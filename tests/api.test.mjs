// Needs a running server with .env.local: npm run build && npm start, then npm run test:api.
import test from "node:test";
import assert from "node:assert/strict";
import { HOUSE_1, HOUSE_2 } from "./factors.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const send = async (path, body, method = "POST") => {
  const response = await fetch(BASE + path, {
    method, headers: { "content-type": "application/json" },
    body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const calculate = (values) => send("/api/calculate", { values });

test("pages respond", async () => {
  for (const path of ["/", "/home", "/calculator"]) assert.equal((await fetch(BASE + path)).status, 200, path);
});

test("calculate with live Supabase factors", async () => {
  const one = await calculate(HOUSE_1);
  const two = await calculate(HOUSE_2);
  assert.deepEqual([one.status, one.body.net.toFixed(2), two.body.net.toFixed(2)], [200, "1891.23", "586.14"]);
  assert.equal(two.body.recommendations.combined.trees.count, 59);
});

test("calculate rejects bad requests", async () => {
  for (const body of ["not json", "{}", { values: [] }, { values: "x" }, "null"]) {
    assert.equal((await send("/api/calculate", body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await send("/api/calculate", null, "GET")).status, 405);
  const odd = await calculate({ cng: { toString: 1 }, kwh: "100" });
  assert.deepEqual([odd.status, odd.body.gross], [200, 102]);
});
