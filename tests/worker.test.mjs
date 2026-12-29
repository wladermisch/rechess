import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/src/index.js";

function makeEnv() {
  const sql = new DatabaseSync(":memory:");
  sql.exec("CREATE TABLE users (h TEXT PRIMARY KEY, first_seen INTEGER, last_seen INTEGER, visits INTEGER DEFAULT 1)");
  const DB = {
    prepare: (q) => {
      const st = sql.prepare(q.replace(/\?(\d)/g, ":p$1"));
      const named = (args) => (args.length ? [Object.fromEntries(args.map((a, i) => ["p" + (i + 1), a]).filter(([k]) => q.includes("?" + k.slice(1))))] : []);
      const run = (args) => ({ first: async () => st.get(...named(args)) ?? null, run: async () => st.run(...named(args)) });
      return { bind: (...args) => run(args), ...run([]) };
    },
  };
  return { env: { DB }, sql };
}
const SITE = "https://rechess.pages.dev";
const hello = (env, u, origin = SITE) => worker.fetch(new Request("https://w.test/hello", { method: "POST", headers: origin ? { Origin: origin } : {}, body: JSON.stringify({ u }) }), env);

test("a name is stored only as a hash and counted once", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  const { env, sql } = makeEnv();
  assert.deepEqual(await (await hello(env, "Some_Name")).json(), { ok: true, new: true });
  assert.deepEqual(await (await hello(env, "some_name")).json(), { ok: true, new: false });
  const rows = sql.prepare("SELECT * FROM users").all();
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).toLowerCase().includes("some_name"));
  const stats = await (await worker.fetch(new Request("https://w.test/stats"), env)).json();
  assert.deepEqual(stats, { users: 1, active7d: 1, active30d: 1 });
});

test("other origins, odd names and unknown players are not counted", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  const { env, sql } = makeEnv();
  assert.equal((await hello(env, "somebody", "https://example.org")).status, 403);
  assert.equal((await hello(env, "a b")).status, 400);
  assert.equal((await hello(env, "nobody_here")).status, 404);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM users").get().n, 0);
});

test("the Take Take Take relay only passes on game and profile pages, only for Rechess", async (t) => {
  const asked = t.mock.method(globalThis, "fetch", async () => new Response(""));
  const get = (p, origin = SITE) => worker.fetch(new Request("https://w.test/ttt?p=" + encodeURIComponent(p), { headers: origin ? { Origin: origin } : {} }), makeEnv().env);
  assert.equal((await get("users/someone", "")).status, 403);
  for (const bad of ["", "settings", "games/../admin", "users/a?x=1", "https://example.org/"]) assert.equal((await get(bad)).status, 400);
  assert.equal(asked.mock.callCount(), 0);
});
