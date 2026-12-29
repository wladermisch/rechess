import { test } from "node:test";
import assert from "node:assert/strict";
import { load, plain } from "./load.mjs";

const w = load("lib/chess.global.js", "core.js");
const C = w.FGRCore, Chess = w.__Chess;

const movesOf = (pgn) => { const c = new Chess(); c.loadPgn(pgn); return c.history({ verbose: true }); };
// an engine that calls every position equal and suggests the first legal move it is not asked about
const flatEngine = {
  analyse: async (fen) => {
    const m = new Chess(fen).moves({ verbose: true });
    return m.slice(-2).map((x) => ({ uci: x.from + x.to + (x.promotion || ""), cp: 0 }));
  },
};

test("win expectancy is symmetric and grows with the evaluation", () => {
  assert.equal(C.wp(0), 0.5);
  assert.ok(Math.abs(C.wp(300) + C.wp(-300) - 1) < 1e-12);
  assert.ok(C.wp(100) < C.wp(200));
});

test("a move without loss scores 100, a lost game swing scores near 0", () => {
  assert.ok(C.moveAcc(0.5, 0.5) > 99);
  assert.ok(C.moveAcc(0.95, 0.05) < 10);
  assert.equal(C.meanAcc([]), null);
});

test("the labels follow the lost win expectancy", () => {
  const moves = movesOf("1. e4 e5 2. Nf3 Nc6");
  const evals = [0, 0, 0, 0, 900]; // the fourth move gives away a winning advantage to White
  const pos = evals.map((cp, i) => ({ fen: i ? moves[i - 1].after : moves[0].before, terminal: false, mate: false, lines: [{ uci: "a2a3", cp: i % 2 ? -cp : cp }, { uci: "h2h3", cp: i % 2 ? -cp : cp }] }));
  const { cls, acc } = C.classify(moves, pos);
  assert.equal(cls[3], "blunder");
  assert.ok(acc.w > acc.b);
});

test("a shared review opens with the same moves and labels", async () => {
  const rec = await C.analyseGame({ pgn: "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0", engine: flatEngine, depth: 10, cache: {} });
  const back = await C.unpackShare(await C.packShare(rec));
  assert.deepEqual(plain(back.moves.map((m) => m.san)), ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"]);
  assert.deepEqual(plain(back.cls), plain(rec.cls));
  assert.equal(back.headers.Result, "1-0");
});

test("a damaged share link is refused", async () => {
  await assert.rejects(C.unpackShare("qqqq"), /share/);
});

test("the exported PGN keeps the moves and can be read again", async () => {
  const rec = await C.analyseGame({ pgn: '[White "Ann"]\n\n1. d4 d5 2. c4 e6', engine: flatEngine, depth: 8, cache: {} });
  const pgn = C.toPgn(rec, (san) => "better: " + san);
  assert.deepEqual(plain(movesOf(pgn).map((m) => m.san)), ["d4", "d5", "c4", "e6"]);
  assert.match(pgn, /\[%eval 0\.00\]/);
});

test("a game that goes on past fifty moves without capture or pawn move is still analysed", async () => {
  // from this position both kings shuffle; after move 2 the fifty-move counter has passed 100 half moves
  const pgn = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/R3K3 w - - 98 80"]\n\n80. Ra2 Kd8 81. Ra3 Kc8 82. Ra4 Kb8';
  const asked = [];
  const rec = await C.analyseGame({ pgn, engine: { analyse: (fen) => { asked.push(fen); return flatEngine.analyse(fen); } }, depth: 8, cache: {} });
  assert.equal(rec.moves.length, 6);
  assert.equal(asked.length, 6); // all but the last, where the draw ends the game
});

test("the position cache returns deep enough entries of the same model and drops the oldest", () => {
  const fen = new Chess().fen(), cache = {};
  C.cachePut(cache, fen, 12, "lite", [{ uci: "e2e4", cp: 30 }]);
  assert.ok(C.cacheGet(cache, fen, 10, "lite"));
  assert.equal(C.cacheGet(cache, fen, 14, "lite"), null);
  assert.equal(C.cacheGet(cache, fen, 10, "full"), null);
  const big = { a: { u: 1 }, b: { u: 3 }, c: { u: 2 } };
  assert.deepEqual(Object.keys(C.cacheTrim(big, 2)).sort(), ["b", "c"]);
});
