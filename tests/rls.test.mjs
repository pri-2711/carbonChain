// Runs db/community.sql on an embedded Postgres with a stand-in for Supabase's auth schema,
// then checks who can see and change what.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = readFileSync(new URL("../db/community.sql", import.meta.url), "utf8");
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const [SARPANCH, CITY, HOME, STRANGER, OTHER_SARPANCH] = [1, 2, 3, 4, 5].map(U);

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
await db.exec(sql);
await db.exec(sql); // running it twice must work
await db.exec(`
  insert into auth.users (id) values ('${SARPANCH}'), ('${CITY}'), ('${HOME}'), ('${STRANGER}'), ('${OTHER_SARPANCH}');
  insert into public.cities (id, name) values ('${U(6)}', 'C');
  insert into public.villages (id, city_id, name) values ('${U(7)}', '${U(6)}', 'V'), ('${U(8)}', '${U(6)}', 'W');
  insert into public.memberships (user_id, role, village_id) values ('${SARPANCH}', 'sarpanch', '${U(7)}'), ('${OTHER_SARPANCH}', 'sarpanch', '${U(8)}');
  insert into public.memberships (user_id, role, city_id) values ('${CITY}', 'city_admin', '${U(6)}');
`);

async function as(user, query, params) {
  await db.exec(`reset role; select set_config('app.uid', '${user ?? ""}', false); set role ${user ? "authenticated" : "anon"};`);
  try {
    return (await db.query(query, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const denied = (user, query) => assert.rejects(as(user, query), /permission denied|row-level security|forbidden|invalid_code|already_linked/i, query);

let household, code;

test("a Sarpanch manages only their own village", async () => {
  const [loc] = await as(SARPANCH, `insert into public.localities (village_id, name) values ('${U(7)}', 'North') returning id`);
  await as(SARPANCH, `insert into public.households (village_id, locality_id, code) values ('${U(7)}', '${loc.id}', 'H-1')`);
  [{ id: household, claim_code: code }] = await as(SARPANCH, "select id, claim_code from public.households");
  await denied(OTHER_SARPANCH, `insert into public.localities (village_id, name) values ('${U(7)}', 'South')`);
  await denied(OTHER_SARPANCH, `insert into public.households (village_id, locality_id, code) values ('${U(7)}', '${loc.id}', 'H-2')`);
  assert.equal((await as(OTHER_SARPANCH, "select * from public.households")).length, 0);
});

test("signed-out visitors and strangers see no household data", async () => {
  await denied(null, "select * from public.households");
  await denied(null, "select * from public.assessments");
  await denied(null, `select public.claim_household('${code}')`);
  assert.equal((await as(STRANGER, "select * from public.households")).length, 0);
  await denied(STRANGER, `insert into public.assessments (household_id, period, inputs) values ('${household}', '2026-11-01', '{}')`);
});

test("a household links with its code and reaches only its own records", async () => {
  await denied(HOME, "select public.claim_household('wrongcode')");
  await as(HOME, `select public.claim_household('${code}')`);
  await denied(HOME, `select public.claim_household('${code}')`);
  await denied(STRANGER, `select public.claim_household('${code}')`);
  await as(HOME, `insert into public.assessments (household_id, period, inputs, source) values ('${household}', '2026-11-01', '{"kwh":"100"}', 'csv')`);
  const [row] = await as(HOME, "select source, updated_by from public.assessments");
  assert.deepEqual([row.source, row.updated_by], ["self", HOME]); // the client cannot claim to be a CSV import
  assert.equal((await as(SARPANCH, "select * from public.assessments")).length, 1);
  assert.equal((await as(STRANGER, "select * from public.assessments")).length, 0);
  assert.equal((await as(OTHER_SARPANCH, "select * from public.assessments")).length, 0);
});

test("nobody can give themselves a role or change ownership", async () => {
  await denied(HOME, `insert into public.memberships (user_id, role, village_id) values ('${HOME}', 'sarpanch', '${U(7)}')`);
  await denied(SARPANCH, `update public.households set owner_id = '${SARPANCH}'`);
  await denied(HOME, `insert into public.cities (name) values ('X')`);
});

test("the city administrator gets figures without household identities", async () => {
  assert.equal((await as(CITY, "select * from public.households")).length, 0);
  assert.equal((await as(CITY, "select * from public.assessments")).length, 0);
  const rows = await as(CITY, `select * from public.city_records('${U(6)}', '2026-11-01')`);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["has_household", "inputs", "locality_id", "locality_name", "village_id", "village_name"]);
  assert.equal(rows.filter((r) => r.has_household).length, 1);
  await denied(SARPANCH, `select * from public.city_records('${U(6)}', '2026-11-01')`);
  await denied(HOME, `select * from public.city_records('${U(6)}', '2026-11-01')`);
});

test("bad periods and oversized records are refused; a Sarpanch can unlink a household", async () => {
  await assert.rejects(as(HOME, `insert into public.assessments (household_id, period, inputs) values ('${household}', '2026-12-01', '{}')`), /check constraint/);
  await assert.rejects(as(HOME, `insert into public.assessments (household_id, period, inputs) values ('${household}', '2026-09-01', '[]')`), /check constraint/);
  await denied(HOME, `select public.release_household('${household}')`);
  await as(SARPANCH, `select public.release_household('${household}')`);
  assert.equal((await as(HOME, "select * from public.assessments")).length, 0);
});
