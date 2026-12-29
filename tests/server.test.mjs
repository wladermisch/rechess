import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA, config, handle, cleanup, MIN } from "../server/core.js";

function makeDb() {
  const sql = new DatabaseSync(":memory:");
  SCHEMA.forEach((s) => sql.exec(s));
  // every query takes a turn of the event loop, as with Cloudflare D1, so requests really overlap
  const later = (f) => new Promise((res, rej) => setTimeout(() => { try { res(f()); } catch (e) { rej(e); } }, 1));
  return {
    get: (q, ...p) => later(() => sql.prepare(q).get(...p) ?? null),
    all: (q, ...p) => later(() => sql.prepare(q).all(...p)),
    run: (q, ...p) => later(() => sql.prepare(q).run(...p)),
  };
}
const TOKEN = "a".repeat(64);
const cfg = config({ RECHESS_ANALYSES: "1" });
async function call(db, method, path, body, { token = TOKEN, conf = cfg, ip = "203.0.113.1" } = {}) {
  const res = await handle(new Request("http://sync.test" + path, {
    method, headers: token ? { authorization: "Bearer " + token } : {}, body: body ? JSON.stringify(body) : undefined,
  }), db, conf, ip);
  return { status: res.status, body: res.headers.get("content-type")?.includes("json") ? await res.json() : null };
}

test("settings: store, read back, reject an outdated revision", async () => {
  const db = makeDb();
  assert.equal((await call(db, "GET", "/api/v1/settings")).status, 404);
  assert.deepEqual([(await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" })).body.rev], [1]);
  assert.equal((await call(db, "GET", "/api/v1/settings")).body.data, "QUFB");
  const stale = await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QkJC" });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.data, "QUFB");
});

test("requests without a valid token are refused", async () => {
  const db = makeDb();
  assert.equal((await call(db, "GET", "/api/v1/settings", null, { token: "" })).status, 401);
  assert.equal((await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" }, { token: "xyz" })).status, 401);
});

test("two devices writing the same revision at once: one wins, the other is told", async () => {
  const db = makeDb();
  await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" });
  const both = await Promise.all([
    call(db, "PUT", "/api/v1/settings", { rev: 1, data: "QkJC" }),
    call(db, "PUT", "/api/v1/settings", { rev: 1, data: "Q0ND" }),
  ]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
});

test("two devices creating the same account at once: no server error", async () => {
  const db = makeDb();
  const both = await Promise.all([
    call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" }),
    call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QkJC" }),
  ]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
});

test("analyses written at the same time get different revisions", async () => {
  const db = makeDb();
  await call(db, "PUT", "/api/v1/items", { items: [{ item: "first", data: "QUFB" }] });
  await Promise.all([
    call(db, "PUT", "/api/v1/items", { items: [{ item: "a", data: "QUFB" }] }),
    call(db, "PUT", "/api/v1/items", { items: [{ item: "b", data: "QkJC" }] }),
  ]);
  const { items } = (await call(db, "GET", "/api/v1/items?since=0")).body;
  assert.equal(items.length, 3);
  assert.equal(new Set(items.map((i) => i.rev)).size, 3);
});

test("a deleted analysis stays as an empty entry; deleting the account removes everything", async () => {
  const db = makeDb();
  await call(db, "PUT", "/api/v1/items", { items: [{ item: "g1", data: "QUFB" }] });
  await call(db, "PUT", "/api/v1/items", { items: [{ item: "g1", data: null }] });
  assert.equal((await call(db, "GET", "/api/v1/items?since=1")).body.items[0].data, null);
  await call(db, "DELETE", "/api/v1/account");
  assert.deepEqual((await call(db, "GET", "/api/v1/items")).body.items, []);
});

test("a host that stores settings only refuses analyses", async () => {
  assert.equal((await call(makeDb(), "GET", "/api/v1/items", null, { conf: config({}) })).status, 403);
});

test("new accounts per address and day are limited", async () => {
  const db = makeDb(), conf = config({ RECHESS_NEW_PER_IP_DAY: "1" });
  assert.equal((await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" }, { conf })).status, 200);
  assert.equal((await call(db, "PUT", "/api/v1/settings", { rev: 0, data: "QUFB" }, { conf, token: "b".repeat(64) })).status, 429);
});

test("an empty environment variable means the default, not zero", () => {
  const c = config({ RECHESS_SETTINGS_KB: "", RECHESS_NEW_PER_IP_DAY: "", RECHESS_MAX_ITEMS: " " });
  assert.equal(c.settingsBytes, 256 * 1024);
  assert.equal(c.newPerIpDay, 20);
  assert.equal(c.maxItems, 5000);
  assert.equal(config({ RECHESS_NEW_PER_IP_DAY: "0" }).newPerIpDay, 0);
});

test("limits below the required minimum are raised, and cleanup is off by default", async () => {
  const c = config({ RECHESS_SETTINGS_KB: "1", RECHESS_DELETE_AFTER_DAYS: "1" });
  assert.equal(c.settingsBytes, MIN.settingsBytes);
  assert.equal(c.deleteAfterDays, MIN.deleteAfterDays);
  assert.equal(await cleanup(makeDb(), config({})), 0);
});
