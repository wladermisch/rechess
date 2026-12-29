import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/src/index.js";

function makeEnv() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../worker/schema.sql", import.meta.url), "utf8"));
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
const count = (env, origin = SITE) => worker.fetch(new Request("https://w.test/count", { method: "POST", headers: origin ? { Origin: origin } : {} }), env);
const stats = async (env) => (await worker.fetch(new Request("https://w.test/stats"), env)).json();

test("the counter is one number and holds nothing about visitors", async (t) => {
  const asked = t.mock.method(globalThis, "fetch", async () => new Response(""));
  const { env, sql } = makeEnv();
  await count(env);
  await count(env);
  assert.deepEqual(await stats(env), { users: 2 });
  assert.deepEqual(sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name), ["counter"]);
  assert.equal(asked.mock.callCount(), 0);
});

test("other origins and the old name request do not count", async () => {
  const { env } = makeEnv();
  assert.equal((await count(env, "https://example.org")).status, 403);
  assert.equal((await count(env, "")).status, 403);
  const old = await worker.fetch(new Request("https://w.test/hello", { method: "POST", headers: { Origin: SITE }, body: '{"u":"someone"}' }), env);
  assert.equal(old.status, 200);
  assert.deepEqual(await stats(env), { users: 0 });
});

test("the Take Take Take relay only passes on game and profile pages, only for Rechess", async (t) => {
  const asked = t.mock.method(globalThis, "fetch", async () => new Response(""));
  const get = (p, origin = SITE) => worker.fetch(new Request("https://w.test/ttt?p=" + encodeURIComponent(p), { headers: origin ? { Origin: origin } : {} }), makeEnv().env);
  assert.equal((await get("users/someone", "")).status, 403);
  for (const bad of ["", "settings", "games/../admin", "users/a?x=1", "https://example.org/"]) assert.equal((await get(bad)).status, 400);
  assert.equal(asked.mock.callCount(), 0);
});
