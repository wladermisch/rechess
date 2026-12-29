import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { load, plain } from "./load.mjs";
import { SCHEMA, config, handle } from "../server/core.js";

const window = load("sync.js"), S = window.KBSync;
// the app talks to the real server code, in memory
const sql = new DatabaseSync(":memory:");
SCHEMA.forEach((s) => sql.exec(s));
const db = { get: async (q, ...p) => sql.prepare(q).get(...p) ?? null, all: async (q, ...p) => sql.prepare(q).all(...p), run: async (q, ...p) => sql.prepare(q).run(...p) };
window.fetch = (url, init) => handle(new Request(url, { method: init.method, headers: init.headers, body: init.body }), db, config({}), "");

const doc = (settings, board) => ({ v: 1, settings, board, recent: null });

test("an account ID is recognised despite typing variants, a typo is not", async () => {
  const id = await S.newId();
  assert.equal(await S.parseId("My Rechess sync account:\n" + id.toLowerCase().replaceAll("-", " ")), id);
  const last = id.at(-1) === "0" ? "1" : "0";
  assert.equal(await S.parseId(id.slice(0, -1) + last), null);
});

test("only https servers are accepted, plain http only on this computer", () => {
  assert.equal(S.normUrl("sync.example.org/"), "https://sync.example.org");
  assert.equal(S.normUrl("http://sync.example.org"), "");
  assert.equal(S.normUrl("http://localhost:8787"), "http://localhost:8787");
});

test("two devices: joining takes the stored settings, later changes merge, the server sees no plain text", async () => {
  const acc = { id: await S.newId(), url: "http://localhost:8787" };
  const one = doc({ lang: "de", depth: 14, favs: { g1: 1 } }, "green");
  const first = await S.run(acc, one, null, "local");
  const joined = await S.run(acc, doc({ lang: "en", favs: { g2: 1 } }, "blue"), null, "remote");
  assert.equal(joined.doc.settings.lang, "de");
  assert.deepEqual(plain(joined.doc.settings.favs), { g1: 1, g2: 1 });
  // device one changes the depth, device two the board: both survive
  const afterOne = await S.run(acc, doc({ ...joined.doc.settings, depth: 18 }, joined.doc.board), first.doc, "local");
  const afterTwo = await S.run(acc, doc(joined.doc.settings, "wood"), joined.doc, "local");
  assert.equal(afterOne.doc.settings.depth, 18);
  assert.equal(afterTwo.doc.settings.depth, 18);
  assert.equal(afterTwo.doc.board, "wood");
  const stored = sql.prepare("SELECT data FROM settings").get().data;
  assert.ok(!Buffer.from(stored, "base64").toString("latin1").includes("lang"));
});
