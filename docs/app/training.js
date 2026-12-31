// Training: daily puzzle, coach, analysis board, weaknesses (own mistakes), openings and endgames, plus the full-screen trainer.
// Shared by the dashboard (extension and web) and the phone layout of the web app. The page passes what differs:
//   cls       move classes { name, sym, col }
//   user()    chess.com name            moments()  own key moments [{ p, cls, san, fen, uci, best, loss, color, opp, ts, id }]
//   engine()  { model, depth }          open(cfg)  opens an engine { analyse(fen, depth), close() }
//   storage   { get(), set(value) }     go(sub)    shows a part of the training page
//   toast(text)
//   background  analyses more of the user's games while they train:
//               { pending() -> number, next(onProgress(p, label), isCancelled) -> Promise<{ label } | null>, stop() }
window.KBTraining = (() => {
  const Chess = window.__Chess, BAD = ["blunder", "mistake", "miss"], SUBS = ["start", "daily", "coach", "board", "weaknesses", "openings", "endgames"];
  const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const asMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const uciOf = (m) => m.from + m.to + (m.promotion || "");
  const dayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

  // ---------- Moves in plain words (not everyone reads notation) ----------
  const NAME = { p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" };
  const A = { p: "a pawn", n: "a knight", b: "a bishop", r: "a rook", q: "a queen" };
  const THE = { n: "the knight", b: "the bishop", r: "the rook", q: "the queen" };
  function say(mv) {
    if (mv.flags.includes("k")) return t("Castle kingside");
    if (mv.flags.includes("q")) return t("Castle queenside");
    const s = t(mv.captured ? "{p} takes on {sq}" : "{p} to {sq}", { p: t(NAME[mv.piece]), sq: mv.to });
    return !mv.promotion ? s : s + (mv.promotion === "q" ? ", " + t("becomes a queen") : " = " + t(NAME[mv.promotion]));
  }
  const sayFull = (mv) => (mv.san === mv.to ? say(mv) : `${say(mv)} (${mv.san})`);
  function tryMove(fen, uci) { try { const g = new Chess(fen); return { mv: g.move(asMove(uci)), g }; } catch { return null; } }
  const evS = (l, sign) => (!l ? "–" : l.mate !== undefined ? (sign * l.mate > 0 ? "+" : "−") + "M" + Math.abs(l.mate) : (sign * l.cp >= 0 ? "+" : "−") + (Math.abs(l.cp) / 100).toFixed(1));
  // What a move achieves, in one sentence. `line`: engine line for the side that moves, if known
  function whyMove(fen, uci, line) {
    const r = tryMove(fen, uci); if (!r || !r.mv) return "";
    const { mv, g } = r, before = new Chess(fen), foe = mv.color === "w" ? "b" : "w";
    if (g.isCheckmate()) return t("That is checkmate.");
    if (line && line.mate !== undefined && line.mate > 0) return t("This forces checkmate in {n} moves.", { n: line.mate });
    if (mv.captured) return t(g.attackers(mv.to, foe).length ? "Captures {piece}." : "Wins {piece} for free.", { piece: t(A[mv.captured]) });
    if (g.inCheck()) return t("Gives check, so your opponent has to react.");
    if (THE[mv.piece] && before.attackers(mv.from, foe).length) return t("Brings {piece} out of danger.", { piece: t(THE[mv.piece]) });
    return t("A good move that keeps your position healthy.");
  }
  function replyText(fen, line) {
    if (!line || !line.uci) return "";
    const r = tryMove(fen, line.uci); if (!r || !r.mv) return "";
    const { mv, g } = r, m = sayFull(mv);
    // this is the opponent's answer to your move, not a hint for you: say so plainly
    if (g.isCheckmate()) return t("Your opponent answers {m}: checkmate.", { m });
    if (line.mate !== undefined && line.mate > 0) return t("Your opponent answers {m} and mates you in {n} moves.", { m, n: line.mate });
    if (mv.captured && !g.attackers(mv.to, mv.color === "w" ? "b" : "w").length) return t("Your opponent answers {m} and wins {piece}.", { m, piece: t(A[mv.captured]) });
    return t("Your opponent answers {m}.", { m });
  }

  function create(env) {
    const CLS = env.cls, boardSvg = KBBoard.svg;
    const badge = (c) => `<span class="trn-badge" style="background:${CLS[c].col}">${CLS[c].sym}</span>`;

    // ---------- Progress: streak, solved puzzles, finished lessons ----------
    const EMPTY = () => ({ days: {}, solved: {}, total: { done: 0, first: 0 }, dailies: {}, lessons: {} });
    let P = EMPTY();
    const load = async () => {
      const v = await env.storage.get().catch(() => null);
      P = { ...EMPTY(), ...(v && typeof v === "object" ? v : {}) };
      const d = EMPTY(); Object.keys(d).forEach((k) => { if (!P[k] || typeof P[k] !== "object") P[k] = d[k]; });
    };
    const has = (k) => !!(P.days[k] && P.days[k].done > 0);
    function streak() {
      const at = (n) => dayKey(ago(n));
      let off = has(at(0)) ? 0 : 1, cur = 0;
      while (has(at(off))) { cur++; off++; }
      let best = 0, run = 0, prev = null;
      Object.keys(P.days).filter(has).sort().forEach((k) => { const d = new Date(k + "T12:00:00"); run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; });
      return { cur, best, today: has(at(0)), last: Array.from({ length: 14 }, (_, i) => has(at(13 - i))) };
    }
    const nDays = (n) => t(n === 1 ? "{n} day" : "{n} days", { n });
    const flame = (s) => `<span class="trn-flame${s.today ? " on" : ""}" aria-hidden="true">${KBIcon("flame", 26)}</span>`;
    const dots = (s) => `<div class="trn-dots" aria-hidden="true">${s.last.map((on, i) => `<i class="${on ? "on" : ""}${i === 13 ? " now" : ""}"></i>`).join("")}</div>`;
    function record(job, first) {
      const today = dayKey(new Date()), before = streak().cur, d = (P.days[today] = P.days[today] || { done: 0, first: 0 });
      d.done++; P.total.done++; if (first) { d.first++; P.total.first++; }
      P.solved[job.key] = today;
      if (job.type === "opening" || job.type === "endgame") P.lessons[job.key] = { at: today, n: ((P.lessons[job.key] || {}).n || 0) + 1 };
      if (job.day) P.dailies[job.day] = today;
      env.storage.set(P);
      const now = streak().cur;
      if (now > before) env.toast(t("Streak: {n}", { n: nDays(now) }));
    }

    // ---------- Jobs: everything the trainer can run ----------
    const keyOf = (m) => m.id + ":" + m.p;
    // own mistakes from analysed games, plus those from games against the coach (kept with the training progress)
    const coachMistakes = () => (P.coach && Array.isArray(P.coach.mistakes) ? P.coach.mistakes : []);
    const mistakes = () => [...env.moments(), ...coachMistakes()].filter((m) => BAD.includes(m.cls)).sort((a, b) => b.loss - a.loss || b.ts - a.ts);
    const mistakeJob = (m) => ({ type: "mistake", key: keyOf(m), side: m.color, fen: m.fen, m });
    function puzzleJob(line, extra) {
      const [id, fen, moves, rating, themes] = line.split("|"), mv = moves.split(" ");
      return { type: "puzzle", key: "li:" + id, id, fen, side: fen.split(" ")[1] === "w" ? "b" : "w", moves: mv, rating: +rating, themes: themes ? themes.split(",") : [], ...extra };
    }
    // Same calendar date, same puzzle, for everyone
    function dailyJob(d = new Date()) {
      const L = KBPuzzles.daily, n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
      return puzzleJob(L[((n % L.length) + L.length) % L.length], { day: dayKey(d) });
    }
    const dailyDone = (d = new Date()) => !!P.dailies[dayKey(d)];
    const startFen = new Chess().fen();
    const openingJob = (o, recall) => ({ type: "opening", key: "op:" + o.id, side: o.side, fen: startFen, o, recall });
    const endgameJob = (e) => ({ type: "endgame", key: "eg:" + e.id, side: e.fen.split(" ")[1], fen: e.fen, e });
    const afterFirst = (j) => tryMove(j.fen, j.moves[0]).g.fen();
    const level = (r) => t(r < 850 ? "Easy" : r < 1100 ? "Medium" : "Hard");
    const sideText = (c) => t(c === "w" ? "White to move" : "Black to move");

    // ---------- Pages ----------
    let sub = "start", sort = "loss", shown = 24;
    const SUB = { daily: "Daily puzzle", coach: "Coach", board: "Analysis board", weaknesses: "Weaknesses", openings: "Openings", endgames: "Endgames" };
    function view(want) {
      sub = SUBS.includes(want) ? want : "start"; // no page named: the overview of all exercises
      const s = streak();
      return `<div class="trn">
        <div class="trn-streak">${flame(s)}<div><b>${s.cur ? t("{n} in a row", { n: nDays(s.cur) }) : t("No streak yet")}</b>
          <span>${s.today ? t("Trained today.") : s.cur ? t("Train today to keep your streak.") : t("Finish any exercise to start one.")} ${s.best > 1 ? t("Best: {n}", { n: nDays(s.best) }) : ""}</span></div>${dots(s)}</div>
        ${sub === "start" ? "" : `<div class="trn-head"><button class="trn-btn trn-back" data-sub="start">${KBIcon("prev", 18)}${t("All exercises")}</button>${["coach", "board"].includes(sub) ? "" : `<h2>${t(SUB[sub])}</h2>`}</div>`}
        <div class="trn-page">${{ start: pageStart, daily: pageDaily, coach: pageCoach, board: pageBoard, weaknesses: pageWeak, openings: pageOpenings, endgames: pageEndgames }[sub]()}</div></div>`;
    }
    // everything Training offers, each with what it is and how far you are
    function pageStart() {
      const L = mistakes(), open = L.filter((m) => !P.solved[keyOf(m)]).length, saved = boardSaved();
      const learnt = (p) => Object.keys(P.lessons).filter((k) => k.startsWith(p)).length;
      const tile = (k, icon, about, state, hot) => `<button class="trn-tilebtn${hot ? " hot" : ""}" data-sub="${k}"><span class="trn-ticon">${KBIcon(icon, 24)}</span><span class="trn-ttext"><b>${t(SUB[k])}</b><span>${about}</span><em>${state}</em></span></button>`;
      return `<div class="trn-start">
        ${tile("daily", "daily", t("One position a day, the same for everyone."), dailyDone() ? t("Solved today") : t("Not solved yet"), !dailyDone())}
        ${tile("weaknesses", "target", t("Find the better move in your own games."), L.length ? (open ? t("{n} open", { n: open }) : t("All solved")) : t("Appears once games are analysed"), open > 0)}
        ${tile("coach", "coach", t("A whole game at your strength, with comments on every move."), coachCfg().mode === "adapt" ? t("Adapts to you") : t("Elo {n}", { n: startElo(coachCfg()) }))}
        ${tile("board", "board", t("Move both sides and see evaluation and best move live."), saved ? t("Continue where you left off") : t("Empty board, PGN or FEN"))}
        ${tile("openings", "book", t("Learn the first moves, then play them from memory."), t("{a} of {b} learned", { a: learnt("op:"), b: KBLessons.openings.length }))}
        ${tile("endgames", "flag", t("Win or hold important endings against the engine."), t("{a} of {b} learned", { a: learnt("eg:"), b: KBLessons.endgames.length }))}
      </div>`;
    }
    function pageDaily() {
      const j = dailyJob(), done = dailyDone();
      return `<div class="trn-hero"><div class="trn-mini">${boardSvg(afterFirst(j), j.side === "b", j.moves[0].match(/../g).slice(0, 2))}</div>
        <div><h2>${new Date().toLocaleDateString(KB_I18N.locale(), { weekday: "long", day: "numeric", month: "long" })}</h2>
          <p>${sideText(j.side)} · ${level(j.rating)}</p>
          <p>${done ? t("Solved. The next one comes tomorrow.") : t("Everyone gets the same puzzle today. Find the best moves.")}</p>
          <button class="trn-btn primary" data-daily="0">${done ? t("Play again") : t("Solve puzzle")}</button></div></div>
        <h3>${t("Earlier days")}</h3>
        <div class="trn-grid small">${[1, 2, 3, 4, 5, 6].map((n) => { const d = ago(n), x = dailyJob(d); return card({ attr: `data-daily="${n}"`, fen: afterFirst(x), flip: x.side === "b", title: d.toLocaleDateString(KB_I18N.locale(), { weekday: "short", day: "numeric", month: "short" }), sub: level(x.rating), done: dailyDone(d) }); }).join("")}</div>`;
    }
    // Coach: pick colour and strength, then play a whole game
    function pageCoach() {
      const c = coachCfg(), me = myRating();
      const seg = (g, opts) => `<div class="trn-seg" role="radiogroup" data-g="${g}">${opts.map(([v, label]) => `<button role="radio" aria-checked="${c[g] === v}" class="${c[g] === v ? "on" : ""}" data-v="${v}">${label}</button>`).join("")}</div>`;
      return `<div class="trn-hero trn-coach"><div class="trn-mini">${boardSvg(startFen, c.color === "b")}</div>
        <div><h2>${t("Play against the coach")}</h2>
          <p>${t("A whole game against the computer at the strength you choose. The coach comments on every move, you can take back moves as often as you like, and after a bad one the coach sometimes asks whether you want to.")}</p>
          <div class="trn-field"><span>${t("Your colour")}</span>${seg("color", [["w", t("White")], ["r", t("Random")], ["b", t("Black")]])}</div>
          <div class="trn-field"><span>${t("Strength")}</span>${seg("mode", [["me", me ? t("Your rating ({n})", { n: me }) : t("Your rating")], ["adapt", t("Adaptive")], ["fixed", t("Choose")], ...(nemesis() ? [["nemesis", t("Arch nemesis")]] : [])])}</div>
          <div class="trn-field" data-elo ${c.mode === "fixed" ? "" : "hidden"}><span>${t("Elo")}</span><div class="trn-elo"><input type="range" min="${ELO_MIN}" max="${ELO_MAX}" step="50" value="${c.elo}" aria-label="${t("Elo")}"><b>${c.elo}</b></div></div>
          <p class="trn-small" data-modehint>${modeHint(c)}</p>
          ${canMaia() ? `<div class="trn-field"><span>${t("Engine")}</span>${seg("engine", [["maia", t("Maia (human-like)")], ["sf", "Stockfish"]])}</div>
          <p class="trn-small" data-engine>&nbsp;</p>` : ""}
          <div class="trn-dl" data-dl hidden><i class="trn-bgbar"><i></i></i><span></span></div>
          <button class="trn-btn primary" data-coach>${t("Start game")}</button></div></div>`;
    }
    function modeHint(c) {
      const foe = c.mode === "nemesis" && nemesis();
      if (foe) return t("{name} has beaten you more often than anyone else: {lost} losses, {won} wins in {n} games. The coach takes over and plays at {elo}.", { name: foe.name, lost: foe.lost, won: foe.won, n: foe.n, elo: startElo(c) });
      if (c.mode === "adapt") return t("Starts at {elo}. Good moves make the coach stronger, mistakes make it weaker; the level is kept for the next game.", { elo: startElo(c) });
      if (c.mode === "me" || c.mode === "nemesis") return myRating() ? t("The coach plays at your current chess.com rating.") : t("No rating known yet: load your games first. Until then the coach plays at 1200.");
      return t("The coach plays at the Elo you set.");
    }
    function bindCoach(root) {
      const box = root.querySelector(".trn-coach"); if (!box) return;
      const c = coachCfg(), save = () => env.storage.set(P);
      box.querySelectorAll("[data-g] button").forEach((b) => (b.onclick = () => {
        const g = b.parentElement.dataset.g; c[g] = b.dataset.v; save();
        b.parentElement.querySelectorAll("button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
        box.querySelector("[data-elo]").hidden = c.mode !== "fixed";
        box.querySelector("[data-modehint]").textContent = modeHint(c);
        if (g === "color") box.querySelector(".trn-mini").innerHTML = boardSvg(startFen, c.color === "b");
        if (g === "engine") engineHint();
      }));
      const r = box.querySelector("[data-elo] input"), out = box.querySelector("[data-elo] b");
      r.oninput = () => { c.elo = +r.value; out.textContent = r.value; };
      r.onchange = save;
      const engineHint = () => maiaOk().then((ok) => {
        const el = box.querySelector("[data-engine]"); if (!el) return;
        el.textContent = c.engine === "sf" ? t("A held-back Stockfish: mostly strong moves with a mistake now and then. Plays less like a human.")
          : ok ? t("Maia was trained on millions of human games and plays like a person of that rating.")
          : t("Maia is downloaded once when you start the first game (about {mb}). After that it runs on your device, also offline.", { mb: KBEngines.fmt(KBEngines.MODELS.maia.size) });
      });
      engineHint();
      const go = box.querySelector("[data-coach]"), dl = box.querySelector("[data-dl]");
      go.onclick = async () => {
        if (c.engine !== "sf" && canMaia() && !(await maiaOk())) { // Maia first: download it with a progress bar, then start
          go.disabled = true; dl.hidden = false;
          const bar = dl.querySelector("i i"), txt = dl.querySelector("span");
          txt.textContent = t("Downloading Maia …");
          try {
            await KBEngines.install("maia", (got, total) => { bar.style.width = ((got / total) * 100).toFixed(1) + "%"; txt.textContent = `${t("Downloading Maia …")} ${KBEngines.fmt(got)} / ${KBEngines.fmt(total)}`; });
          } catch (e) {
            go.disabled = false; dl.hidden = true;
            return env.toast(e && e.message === "checksum" ? t("Download was damaged – please try again") : t("Download failed – check your connection"));
          }
          go.disabled = false; dl.hidden = true; engineHint();
          if (!box.isConnected) return; // the user left the page meanwhile
        }
        start([coachJob()], 0, t("Coach"));
      };
    }
    const card = (c) => `<button class="trn-card" ${c.attr}>${boardSvg(c.fen, c.flip)}<span class="trn-cap"><b>${c.lead || ""}${esc(c.title)}</b>${c.done ? `<i class="trn-ok" title="${t("Solved")}">✓</i>` : ""}</span><span class="trn-sub">${esc(c.sub)}</span></button>`;
    function pageWeak() {
      const L = mistakes();
      if (!L.length) return `${bgBox()}<div class="trn-empty"><h2>${t("No puzzles yet")}</h2><p>${t("Your blunders, mistakes and misses become puzzles once games are analysed.")}</p></div>`;
      const open = L.filter((m) => !P.solved[keyOf(m)]).length;
      return `${bgBox()}<p class="trn-lead">${t("Positions from your own games where a better move was possible.")}</p>
        <div class="trn-row"><button class="trn-btn primary" data-weak="next">${open ? t(open === 1 ? "Train {n} open mistake" : "Train {n} open mistakes", { n: open }) : t("Train again")}</button>
          <label class="trn-sort">${t("Sort")} <select data-sort><option value="loss" ${sort === "loss" ? "selected" : ""}>${t("Biggest loss")}</option><option value="recent" ${sort === "recent" ? "selected" : ""}>${t("Newest")}</option></select></label></div>
        <div class="trn-grid">${sorted(L).slice(0, shown).map((m) => card({ attr: `data-weak="${esc(keyOf(m))}"`, fen: m.fen, flip: m.color === "b", lead: badge(m.cls), title: CLS[m.cls].name, sub: `${t("vs {opp}", { opp: m.opp || "?" })} · ${t("Move {n}", { n: Math.ceil(m.p / 2) })} · −${m.loss} %`, done: P.solved[keyOf(m)] })).join("")}</div>
        ${L.length > shown ? `<button class="trn-btn" data-more>${t("Show more")}</button>` : ""}`;
    }
    const sorted = (L) => (sort === "recent" ? L.slice().sort((a, b) => b.ts - a.ts || a.p - b.p) : L);
    function pageOpenings() {
      const end = (o) => { const g = new Chess(); o.moves.forEach((m) => g.move(Array.isArray(m) ? m[0] : m)); return g.fen(); };
      const list = (side) => KBLessons.openings.filter((o) => o.side === side).map((o) => card({ attr: `data-op="${o.id}"`, fen: end(o), flip: side === "b", title: t(o.name), sub: t(o.about), done: P.lessons["op:" + o.id] })).join("");
      return `<p class="trn-lead">${t("First you play the moves with arrows and a short explanation, then once more from memory.")}</p>
        <h3>${t("With White")}</h3><div class="trn-grid">${list("w")}</div><h3>${t("With Black")}</h3><div class="trn-grid">${list("b")}</div>`;
    }
    const goalText = (e) => t(e.goal === "win" ? "Checkmate the king" : e.goal === "promote" ? "Get a queen" : "Hold the draw");
    function pageEndgames() {
      const n = KBPuzzles.endgame.filter((l) => P.solved["li:" + l.split("|")[0]]).length;
      return `<p class="trn-lead">${t("Play these positions against the engine until you reach the goal.")}</p>
        <div class="trn-grid">${KBLessons.endgames.map((e) => card({ attr: `data-eg="${e.id}"`, fen: e.fen, flip: e.fen.split(" ")[1] === "b", title: t(e.name), sub: goalText(e), done: P.lessons["eg:" + e.id] })).join("")}</div>
        <h3>${t("Endgame puzzles")}</h3><p class="trn-lead">${t("{a} of {b} solved. They get harder as you go.", { a: n, b: KBPuzzles.endgame.length })}</p>
        <button class="trn-btn primary" data-egp>${t("Solve puzzles")}</button>`;
    }
    function bind(root) {
      const on = (sel, f) => root.querySelectorAll(sel).forEach((b) => (b.onclick = () => f(b)));
      on("[data-sub]", (b) => env.go(b.dataset.sub));
      on("[data-daily]", (b) => openDaily(+b.dataset.daily));
      on("[data-weak]", (b) => (b.dataset.weak === "next" ? openMistakes() : openMistake(b.dataset.weak)));
      on("[data-more]", () => { shown += 24; env.go(sub); });
      on("[data-op]", (b) => start([openingJob(KBLessons.openings.find((o) => o.id === b.dataset.op))], 0, t("Openings")));
      on("[data-eg]", (b) => { const L = KBLessons.endgames; start(L.map(endgameJob), L.findIndex((e) => e.id === b.dataset.eg), t("Endgames")); });
      on("[data-egp]", () => {
        const L = KBPuzzles.endgame.map((l) => puzzleJob(l)), open = L.filter((j) => !P.solved[j.key]);
        start(open.length ? open : L, 0, t("Endgame puzzles"));
      });
      const s = root.querySelector("[data-sort]"); if (s) s.onchange = () => { sort = s.value; env.go(sub); };
      bindCoach(root); bindBoard(root);
      bgBind(root);
      bgRun(); // whoever is in Training gets more puzzles in the background
    }
    // ----- more puzzles in the background: while Training is open, the next unanalysed game is analysed -----
    const BG = { on: false, label: "", p: 0, extra: 0, found: 0, err: "" };
    const openCount = () => mistakes().filter((m) => !P.solved[keyOf(m)]).length;
    const wanted = () => BG.extra > 0 || openCount() < 5; // keeps a small stock of open mistakes, the button asks for more
    function bgBox() {
      const left = env.background.pending();
      const txt = BG.on && BG.label ? t("Analysing your game vs {opp} … {n}%", { opp: BG.label, n: Math.round(BG.p * 100) })
        : BG.err ? BG.err : left ? (BG.found ? t("{n} new mistakes found. {m} games are not analysed yet.", { n: BG.found, m: left }) : t("{m} of your games are not analysed yet.", { m: left }))
        : t("All your loaded games are analysed.");
      return `<div class="trn-bg" id="trnBg"><span class="trn-bgtxt">${esc(txt)}</span>${BG.on ? `<i class="trn-bgbar"><i style="width:${(BG.p * 100).toFixed(0)}%"></i></i>` : ""}
        ${left ? `<button class="trn-btn" data-bgmore>${t("Analyse 3 more games")}</button>` : ""}</div>`;
    }
    function bgPaint() {
      const el = document.getElementById("trnBg"); if (!el) return;
      const tmp = document.createElement("div"); tmp.innerHTML = bgBox(); el.replaceWith(tmp.firstElementChild || ""); bgBind(document);
      if (T) $("#trStreak").title = BG.on && BG.label ? t("Analysing your game vs {opp} … {n}%", { opp: BG.label, n: Math.round(BG.p * 100) }) : "";
    }
    function bgBind(root) { const b = root.querySelector("[data-bgmore]"); if (b) b.onclick = () => { BG.extra += 3; BG.err = ""; bgRun(); bgPaint(); }; }
    async function bgRun() {
      const B = env.background;
      if (BG.on || !B.pending() || !wanted()) return;
      BG.on = true; BG.err = ""; bgPaint();
      try {
        while (BG.on && B.pending() && wanted()) {
          if (document.hidden) { await sleep(1500); continue; } // nothing happens in a background tab
          const before = mistakes().length;
          const r = await B.next((p, label) => { BG.p = p; BG.label = label; bgPaint(); }, () => !BG.on);
          if (!r) break;
          BG.p = 0; BG.label = ""; if (BG.extra > 0) BG.extra--;
          const fresh = Math.max(0, mistakes().length - before);
          BG.found += fresh;
          if (fresh && !T && sub === "weaknesses" && document.getElementById("trnBg")) env.go(sub); // the new puzzles show up in the list
        }
      } catch (e) { if (BG.on) BG.err = t("The background analysis stopped: {msg}", { msg: (e && e.message) || e }); }
      BG.on = false; BG.label = ""; B.stop(); bgPaint();
    }
    // the page calls this when the user leaves Training
    const stopBackground = () => { if (!BG.on) return; BG.on = false; BG.extra = 0; env.background.stop(); }; // closing the engine ends the running game at once

    const openDaily = (n = 0) => { sub = "daily"; start([dailyJob(ago(n))], 0, t("Daily puzzle")); };
    function openMistakes() { sub = "weaknesses"; const L = mistakes(), open = L.filter((m) => !P.solved[keyOf(m)]); start((open.length ? open : L).map(mistakeJob), 0, t("Weaknesses")); }
    function openMistake(key) { sub = "weaknesses"; const L = sorted(mistakes()), i = L.findIndex((m) => keyOf(m) === key); if (i >= 0) start(L.map(mistakeJob), i, t("Weaknesses")); return i >= 0; }
    // Small tile for the overview / home page; the button gets [data-daily-tile]
    function dailyTile() {
      const j = dailyJob(), s = streak(), done = dailyDone();
      return `<div class="trn trn-tile"><div class="trn-mini">${boardSvg(afterFirst(j), j.side === "b", j.moves[0].match(/../g).slice(0, 2))}</div>
        <div><p>${done ? t("Solved. The next one comes tomorrow.") : `${sideText(j.side)} · ${level(j.rating)}`}</p><p class="trn-tile-s">${flame(s)} ${nDays(s.cur)}</p>
        <button class="trn-btn primary" data-daily-tile>${done ? t("Go to training") : t("Solve puzzle")}</button></div></div>`;
    }

    // ---------- Full-screen trainer ----------
    let T = null, board = null, engineP = null;
    const cache = {};
    function dom() {
      if ($("#trfull")) return;
      const d = document.createElement("div");
      d.id = "trfull"; d.className = "trn trn-full"; d.hidden = true;
      d.innerHTML = `<header class="trn-bar"><button class="trn-btn" id="trBack"></button><b id="trHead"></b><span class="trn-barend"><span id="trStreak"></span><button class="trn-btn icon" id="trSnd"></button></span></header>
        <div class="trn-stage"><div class="trn-left"><div class="trn-player" id="trTop"></div><div class="trn-eval" id="trEval" hidden><i></i><b class="w"></b><b class="b"></b></div><div id="trBoard"></div><div class="trn-player" id="trBot"></div></div>
        <aside class="trn-side"><div class="trn-task" id="trTask"></div><div class="trn-steps" id="trSteps"></div><div id="trRes" class="trn-res" aria-live="polite"></div>
          <div class="trn-btns" id="trBtns"></div><div class="trn-help" id="trHelp"></div></aside></div>`;
      document.body.appendChild(d);
      $("#trBack").onclick = close;
      $("#trSnd").onclick = () => { KBBoard.setSound(!KBBoard.soundOn()); soundBtn(); if (KBBoard.soundOn()) KBBoard.sound("move"); };
      document.addEventListener("keydown", (e) => {
        if (!T || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.toLowerCase(), hit = (id) => { const b = $(id); if (b) { e.preventDefault(); b.click(); } };
        if (k === "escape") close(); else if (k === "h") hit("#trHint"); else if (k === "r") { hit("#trRetry"); hit("#trLook"); } else if (k === "n") hit("#trNext"); else if (k === "arrowleft") hit("#trUndo"); else if (k === "arrowright") hit("#trFwd"); else if (k === "home") hit("#trFirst"); else if (k === "end") hit("#trLast"); else if (k === "f") hit("#trFlip");
      });
    }
    const soundBtn = () => { const b = $("#trSnd"); b.innerHTML = KBIcon(KBBoard.soundOn() ? "sound" : "mute", 20); b.title = KBBoard.soundOn() ? t("Sound on") : t("Sound off"); b.setAttribute("aria-label", b.title); };
    function start(jobs, i, head) {
      if (!jobs.length) return;
      dom();
      T = { jobs, i };
      ["#trTask", "#trRes", "#trBtns", "#trTop", "#trBot"].forEach((x) => delete $(x).dataset.html);
      $("#trfull").hidden = false; document.body.classList.add("trn-open");
      $("#trBack").innerHTML = KBIcon("back", 20) + t(after ? "Back" : "Training"); $("#trHead").textContent = head;
      const help = T.jobs[0].type === "board" ? t("Right-click and drag draws arrows, right-click a square marks it. Keys: ← → through the moves, F flip.") : T.jobs[0].type === "coach" ? t("Right-click and drag draws arrows, right-click a square marks it. Key: H hint.") : t("Right-click and drag draws arrows, right-click a square marks it. Keys: H hint, R retry, N next, ← back.");
      $("#trHelp").innerHTML = esc(help).replace(/←|→/g, (x) => `<kbd>${KBIcon(x === "←" ? "back" : "fwd", 13)}</kbd>`);
      soundBtn();
      if (board) board.destroy();
      board = KBBoard.create($("#trBoard"), {
        enabled: () => !!T && T.state === "play",
        canSelect: (q) => { const p = T.ch.get(q); return !!p && p.color === T.ch.turn(); },
        legal: (q) => T.ch.moves({ square: q, verbose: true }).map((x) => x.to),
        onBlocked: () => env.toast(T.ch.inCheck() ? t("You are in check: only moves that stop the check are allowed.") : t("This piece cannot move right now: it is blocked or pinned to the king.")),
        onMove: (f, to, dropped) => userMove(f, to, dropped),
      });
      loadJob();
    }
    function close(silent) {
      if (!T) return;
      T = null; combo = 0; $("#trfull").hidden = true; document.body.classList.remove("trn-open");
      if (board) { board.destroy(); board = null; }
      if (engineP) { engineP.then((e) => e.close()).catch(() => {}); engineP = null; }
      const then = after; after = null;
      if (silent !== true) (then || (() => env.go(sub)))();
    }
    // `run` changes with every position that is loaded: anything async checks it before touching the board
    let run = 0;
    const alive = (id) => !!T && run === id;
    const play = (mv, animate = true) => { board.applyMove(mv, animate); KBBoard.sound(KBBoard.sndFor(mv, T.ch.inCheck())); };

    const paintStreak = () => { const s = streak(); $("#trStreak").innerHTML = `${combo >= 2 ? `<b class="trn-combo" title="${t("Right answers in a row")}">×${combo}</b> ` : ""}${flame(s)} ${nDays(s.cur)}`; };
    const STRONG = ["best", "excellent", "brilliant", "great"];
    // good answers in a row, over all exercises since the trainer was opened: the tones climb with it
    let combo = 0;
    const strongRun = () => {
      const L = T.a && T.job.type === "board" ? T.a.cls.slice(0, T.a.i).filter((_, i) => (T.a.i - 1 - i) % 2 === 0) : T.log.map((e) => e.cls);
      let n = 0; for (let i = L.length - 1; i >= 0; i--) { if (STRONG.includes(L[i])) n++; else if (!["book", "good"].includes(L[i])) break; } return n;
    };
    const mark = (e, fx = true) => { const c = CLS[e.cls]; board.setBadge(e.mv.to, c.sym, c.col); if (fx) board.celebrate(e.mv.to, e.cls, c.col, { run: strongRun(), quiet: !["coach", "board"].includes(T.job.type) }); }; // elsewhere "correct" and "wrong" already sound
    const isWeak = (e) => BAD.includes(e.cls) || e.cls === "inaccuracy";
    async function loadJob() {
      const job = T.jobs[T.i], id = ++run;
      Object.assign(T, { job, ch: new Chess(job.fen), lastReply: "", state: "intro", fails: 0, hints: 0, log: [], fail: null, offer: null, note: "", ply: 0, own: 0 });
      T.max = job.type === "puzzle" ? job.moves.length >> 1 : job.type === "opening" ? job.o.moves.filter(Array.isArray).length : job.type === "mistake" ? 3 : 0;
      board.setFlipped(job.side === "b"); board.setPosition(job.fen); board.clearMarks();
      const who = (el, name, side) => { delete $(el).dataset.html; $(el).innerHTML = `<span class="trn-pc ${side}"></span><b>${esc(name)}</b>`; };
      who("#trTop", job.m ? job.m.opp || "?" : t("Opponent"), job.side === "w" ? "b" : "w"); who("#trBot", env.user() || t("You"), job.side);
      paintStreak();
      $("#trfull").dataset.type = job.type; $("#trEval").hidden = job.type !== "board";
      if (job.type === "board") return boardStart(id);
      if (job.type === "mistake") await showOwnMove(id);
      else if (job.type === "puzzle") {
        panel(); await sleep(600); if (!alive(id)) return;
        play(T.ch.move(asMove(job.moves[0]))); T.ply = 1;
        await sleep(250); if (alive(id)) ready();
      } else if (job.type === "opening") await openingStep(id);
      else if (job.type === "coach") await coachStart(id);
      else ready();
    }
    // Shows what was played in the game, then takes it back
    async function showOwnMove(id) {
      const { job } = T, m = job.m, r = tryMove(job.fen, m.uci);
      T.state = "intro"; T.fail = null; panel();
      if (!r || !r.mv) return ready();
      await sleep(600); if (!alive(id)) return;
      board.applyMove(r.mv, true); KBBoard.sound(KBBoard.sndFor(r.mv, r.g.inCheck())); board.setBadge(r.mv.to, CLS[m.cls].sym, CLS[m.cls].col); panel();
      await sleep(1900); if (!alive(id)) return;
      await board.undoMove(r.mv); if (!alive(id)) return;
      ready();
    }
    function ready() { T.state = "play"; panel(); }

    // ----- engine -----
    async function analyse(fen, depth) {
      const cfg = env.engine(), d = depth || Math.min(cfg.depth || 14, 14), k = FGRCore.fenKey(fen) + "@" + d;
      if (cache[k]) return cache[k];
      if (!engineP) engineP = env.open({ workers: 1, model: cfg.model, quick: false, quickDepth: 8, decisive: 3000 });
      let lines;
      try { lines = await (await engineP).analyse(fen, d); } catch (e) { engineP = null; throw e; } // the next move starts a fresh engine
      if (!lines || !lines.length) throw new Error("no line");
      return (cache[k] = lines);
    }
    const winOf = (l) => FGRCore.wp(FGRCore.effCp(l));
    const clsOf = (l) => (l <= 0.02 ? "excellent" : l <= 0.05 ? "good" : l <= 0.1 ? "inaccuracy" : l <= 0.2 ? "mistake" : "blunder");

    // ----- your move -----
    async function userMove(from, to, dropped) {
      if (T.job.type === "board") return boardMove(from, to, dropped);
      const { ch, job } = T, id = run, pc = ch.get(from), fen = ch.fen();
      let mv; try { mv = ch.move({ from, to, promotion: pc && pc.type === "p" && /[18]$/.test(to) ? "q" : undefined }); } catch { return; }
      const uci = uciOf(mv), e = { mv, uci, fen, title: sayFull(mv) };
      play(mv, !dropped); T.state = "check"; T.hintShown = false;
      if (job.type === "opening") return openingMove(id, e);
      if (job.type === "puzzle") return puzzleMove(id, e);
      panel();
      try {
        const before = await analyse(fen), over = ch.isGameOver();
        const after = over ? null : await analyse(ch.fen());
        if (!alive(id)) return;
        e.before = before; e.after = after;
        e.win = ch.isCheckmate() ? 1 : over ? 0.5 : 1 - winOf(after[0]); e.over = over;
        e.loss = Math.max(0, winOf(before[0]) - e.win);
        // the engine's own second choice: compare both lines of the same search, two separate searches differ by a few % of noise
        if (before[1] && before[1].uci === uci) e.loss = Math.max(0, winOf(before[0]) - winOf(before[1]));
      } catch {
        if (!alive(id)) return;
        env.toast(t("The engine could not check this move."));
        ch.undo(); await board.undoMove(mv); return alive(id) && ready();
      }
      if (job.type === "coach") coachMove(id, e); else if (job.type === "mistake") mistakeMove(id, e); else endgameMove(id, e);
    }
    function good(e, text) { e.ok = true; e.text = text; T.log.push(e); combo++; mark(e); paintStreak(); }
    function wrong(e, text, line) {
      T.fails++; T.state = "fail"; T.fail = { ...e, text, line: lineOf(line), shown: [] }; combo = 0; paintStreak();
      mark(e); KBBoard.sound("wrong"); panel();
      showLine(T.fail);
    }
    // ----- what the opponent would do: the engine's line after a wrong move, played on the board -----
    const lineOf = (l) => (l && l.pv && l.pv.length ? l.pv.slice(0, 4) : l && l.uci ? [l.uci] : []);
    const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const material = (g, c) => g.board().flat().reduce((a, x) => a + (x ? (x.color === c ? 1 : -1) * VALUE[x.type] : 0), 0);
    // the opponent's answer in words, then the rest of the line and what it costs
    function lineText(fen, l) {
      const first = replyText(fen, l), pv = lineOf(l); if (pv.length < 2) return first;
      const g = new Chess(fen), me = g.turn() === "w" ? "b" : "w", start = material(g, me), said = [];
      try { pv.forEach((u, i) => { const mv = g.move(asMove(u)); if (i) said.push(sayFull(mv)); }); } catch { return first; }
      const lost = start - material(g, me);
      return `${first} ${t("After that: {moves}.", { moves: said.join(", ") })}${lost >= 2 ? " " + t("Along this line you lose material worth {n} pawns.", { n: lost }) : lost === 1 ? " " + t("Along this line you lose a pawn.") : ""}`;
    }
    let lineRun = 0;
    async function showLine(f) {
      if (!f || !f.line.length) return;
      const my = ++lineRun, g = new Chess(T.ch.fen()), id = run;
      f.playing = true; panel();
      for (let i = 0; i < f.line.length; i++) {
        await sleep(i ? 950 : 750);
        if (!alive(id) || T.fail !== f || T.state !== "fail" || my !== lineRun) return;
        let mv; try { mv = g.move(asMove(f.line[i])); } catch { break; }
        board.applyMove(mv, true); KBBoard.sound(KBBoard.sndFor(mv, g.inCheck())); f.shown.push(mv);
      }
      f.playing = false; panel();
    }
    // puts the board back to the wrong move, before Retry, the solution or a replay
    async function hideLine(f) {
      lineRun++; if (!f) return; f.playing = false;
      while (f.shown.length) await board.undoMove(f.shown.pop());
    }
    async function lineAgain() {
      const f = T && T.fail; if (!f || T.state !== "fail" || f.playing) return;
      await hideLine(f); mark(f, false); board.setLast(f.mv.from, f.mv.to); showLine(f);
    }
    async function opponent(id, uci, wait = 600) {
      T.state = "wait"; panel(); await sleep(wait); if (!alive(id)) return false;
      const mv = T.ch.move(asMove(uci)), last = T.log[T.log.length - 1];
      if (last && !last.reply) last.reply = mv; // Back takes both moves back
      T.lastReply = sayFull(mv); play(mv); return true;
    }
    function finish() {
      const clean = T.fails === 0 && T.hints === 0;
      T.state = "solved"; KBBoard.sound(clean ? "win" : "done"); if (clean) board.confetti();
      if (T.ch.isCheckmate()) board.showMate(T.ch.fen());
      record(T.job, clean);
      paintStreak();
      panel();
    }
    const evalText = (e) => t("Evaluation for you: {b} before, {a} now.", { a: evS(e.after && e.after[0], -1), b: evS(e.before[0], 1) });

    async function mistakeMove(id, e) {
      const { m } = T.job, first = !T.log.length, same = first && e.uci === m.uci, isBest = !same && (e.uci === e.before[0].uci || (first && e.uci === m.best));
      e.cls = same ? m.cls : isBest ? "best" : clsOf(e.loss);
      if (same || !["best", "excellent", "good"].includes(e.cls)) {
        return wrong(e, `${same ? t("That is the move from your game.") : t("This costs {n}% win chance.", { n: Math.round(e.loss * 100) })} ${e.after ? lineText(T.ch.fen(), e.after[0]) : ""} ${e.after ? evalText(e) : ""}`, e.after && e.after[0]);
      }
      // a decent move, but a better one exists: every time, the player decides whether to look for it
      if (!isBest && (e.cls === "good" || betterExists(e))) return offerBetter(e, accept);
      accept(id, e);
    }
    function offerBetter(e, go) {
      e.go = go; T.offer = e; T.state = "better"; mark(e); KBBoard.sound("correct");
      panel();
    }
    // Worth another look: at least 3% win chance more, or a forced mate that was missed. Tiny differences are only engine noise.
    function betterExists(e) {
      const top = e.before[0], mine = e.after && e.after[0];
      if (e.over) return false;
      return e.loss >= 0.03 || (top.mate > 0 && top.mate <= 4 && !(mine && mine.mate < 0));
    }
    async function accept(id, e) {
      good(e, whyMove(e.fen, e.uci, e.uci === e.before[0].uci ? e.before[0] : null));
      if (e.over || T.log.length >= T.max || e.win >= 0.93) return finish();
      if (T.state !== "better") KBBoard.sound("correct", combo);
      T.offer = null;
      if (await opponent(id, e.after[0].uci)) { if (T.ch.isGameOver()) finish(); else ready(); }
    }
    async function lookAgain() {
      const e = T && T.offer, id = run; if (!e) return;
      T.state = "wait"; T.offer = null; T.hintShown = false; T.ch.undo();
      await board.undoMove(e.mv); if (alive(id)) ready();
    }
    const takeIt = () => { if (T && T.offer) T.offer.go(run, T.offer); };
    // Back: takes your last move (and the answer to it) back, to look for a better one. Openings run on their own, the coach has its own Take back.
    const canBack = () => !!T && ["mistake", "puzzle", "endgame"].includes(T.job.type) && ["play", "solved"].includes(T.state) && T.log.length > 0;
    async function back() {
      if (!canBack()) return;
      const id = run, e = T.log.pop(), { job } = T;
      T.state = "wait"; T.hintShown = false; board.setHint(null); panel();
      if (e.reply) { T.ch.undo(); await board.undoMove(e.reply); if (!alive(id)) return; }
      T.ch.undo(); await board.undoMove(e.mv); if (!alive(id)) return;
      if (job.type === "puzzle") T.ply -= e.reply ? 2 : 1;
      if (job.type === "endgame") T.own = Math.max(0, T.own - 1);
      const prev = T.log[T.log.length - 1];
      T.lastReply = prev && prev.reply ? sayFull(prev.reply) : "";
      if (prev && prev.reply) board.setLast(prev.reply.from, prev.reply.to);
      else if (job.type === "puzzle") board.setLast(job.moves[0].slice(0, 2), job.moves[0].slice(2, 4));
      ready();
    }
    async function puzzleMove(id, e) {
      const { job, ch } = T, want = job.moves[T.ply];
      if (e.uci === want || ch.isCheckmate()) {
        e.cls = "best"; good(e, whyMove(e.fen, e.uci)); T.ply++;
        if (ch.isCheckmate() || T.ply >= job.moves.length) return finish();
        KBBoard.sound("correct", combo);
        if (await opponent(id, job.moves[T.ply])) { T.ply++; ready(); }
        return;
      }
      e.cls = "mistake"; e.best = want; wrong(e, t("There is something better."));
      // explain why, as soon as the engine has looked at it
      const f = T.fail, fen = ch.fen();
      if (!ch.isGameOver()) Promise.all([analyse(e.fen), analyse(fen)]).then(([b, a]) => {
        if (!alive(id) || T.fail !== f) return;
        const loss = winOf(b[0]) - (1 - winOf(a[0]));
        if (loss <= 0.05) { // not the solution, but no mistake either
          T.fails--; f.cls = "good"; f.ok = true; f.text = t("A good move. The puzzle is looking for an even better one."); board.setBadge(e.mv.to, CLS.good.sym, CLS.good.col);
        } else { f.text = `${t("There is something better.")} ${lineText(fen, a[0])}`; f.line = lineOf(a[0]); }
        panel();
        if (!f.ok) showLine(f);
      }).catch(() => {});
    }

    // ----- openings: guided first, then from memory -----
    async function openingStep(id) {
      const { job } = T, L = job.o.moves;
      while (T.ply < L.length && !Array.isArray(L[T.ply])) {
        T.state = "wait"; panel(); await sleep(T.ply ? 650 : 500); if (!alive(id)) return;
        play(T.ch.move(L[T.ply])); T.ply++;
      }
      if (T.ply >= L.length) {
        if (job.recall) return finish();
        T.state = "learned"; KBBoard.sound("done"); return panel();
      }
      T.next = new Chess(T.ch.fen()).move(L[T.ply][0]); T.note = t(L[T.ply][1]);
      ready();
      if (!job.recall) board.setHint(uciOf(T.next));
    }
    function openingMove(id, e) {
      const { job } = T;
      if (e.uci !== uciOf(T.next)) { e.cls = "inaccuracy"; e.best = uciOf(T.next); return wrong(e, t("Not part of this line. Here you play {m}.", { m: sayFull(T.next) })); }
      e.cls = "book"; good(e, T.note); T.ply++;
      if (job.recall) KBBoard.sound("correct", combo);
      panel(); openingStep(id);
    }

    // ----- endgames against the engine -----
    async function endgameMove(id, e) {
      const { job, ch } = T, g = job.e, win = g.goal !== "draw";
      e.cls = e.uci === e.before[0].uci ? "best" : clsOf(e.loss);
      const bad = win ? !ch.isCheckmate() && (e.over || e.win < 0.7) : e.win < 0.3;
      if (bad) {
        if (["best", "excellent", "good"].includes(e.cls)) e.cls = "mistake";
        return wrong(e, ch.isStalemate() ? t("Stalemate: your opponent has no move, so it is a draw.") : `${win ? t("Now the win is gone.") : t("Now the position is lost.")} ${e.after ? lineText(ch.fen(), e.after[0]) : ""}`, e.after && e.after[0]);
      }
      const exact = e.cls === "best";
      if (!["best", "excellent", "good"].includes(e.cls)) e.cls = "good"; // still reaches the goal
      // reaches the goal, but noticeably slower than the best move: the player may look for it
      if (!exact && e.loss >= 0.02 && !e.over && !(g.goal === "promote" && e.mv.promotion)) return offerBetter(e, endgameGo);
      endgameGo(id, e);
    }
    async function endgameGo(id, e) {
      const { job, ch } = T, g = job.e, win = g.goal !== "draw";
      T.offer = null;
      T.own++; good(e, whyMove(e.fen, e.uci, win && e.uci === e.before[0].uci ? e.before[0] : null));
      if (ch.isCheckmate() || (g.goal === "promote" && e.mv.promotion) || (!win && (e.over || T.own >= g.moves))) return finish();
      if (!(await opponent(id, e.after[0].uci, 450))) return;
      if (ch.isGameOver()) { // draw by repetition, 50 moves …
        if (!win) return finish();
        T.fails++; T.state = "fail"; T.fail = null; KBBoard.sound("wrong"); return panel();
      }
      ready();
    }

    // ----- coach: a whole game against the engine at a chosen strength -----
    // Strength: "me" = the user's chess.com rating, "adapt" = follows how well you play, "fixed" = the number on the slider.
    const ASKS = 3, ELO_MIN = 400, ELO_MAX = 2500;
    const clampElo = (n) => Math.max(ELO_MIN, Math.min(ELO_MAX, Math.round(n / 10) * 10));
    const myRating = () => { const r = env.rating ? +env.rating() || 0 : 0; return r > 0 ? r : 0; };
    function coachCfg() { // kept in the training progress, so it syncs with it
      const d = { color: "w", mode: myRating() ? "me" : "adapt", elo: clampElo(myRating() || 1200), adapt: 0, engine: "maia" };
      if (!P.coach || typeof P.coach !== "object") P.coach = {};
      Object.keys(d).forEach((k) => { if (P.coach[k] === undefined) P.coach[k] = d[k]; });
      return P.coach;
    }
    // The player you lost to most often (from the game history), for "Arch nemesis": the same strength under the same name
    function nemesis() {
      const by = {};
      (env.games ? env.games() : []).forEach((g) => {
        if (!g.opp || (g.r && g.r !== "chess")) return;
        const e = (by[g.opp.toLowerCase()] ||= { name: g.opp, lost: 0, won: 0, n: 0, elo: 0, t: 0 });
        e.n++; if (g.res === "l") e.lost++; if (g.res === "w") e.won++;
        if (g.t >= e.t) { e.t = g.t; e.elo = +g.oR || e.elo; }
      });
      return Object.values(by).filter((e) => e.lost).sort((a, b) => b.lost - a.lost || a.won - b.won || b.t - a.t)[0] || null;
    }
    const startElo = (c) => (c.mode === "nemesis" && nemesis() ? clampElo(nemesis().elo || myRating() || 1200) : clampElo(c.mode === "fixed" ? c.elo : c.mode === "adapt" ? c.adapt || myRating() || 1200 : myRating() || 1200));
    const coachJob = () => { const c = coachCfg(), side = c.color === "r" ? (Math.random() < 0.5 ? "w" : "b") : c.color; return { type: "coach", key: "coach", foe: c.mode === "nemesis" && nemesis() ? nemesis().name : "", side, fen: startFen, mode: c.mode, elo: startElo(c), engine: c.engine }; };
    // Maia needs its scripts on the page; the extension's dashboard and the web app both have them
    const canMaia = () => !!(window.KBMaia && window.KBEngines && KBEngines.MODELS && KBEngines.MODELS.maia);
    async function maiaOk() { try { return canMaia() && (await KBEngines.installed("maia")); } catch { return false; } }
    const coachName = () => `${T.job.foe || t("Coach")} (${T.c.elo})`;
    const coachWho = () => { $("#trTop").innerHTML = `<span class="trn-pc ${T.job.side === "w" ? "b" : "w"}"></span><b>${esc(coachName())}</b>`; };
    const sayC = (text, extra) => { T.c.chat.push({ text, ...extra }); };
    async function coachStart(id) {
      const { job } = T;
      T.c = { elo: job.elo, mode: job.mode, asks: 0, chat: [], n: {}, moves: 0, over: null, maia: false };
      panel(); T.c.maia = job.engine !== "sf" && (await maiaOk());
      if (!alive(id)) return;
      coachWho();
      sayC((job.foe ? t("Time for revenge: I stand in for {name} and play at about {elo}.", { name: job.foe, elo: T.c.elo }) : t("Hi! I play at about {elo} today.", { elo: T.c.elo })) + " " + (T.c.mode === "adapt" ? t("I get stronger when you play well and weaker after mistakes.") + " " : "") + t("You can take back moves as often as you like."));
      if (job.side === "b") return coachReply(id);
      ready();
    }
    // the move the coach plays: Maia (human-like, if downloaded) or Stockfish held back by depth and the odd weaker move
    async function pickMove(fen) {
      const C = T.c, elo = C.elo;
      if (C.maia) {
        try {
          const r = await KBMaia.predict(fen, Math.max(600, Math.min(2600, elo)), Math.max(600, Math.min(2600, myRating() || elo)));
          const L = r.moves.filter((m, i) => i === 0 || m.p >= 0.04).slice(0, 6), sum = L.reduce((a, m) => a + m.p, 0);
          let x = Math.random() * sum; for (const m of L) { x -= m.p; if (x <= 0) return m.uci; }
          return L[0].uci;
        } catch { C.maia = false; }
      }
      const legal = new Chess(fen).moves({ verbose: true }), rnd = (a) => a[Math.floor(Math.random() * a.length)];
      if (Math.random() < Math.max(0, Math.min(0.3, (1500 - elo) / 2500))) return uciOf(rnd(legal));
      const lines = await analyse(fen, Math.max(2, Math.min(14, Math.round(2 + (elo - 400) / 150))));
      const slack = Math.max(0.02, Math.min(0.4, (2400 - elo) / 4000));
      if (lines[1] && Math.random() < Math.max(0, Math.min(0.3, (2300 - elo) / 3000)) && winOf(lines[0]) - winOf(lines[1]) <= slack) return lines[1].uci;
      return lines[0].uci;
    }
    async function coachReply(id) {
      const { ch } = T, fen = ch.fen(), t0 = Date.now();
      T.state = "wait"; panel();
      let uci = null;
      try { uci = await pickMove(fen); } catch {}
      if (!alive(id) || ch.fen() !== fen) return;
      if (!uci) uci = uciOf(ch.moves({ verbose: true })[0]);
      await sleep(Math.max(150, 450 + Math.random() * 500 - (Date.now() - t0))); if (!alive(id)) return;
      const mv = ch.move(asMove(uci)), last = T.log[T.log.length - 1];
      if (last && !last.reply) last.reply = mv;
      T.lastReply = sayFull(mv); play(mv);
      if (ch.isGameOver()) return coachOver();
      ready();
    }
    const DELTA = { brilliant: 25, great: 25, best: 20, excellent: 12, book: 0, good: 4, tricky: 8, inaccuracy: -15, mistake: -35, blunder: -60 };
    function adapt(d) {
      const C = T.c; if (C.mode !== "adapt" || !d) return 0;
      const was = C.elo; C.elo = clampElo(C.elo + d); P.coach.adapt = C.elo; env.storage.set(P); coachWho();
      return C.elo - was;
    }
    function coachText(e, book) {
      const best = e.before[0], bm = tryMove(e.fen, best.uci), bs = bm && bm.mv ? sayFull(bm.mv) : "";
      const answer = e.after ? replyText(T.ch.fen(), e.after[0]) : "";
      switch (e.cls) {
        case "book": return t("A book move.") + (book ? " " + t("This is the {name}.", { name: book.name }) : "");
        case "best": return t("The best move!") + " " + whyMove(e.fen, e.uci, best);
        case "excellent": return t("Excellent.") + " " + whyMove(e.fen, e.uci);
        case "good": return t("Good move. {m} was a little stronger.", { m: bs });
        case "inaccuracy": return t("Not quite precise. {m} was better.", { m: bs });
        case "mistake": return `${t("A mistake.")} ${answer} ${t("{m} was better.", { m: bs })}`;
        default: return `${t("That is a blunder.")} ${answer} ${t("{m} was better.", { m: bs })}`;
      }
    }
    function coachMove(id, e) {
      const { ch } = T, C = T.c, book = window.KBOpenings && ch.history().length <= 30 ? KBOpenings.at(ch.fen()) : null;
      if (e.uci === e.before[0].uci) e.cls = "best"; else e.cls = clsOf(e.loss);
      if (book && e.loss <= 0.05) e.cls = "book";
      e.text = coachText(e, book); e.ok = true;
      T.log.push(e); C.moves++; C.n[e.cls] = (C.n[e.cls] || 0) + 1;
      e.delta = adapt(DELTA[e.cls]);
      e.say = C.chat.length; sayC(e.text, { cls: e.cls, title: e.title });
      mark(e);
      if (ch.isGameOver()) return coachOver();
      // now and then (at most ASKS times a game), after a real mistake, the coach offers to take it back
      const chance = e.cls === "blunder" ? 0.7 : e.cls === "mistake" ? 0.4 : 0;
      if (chance && C.asks < ASKS && Math.random() < chance) {
        C.asks++; T.offer = e; T.state = "ask"; KBBoard.sound("wrong");
        sayC(t("Do you want to take that back?"));
        return panel();
      }
      coachReply(id);
    }
    async function takeBack() {
      const C = T && T.c; if (!C || !["play", "ask"].includes(T.state) || !T.log.length) return;
      const id = run, e = T.log.pop();
      T.state = "wait"; T.offer = null; T.hintShown = false; board.setHint(null); panel();
      if (e.reply) { T.ch.undo(); await board.undoMove(e.reply); if (!alive(id)) return; }
      T.ch.undo(); await board.undoMove(e.mv); if (!alive(id)) return;
      C.moves--; C.n[e.cls]--;
      if (e.delta) adapt(-e.delta);
      C.chat[e.say].undone = true;
      sayC(t("Taken back."));
      const prev = T.log[T.log.length - 1];
      if (prev && prev.reply) board.setLast(prev.reply.from, prev.reply.to);
      ready();
    }
    function playOn() { if (!T || T.state !== "ask") return; T.offer = null; sayC(t("All right, let's play on.")); coachReply(run); }
    function coachOver(resigned) {
      const { ch, job } = T, C = T.c;
      const res = resigned ? "loss" : ch.isCheckmate() ? (ch.turn() === job.side ? "loss" : "win") : "draw";
      const why = resigned ? t("You resigned.") : ch.isCheckmate() ? t("Checkmate.") : ch.isStalemate() ? t("Stalemate.") : ch.isInsufficientMaterial() ? t("Not enough material to mate.") : ch.isThreefoldRepetition() ? t("The same position came up three times.") : t("Fifty moves without a capture or pawn move.");
      C.over = { res, why };
      if (!resigned && ch.isCheckmate()) board.showMate(ch.fen());
      adapt(res === "win" ? 50 : res === "loss" ? -50 : 0);
      sayC(`${why} ${res === "win" ? (job.foe ? t("Revenge! {name} is beaten.", { name: job.foe }) : t("Well played, you win!")) : res === "loss" ? t("I win this time. Shall we play again?") : t("The game is a draw.")}`);
      // your mistakes and blunders become exercises under "Weaknesses", like those from your analysed games
      const bad = T.log.filter((e) => e.ok && e.before && BAD.includes(e.cls));
      if (bad.length) {
        const gid = "coach-" + Date.now(), ts = Math.round(Date.now() / 1000), cfg = coachCfg();
        cfg.mistakes = [...bad.map((e) => ({ id: gid, p: plyOf(e.fen), cls: e.cls, san: e.mv.san, fen: e.fen, uci: e.uci, best: e.before[0].uci, loss: Math.round(e.loss * 100), color: e.mv.color, opp: coachName(), ts })), ...coachMistakes()].slice(0, 80);
        env.storage.set(P);
        sayC(t(bad.length === 1 ? "Your mistake is now an exercise under Weaknesses." : "Your {n} mistakes are now exercises under Weaknesses.", { n: bad.length }));
      }
      T.state = "over"; KBBoard.sound(res === "win" ? "win" : "done"); if (res === "win") board.confetti();
      if (C.moves >= 5) { record(job, res === "win"); paintStreak(); }
      panel();
    }
    const RES_ORDER = ["book", "best", "excellent", "good", "inaccuracy", "mistake", "blunder"];
    const plyOf = (fen) => { const f = fen.split(" "); return (+f[5] - 1) * 2 + (f[1] === "w" ? 1 : 2); }; // the number of the move played in this position
    // ----- after the game: go through your moves, the weaker ones with the better move -----
    function reviewOpen() {
      const L = T.log.filter((e) => e.ok && e.before);
      if (!L.length) return;
      T.rv = { L, i: Math.max(0, L.findIndex(isWeak)) };
      T.state = "review"; reviewShow();
    }
    function reviewShow() {
      const { L, i } = T.rv, e = L[i], best = e.before[0].uci;
      board.setPosition(e.fen);
      board.setIdeas([{ from: e.mv.from, to: e.mv.to }]); // yellow: what you played
      board.setHint(best !== e.uci ? best : null); // green: the better move
      panel();
    }
    function reviewClose() {
      const { ch } = T; T.rv = null; T.state = "over";
      board.setIdeas([]); board.setHint(null); board.setPosition(ch.fen());
      if (ch.isCheckmate()) board.showMate(ch.fen());
      panel();
    }
    function reviewStep(d) {
      const { L } = T.rv; let i = T.rv.i;
      do { i += d; } while (i >= 0 && i < L.length && !isWeak(L[i]));
      if (i < 0 || i >= L.length) return;
      T.rv.i = i; reviewShow();
    }
    function reviewHtml() {
      const { L, i } = T.rv, e = L[i], bm = tryMove(e.fen, e.before[0].uci), better = e.before[0].uci !== e.uci && bm && bm.mv ? sayFull(bm.mv) : "";
      const no = (x) => `${Math.ceil(plyOf(x.fen) / 2)}${x.mv.color === "w" ? "." : "…"}`;
      return `<div class="trn-rvnow">${badge(e.cls)}<div><b>${no(e)} ${esc(e.mv.san)}</b> · ${esc(CLS[e.cls].name)}${e.text ? `<div class="trn-extra">${esc(e.text)}</div>` : better ? `<div>${t("Better was {m}.", { m: esc(better) })}</div>` : ""}</div></div>
        <p class="trn-extra">${t("Yellow: your move. Green: the better move.")}</p>
        <div class="trn-rvlist">${L.map((x, k) => `<button class="trn-rv${k === i ? " on" : ""}" data-rv="${k}">${badge(x.cls)}<span>${no(x)} ${esc(x.mv.san)}</span></button>`).join("")}</div>`;
    }
    function coachTask() {
      const C = T.c; if (!C) return "";
      const mode = C.mode === "adapt" ? t("Adaptive") : C.mode === "nemesis" ? t("Arch nemesis") : C.mode === "me" ? t("Like your rating") : t("Fixed");
      if (T.state === "review") return `<h2>${t("Review the game")}</h2><p>${t("Your moves against the coach, the weaker ones with the better move.")}</p>`;
      return `<h2>${C.over ? (C.over.res === "win" ? t("You won") : C.over.res === "loss" ? t("You lost") : t("Draw")) : t("Game against the coach")}</h2>
        <p>${esc(T.job.foe || t("Coach"))} ${C.elo} · ${esc(mode)} · ${C.maia ? t("plays like a human (Maia)") : "Stockfish"}</p>
        ${C.over ? `<p class="trn-tally">${RES_ORDER.filter((k) => C.n[k]).map((k) => `<span>${badge(k)} ${C.n[k]}</span>`).join("")}</p>` : ""}`;
    }
    const chatHtml = () => `<div class="trn-chat">${T.c.chat.map((m) => `<div class="trn-msg${m.undone ? " undone" : ""}"><span class="trn-av" aria-hidden="true">♞</span><div>${m.cls ? `<p class="trn-mv">${badge(m.cls)}<b>${esc(m.title)}</b></p>` : ""}<p>${esc(m.text)}</p></div></div>`).join("")}</div>`;
    function resign() {
      if (!T || !T.c || T.c.over) return;
      if (T.state === "resign") return coachOver(true);
      if (T.state === "play") { T.state = "resign"; panel(); }
    }

    // ----- analysis board: both sides are yours, every position is evaluated while you play -----
    // T.a = { fens, moves, pos, cls (per move), i: shown ply, game: a pasted game, saved: that game while you are in your own line }
    const cleanInfo = (o) => (o && typeof o === "object" ? Object.fromEntries(["w", "b", "wr", "br", "r", "d", "tc", "end", "aw", "ab"].filter((k) => typeof o[k] === "string").map((k) => [k, o[k].slice(0, 80)])) : null);
    const SAVED = "kb-board-game"; // the last board, on this device
    const boardJob = (x = {}) => ({ type: "board", key: "board", side: x.flip ? "b" : "w", fen: x.fen || startFen, moves: x.moves || [], i: x.i, game: !!x.game, best: x.best !== false, info: cleanInfo(x.info) });
    function boardSaved() {
      try { const x = JSON.parse(localStorage.getItem(SAVED)); if (!x || !x.moves.length && x.fen === startFen) return null; const g = new Chess(x.fen); x.moves.forEach((u) => g.move(asMove(u))); return { ...x, end: g.fen() }; } catch { return null; }
    }
    function boardSave() {
      const A = T.a, S = A.saved || A; // a pasted game stays whole while you try something else
      try { localStorage.setItem(SAVED, JSON.stringify({ fen: S.fens[0], moves: S.moves.map(uciOf), i: A.saved ? A.saved.i : A.i, game: A.game, flip: board.flipped, best: A.best, info: T.job.info })); } catch { /* storage full or blocked: not kept */ }
    }
    // a FEN, a PGN or just moves ("1. e4 e5"); null if it is none of them
    function boardParse(text) {
      const s = text.trim(); if (!s) return null;
      try {
        if (/^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s/.test(s)) return { fen: new Chess(s).fen(), moves: [] };
        const g = new Chess(); g.loadPgn(s);
        const L = g.history({ verbose: true });
        return L.length ? { fen: L[0].before, moves: L.map(uciOf), i: 0, game: true, info: FGRCore.gameInfo(g.getHeaders()) } : null;
      } catch { return null; }
    }
    function pageBoard() {
      const s = boardSaved();
      return `<div class="trn-hero trn-ab"><div class="trn-mini">${boardSvg(s ? s.end : startFen, !!(s && s.flip))}</div>
        <div><h2>${t("Analysis board")}</h2>
          <p>${t("Play the moves of both sides yourself. The engine evaluates every position while you play and shows the best move.")}</p>
          <div class="trn-btns">${s ? `<button class="trn-btn primary" data-board="go">${t("Continue")}</button>` : ""}<button class="trn-btn${s ? "" : " primary"}" data-board="new">${t("New board")}</button></div>
          <label class="trn-paste"><span>${t("Replay a game or start from a position")}</span><textarea rows="3" spellcheck="false" placeholder="${t("Paste a PGN, moves or a FEN")}"></textarea></label>
          <button class="trn-btn" data-board="paste">${t("Open on the board")}</button></div></div>`;
    }
    // from a review (panel on chess.com, phone app, dashboard): "<ply><w|b>/<moves joined by ->/<who played, FGRCore.packInfo>"; false if it is no legal line
    let after = null; // where closing the board leads, instead of the training page
    function openBoard(spec, then) {
      const [, i, side, list, about] = /^(\d{1,4})([wb])\/([a-h1-8qrbn-]*)(?:\/([\w-]*))?$/.exec(spec) || []; if (!side) return false;
      const moves = list ? list.split("-") : [], g = new Chess();
      try { moves.forEach((u) => g.move(asMove(u))); } catch { return false; }
      let info = null; try { if (about) info = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(about.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0)))); } catch { /* the board works without it */ }
      sub = "board"; after = then || null; start([boardJob({ moves, i: +i, flip: side === "b", game: moves.length > 0, info })], 0, t("Analysis board")); return true;
    }
    function bindBoard(root) {
      root.querySelectorAll("[data-board]").forEach((b) => (b.onclick = () => {
        const k = b.dataset.board, x = k === "go" ? boardSaved() : k === "paste" ? boardParse(root.querySelector(".trn-paste textarea").value) : {};
        if (!x) return env.toast(t("No game or position found in this text."));
        start([boardJob(x)], 0, t("Analysis board"));
      }));
    }
    const ended = (fen) => { const g = new Chess(fen); return g.moves().length ? undefined : { terminal: true, mate: g.isCheckmate(), lines: [], full: true }; };
    function boardAdd(A, mv) { A.moves.push(mv); A.fens.push(mv.after); A.pos.push(ended(mv.after)); }
    function boardStart(id) {
      const { job } = T, g = new Chess(job.fen), A = (T.a = { id, fens: [job.fen], moves: [], pos: [ended(job.fen)], cls: [], i: 0, best: job.best, game: job.game, saved: null, busy: false, ask: null });
      job.moves.forEach((u) => boardAdd(A, g.move(asMove(u))));
      A.i = Math.max(0, Math.min(A.moves.length, job.i ?? A.moves.length));
      T.state = "play"; boardShow(null);
    }
    // from: the ply shown before (one step is animated), null = set up the position
    function boardShow(from, animate = true) {
      const A = T.a, d = from === null ? 0 : A.i - from;
      T.ch = new Chess(A.fens[A.i]); A.ask = null; T.state = "play";
      if (d === 1) play(A.moves[A.i - 1], animate);
      else if (d === -1) { board.undoMove(A.moves[A.i]); KBBoard.sound(KBBoard.sndFor(A.moves[A.i], false)); }
      else board.setPosition(A.fens[A.i]);
      boardDecor(d > 0); boardSave(); panel(); boardLive(A);
    }
    function boardDecor(fx) {
      const A = T.a, mv = A.moves[A.i - 1], c = A.cls[A.i - 1], p = A.pos[A.i];
      if (mv) board.setLast(mv.from, mv.to);
      if (mv && c) mark({ mv, cls: c }, fx); else board.setBadge(null);
      board.showMate(p && p.mate ? A.fens[A.i] : "");
      board.setHint(A.best && p && p.lines.length ? p.lines[0].uci : null);
    }
    const boardGo = (i) => { const A = T && T.a; if (!A) return; const from = A.i; A.i = Math.max(0, Math.min(A.moves.length, i)); if (A.i !== from || A.ask) boardShow(A.ask ? null : from); };
    function boardMove(from, to, dropped, piece) {
      const A = T.a, pc = T.ch.get(from);
      if (!piece && pc && pc.type === "p" && /[18]$/.test(to)) { A.ask = { from, to }; T.state = "ask"; return panel(); } // which piece?
      let mv; try { mv = T.ch.move({ from, to, promotion: piece }); } catch { return; }
      const next = A.moves[A.i];
      if (!next || uciOf(next) !== uciOf(mv)) { // another move than the one that follows here: the line goes on from it
        if (next && A.game && !A.saved) A.saved = { fens: A.fens.slice(), moves: A.moves.slice(), pos: A.pos.slice(), cls: A.cls.slice(), i: A.i };
        A.moves.length = A.i; A.cls.length = Math.min(A.cls.length, A.i); A.fens.length = A.pos.length = A.i + 1;
        boardAdd(A, mv);
      }
      A.i++; boardShow(A.i - 1, !dropped);
    }
    function boardBack() { const A = T.a; Object.assign(A, A.saved, { saved: null }); boardShow(null); } // to the pasted game, where you left it
    // What to look at next: the position on the board at once with a short search, then properly, then the one before it, then the rest
    function boardNext(A) {
      const full = (fen) => FGRCore.needDepth(fen, Math.min(env.engine().depth || 14, 14)), n = A.fens.length;
      const k = [A.i, A.i - 1, ...A.fens.keys()].find((x) => x >= 0 && x < n && !(A.pos[x] && A.pos[x].full));
      if (k === undefined) return null;
      const fen = A.fens[k], d = full(fen), quick = k === A.i && !A.pos[k] && d > 8 && !cache[FGRCore.fenKey(fen) + "@" + d];
      return { k, fen, d: quick ? 8 : d, full: !quick };
    }
    async function boardLive(A) {
      if (A.busy) return; A.busy = true;
      const here = () => alive(A.id) && T.a === A;
      try {
        for (let j; here() && (j = boardNext(A));) {
          const lines = await analyse(j.fen, j.d);
          if (!here()) return;
          if (A.fens[j.k] !== j.fen) continue; // the line was changed meanwhile
          A.pos[j.k] = { terminal: false, mate: false, lines, full: j.full };
          const had = A.cls[A.i - 1];
          [j.k - 1, j.k].forEach((m) => {
            const a = A.pos[m], b = A.pos[m + 1];
            if (A.moves[m] && !A.cls[m] && a && b && a.full && b.full && a.lines.length) A.cls[m] = FGRCore.classifyMove(A.moves[m], a, b);
          });
          if (!A.ask && (j.k === A.i || (!had && A.cls[A.i - 1]))) boardDecor(!had);
          panel();
        }
      } catch { if (here()) env.toast(t("The engine could not check this move.")); }
      finally { A.busy = false; }
    }
    const put = (el, html) => { if (el.dataset.html === html) return false; el.innerHTML = html; el.dataset.html = html; return true; }; // unchanged buttons stay: a click must not lose its target
    // the two sides above and below the board, with what is known about the game
    const PT = { "1-0": ["1", "0"], "0-1": ["0", "1"], "1/2-1/2": ["½", "½"] };
    function boardSides() {
      const I = T.job.info || {}, pts = PT[I.r];
      const row = (s) => `<span class="trn-pc ${s}"></span><b>${esc(I[s] || t(s === "w" ? "White" : "Black"))}</b>${I[s + "r"] ? `<span class="trn-rt">${esc(I[s + "r"])}</span>` : ""}<span class="trn-pend">${I["a" + s] ? `${t("Accuracy")} <b>${esc((+I["a" + s] || 0).toFixed(1))}</b>` : ""}${pts ? `<b class="trn-pt${pts[+(s === "b")] === "1" ? " won" : ""}">${pts[+(s === "b")]}</b>` : ""}</span>`;
      put($("#trTop"), row(board.flipped ? "w" : "b")); put($("#trBot"), row(board.flipped ? "b" : "w"));
    }
    function boardAbout() {
      const I = T.job.info; if (!I) return "";
      const m = /^(\d+)(?:\+(\d+))?$/.exec(I.tc || ""), d = Date.parse((I.d || "").replace(/\./g, "-"));
      const L = [Number.isNaN(d) ? "" : new Date(d).toLocaleDateString(KB_I18N.locale(), { dateStyle: "medium" }), m ? `${+(m[1] / 60).toFixed(1)}+${m[2] || 0}` : /^1\/\d+$/.test(I.tc || "") ? t("Daily") : "", I.end || ""].filter(Boolean);
      return L.length ? `<p class="trn-game">${esc(L.join(" · "))}</p>` : "";
    }
    function boardPanel() {
      const A = T.a; if (!A) return;
      const fen = A.fens[A.i], p = A.pos[A.i], sign = fen.split(" ")[1] === "w" ? 1 : -1, line = p && p.lines[0], mv = A.moves[A.i - 1], c = A.cls[A.i - 1];
      // evaluation, always seen from White; while a new position is being looked at the bar keeps its last value
      if (p) { const w = p.terminal ? (p.mate ? 0 : 0.5) : winOf(line); A.w = sign > 0 ? w : 1 - w; }
      const ev = p && p.terminal ? (p.mate ? t("Checkmate") : t("Stalemate")) : line ? evS(line, sign) : "…";
      $("#trEval i").style.width = ((A.w ?? 0.5) * 100).toFixed(1) + "%"; $("#trEval").classList.toggle("flipped", board.flipped);
      const pw = Math.round((A.w ?? 0.5) * 100), [bw, bb] = document.querySelectorAll("#trEval b"); // each side's chance to win, at its own end of the bar
      bw.textContent = pw + " %"; bb.textContent = 100 - pw + " %"; bw.classList.toggle("out", pw < 14); bb.classList.toggle("out", pw > 86);
      boardSides();
      const name = window.KBOpenings && KBOpenings.find(A.fens.slice(0, A.i + 1));
      let h = `${boardAbout()}<div class="trn-ev"><b>${ev}</b><span>${esc(name ? name.name : sideText(sign > 0 ? "w" : "b"))}</span></div>`;
      if (mv) {
        const b = A.pos[A.i - 1] && A.pos[A.i - 1].lines[0], bm = b && c && !["best", "book", "brilliant", "great"].includes(c) && b.uci !== uciOf(mv) && tryMove(A.fens[A.i - 1], b.uci);
        h += `<p class="trn-played">${c ? badge(c) : ""}<span>${esc(sayFull(mv))}</span></p><p>${c ? esc(CLS[c].name) + (bm && bm.mv ? ". " + t("{m} was better.", { m: esc(sayFull(bm.mv)) }) : "") : t("Checking your move …")}</p>`;
      }
      put($("#trTask"), h);
      h = "";
      if (A.ask) h += `<p class="trn-prompt">${t("Which piece should the pawn become?")}</p>`;
      else if (A.best && p) h += p.lines.slice(0, 2).map((l) => { // the engine's two best moves with how it goes on; a click plays the move
        const g = new Chess(fen), said = []; try { (l.pv && l.pv.length ? l.pv : [l.uci]).slice(0, 6).forEach((u) => said.push(g.move(asMove(u)).san)); } catch { /* shows what is legal */ }
        return said.length ? `<button class="trn-line" data-play="${esc(l.uci)}"><b>${evS(l, sign)}</b><span><strong>${esc(said[0])}</strong> ${esc(said.slice(1).join(" "))}</span></button>` : "";
      }).join("");
      const first = +A.fens[0].split(" ")[5] || 1, off = A.fens[0].split(" ")[1] === "b" ? 1 : 0;
      h += `<div class="trn-moves">${A.moves.map((m, k) => { const n = k + off; return `${n % 2 === 0 || !k ? `<i>${first + (n >> 1)}${n % 2 ? "…" : "."}</i>` : ""}<button data-ply="${k + 1}" class="${k + 1 === A.i ? "on" : ""}"${k + 1 === A.i ? ' aria-current="true"' : ""}>${esc(m.san)}${A.cls[k] && !["best", "excellent", "good", "book"].includes(A.cls[k]) ? badge(A.cls[k]) : ""}</button>`; }).join("")}</div>`;
      if (!A.moves.length) h += `<p class="trn-prompt">${t("Move a piece of either side.")}</p>`;
      const res = $("#trRes");
      if (put(res, h)) {
        res.querySelectorAll("[data-ply]").forEach((b) => (b.onclick = () => boardGo(+b.dataset.ply)));
        res.querySelectorAll("[data-play]").forEach((b) => (b.onclick = () => { const u = asMove(b.dataset.play); boardMove(u.from, u.to, false, u.promotion || undefined); }));
        const cur = res.querySelector(".trn-moves .on"); if (cur && A.shown !== A.i) cur.scrollIntoView({ block: "nearest" });
        A.shown = A.i;
      }
      const btn = (id, label, title, off2) => `<button class="trn-btn" id="${id}"${title ? ` title="${title}" aria-label="${title}"` : ""}${off2 ? " disabled" : ""}>${label}</button>`;
      const B = A.ask ? ["q", "r", "b", "n"].map((x) => `<button class="trn-btn" data-prom="${x}">${t(NAME[x])}</button>`).join("") + btn("trCancel", t("Cancel"))
        : `<div class="trn-nav">${btn("trFirst", KBIcon("first", 22), t("To the start"), !A.i)}${btn("trUndo", KBIcon("prev", 24), t("Back"), !A.i)}${btn("trFwd", KBIcon("next", 24), t("Forward"), A.i >= A.moves.length)}${btn("trLast", KBIcon("skip", 22), t("To the end"), A.i >= A.moves.length)}</div>
          <div class="trn-acts"><button class="trn-btn" id="trBest" aria-pressed="${A.best}">${KBIcon("starOn", 17)}${t("Best move")}</button>${btn("trFlip", `${KBIcon("flip", 20)}<span class="trn-long">${t("Flip")}</span>`, t("Flip board"))}${btn("trNew", `${KBIcon("plus", 18)}<span class="trn-long">${t("New")}</span>`, t("New board"))}${A.saved ? `<button class="trn-btn wide" id="trGame">${KBIcon("back", 18)}${t("Back to the game")}</button>` : ""}</div>`;
      if (!put($("#trBtns"), B)) return;
      const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
      on("#trUndo", () => boardGo(A.i - 1)); on("#trFwd", () => boardGo(A.i + 1)); on("#trFirst", () => boardGo(0)); on("#trLast", () => boardGo(A.moves.length)); on("#trGame", boardBack); on("#trCancel", () => boardShow(null));
      on("#trFlip", () => { board.setFlipped(!board.flipped, true); boardSave(); panel(); });
      on("#trBest", () => { A.best = !A.best; boardDecor(false); boardSave(); panel(); });
      on("#trNew", () => { T.jobs[T.i] = boardJob({ flip: board.flipped, best: A.best }); loadJob(); });
      document.querySelectorAll("#trBtns [data-prom]").forEach((b) => (b.onclick = () => { const q = A.ask; A.ask = null; T.state = "play"; boardMove(q.from, q.to, false, b.dataset.prom); }));
    }

    // ----- buttons -----
    async function hint() {
      if (!T || T.state !== "play") return;
      const id = run, { job } = T;
      let best = job.type === "puzzle" ? job.moves[T.ply] : job.type === "opening" ? uciOf(T.next) : job.type === "mistake" && !T.log.length ? job.m.best : null;
      if (!best) { try { best = (await analyse(T.ch.fen()))[0].uci; } catch { return; } }
      if (!alive(id) || T.state !== "play") return;
      T.hints++;
      if (T.hintShown) board.setHint(best); else board.setHintSquare(best.slice(0, 2)); // first the piece, then the whole move
      T.hintShown = true;
    }
    async function retry() {
      if (!T || T.state !== "fail") return;
      const f = T.fail, id = run;
      if (!f) return loadJob();
      T.state = "wait"; T.fail = null; T.hintShown = false;
      await hideLine(f); if (!alive(id)) return;
      T.ch.undo(); board.setHint(null); await board.undoMove(f.mv);
      if (!alive(id)) return;
      ready();
      if (T.job.type === "opening" && !T.job.recall) board.setHint(uciOf(T.next));
    }
    async function solution() {
      const f = T && T.fail, id = run; if (!f) return;
      const best = f.best || f.before[0].uci, r = tryMove(f.fen, best); if (!r || !r.mv) return;
      T.hints++; T.state = "wait"; panel();
      await hideLine(f); if (!alive(id)) return;
      T.ch.undo(); await board.undoMove(f.mv); if (!alive(id)) return;
      board.applyMove(r.mv, true); KBBoard.sound(KBBoard.sndFor(r.mv, r.g.inCheck())); board.setBadge(r.mv.to, CLS.best.sym, CLS.best.col);
      f.sol = { title: sayFull(r.mv), text: whyMove(f.fen, best, f.before ? f.before[0] : null), mv: r.mv };
      T.state = "shown"; panel();
    }
    async function afterSolution() {
      const f = T.fail, id = run; if (!f) return;
      T.state = "wait"; T.fail = null;
      await board.undoMove(f.sol.mv); if (alive(id)) ready();
    }
    function replay() { const id = ++run; T.ch = new Chess(T.job.fen); T.log = []; board.setPosition(T.job.fen); showOwnMove(id); }
    const next = () => { T.i++; loadJob(); };

    // ----- side panel -----
    function coachPanel() {
      const { state } = T, C = T.c, B = [], btn = (id, label, primary, off) => B.push(`<button class="trn-btn${primary ? " primary" : ""}" id="${id}"${off ? " disabled" : ""}>${label}</button>`);
      let h = C ? chatHtml() : "";
      if (state === "check") h += `<p class="trn-prompt">${t("Checking your move …")}</p>`;
      else if (state === "wait" && C && !C.over) h += `<p class="trn-prompt trn-think">${t("The coach is thinking …")}</p>`;
      if (state === "play") {
        btn("trTakeBack", t("Take back"), false, !T.log.length); btn("trHint", t("Hint")); btn("trResign", t("Resign"));
      } else if (state === "ask") { btn("trTakeBack", t("Take back"), true); btn("trPlayOn", t("Play on")); }
      else if (state === "resign") { h += `<p class="trn-prompt">${t("Really resign this game?")}</p>`; btn("trResign", t("Resign"), true); btn("trCancel", t("Cancel")); }
      else if (state === "over") { btn("trNewGame", t("New game"), true); if (T.log.some((e) => e.ok && e.before)) btn("trReview", t("Review the game")); btn("trDone", t("Back to training")); }
      else if (state === "review") {
        h = reviewHtml();
        const L = T.rv.L;
        btn("trRvPrev", t("Previous mistake"), false, !L.some((x, k) => k < T.rv.i && isWeak(x))); btn("trRvNext", t("Next mistake"), true, !L.some((x, k) => k > T.rv.i && isWeak(x))); btn("trRvBack", t("Back to the result"));
      }
      $("#trRes").innerHTML = h; $("#trBtns").innerHTML = B.join("");
      document.querySelectorAll("#trRes [data-rv]").forEach((b) => (b.onclick = () => { T.rv.i = +b.dataset.rv; reviewShow(); }));
      const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
      on("#trTakeBack", takeBack); on("#trHint", hint); on("#trResign", resign); on("#trPlayOn", playOn); on("#trCancel", ready); on("#trDone", close);
      on("#trNewGame", () => { T.jobs[T.i] = coachJob(); loadJob(); });
      on("#trReview", reviewOpen); on("#trRvPrev", () => reviewStep(-1)); on("#trRvNext", () => reviewStep(1)); on("#trRvBack", reviewClose);
      if (state === "review") { const on2 = $("#trRes .trn-rv.on"); if (on2) on2.scrollIntoView({ block: "nearest" }); } else $("#trRes").scrollTop = $("#trRes").scrollHeight;
    }
    const row = (cls, title, text, kind) => `<div class="trn-verdict ${kind}">${badge(cls)}<div><b>${esc(title)}</b><div>${esc(text)}</div></div></div>`;
    function task() {
      const { job, state } = T;
      if (job.type === "coach") return coachTask();
      if (job.type === "mistake") {
        const r = tryMove(job.fen, job.m.uci), mv = r && r.mv;
        const when = `${t("vs {opp}", { opp: job.m.opp || "?" })} · ${new Date(job.m.ts * 1000).toLocaleDateString(KB_I18N.locale())} · ${t("Move {n}", { n: Math.ceil(job.m.p / 2) })}`;
        // after the first good move the game's mistake is history: the task is now the next move
        if (T.log.length && T.lastReply) return `<h2>${t("Find the next move")}</h2><p class="trn-played">${t("Your opponent played {m}.", { m: esc(T.lastReply) })}</p><p class="trn-extra">${esc(when)}</p>`;
        return `<h2>${state === "intro" ? t("This is what you played") : t("Find a better move")}</h2><p class="trn-played">${badge(job.m.cls)} ${mv ? esc(sayFull(mv)) : esc(job.m.san)}</p><p class="trn-extra">${esc(when)}</p>`;
      }
      if (job.type === "puzzle") return `<h2>${sideText(job.side)}</h2><p>${job.day ? new Date(job.day + "T12:00:00").toLocaleDateString(KB_I18N.locale(), { day: "numeric", month: "long" }) + " · " : ""}${level(job.rating)} (${job.rating})</p>`;
      if (job.type === "opening") return `<h2>${esc(t(job.o.name))}</h2><p>${job.recall ? t("Now from memory, without arrows.") : `<span class="trn-tip">${esc(t(job.o.about))}</span>`}</p>`;
      return `<h2>${esc(t(job.e.name))}</h2><p><b>${goalText(job.e)}${job.e.moves ? " · " + t("{a} of {b} moves", { a: T.own, b: job.e.moves }) : ""}</b></p><p class="trn-tip">${esc(t(job.e.tip))}</p>`;
    }
    function panel() {
      const { job, state } = T, more = T.i + 1 < T.jobs.length, B = [];
      Object.assign($("#trfull").dataset, { state, moves: T.log.length ? "some" : "none" }); // phones show less in some states, see training.css
      if (job.type === "board") return boardPanel();
      $("#trTask").innerHTML = task();
      $("#trSteps").innerHTML = T.max > 1 ? Array.from({ length: T.max }, (_, i) => `<i class="${i < T.log.length ? "done" : i === T.log.length && !["solved", "learned"].includes(state) ? "cur" : ""}"></i>`).join("") : "";
      if (job.type === "coach") return coachPanel();
      const L = job.type === "opening" || job.type === "endgame" ? T.log.slice(-1) : T.log;
      let h = state === "play" && job.type === "opening" ? "" : L.map((e) => row(e.cls, e.title, e.text, "ok")).join("");
      const say1 = (x) => (h += `<p class="trn-prompt">${esc(x)}</p>`), btn = (id, label, primary) => B.push(`<button class="trn-btn${primary ? " primary" : ""}" id="${id}">${label}</button>`);
      if (state === "play") {
        if (job.type === "opening") {
          if (!job.recall) h += `<div class="trn-note"><b>${esc(sayFull(T.next))}</b><p>${esc(T.note)}</p></div>`; else say1(t("What do you play here?"));
        } else say1(T.log.length ? t("Good. Now find the next move.") : t("Move a piece to answer."));
        if (job.type !== "opening" || job.recall) btn("trHint", t("Hint"));
        if (canBack()) btn("trUndo", KBIcon("back", 18) + t("Back"));
        if (job.type === "mistake" && !T.log.length) btn("trReplay", `<span class="trn-long">${t("Show my move again")}</span><span class="trn-short">${t("My move")}</span>`);
        if (more) btn("trNext", t("Skip"));
      } else if (state === "better") {
        const e = T.offer, n = Math.round(e.loss * 100);
        const more1 = n >= 1 ? t("It would bring {n}% more win chance.", { n }) : e.before[0].mate > 0 ? t("There is a forced checkmate.") : t("It is only a little stronger.");
        h += row(e.cls, e.title, `${t("A good move. But there is an even better one here.")} ${more1}`, "ok");
        btn("trLook", t("Look for it"), true); btn("trTake", t("Keep my move"));
      } else if (state === "check") say1(t("Checking your move …"));
      else if (state === "fail") {
        if (T.fail) h += row(T.fail.cls, T.fail.title, T.fail.text, T.fail.ok ? "ok" : "no"); else say1(t("The game is drawn, so the win is gone."));
        btn("trRetry", t("Retry"), true); if (T.fail && job.type !== "opening") btn("trSol", t("Show solution"));
        if (T.fail && T.fail.line && T.fail.line.length && !T.fail.playing) btn("trLine", t("Show the answer again")); if (more) btn("trNext", t("Skip"));
      } else if (state === "shown") {
        h += row("best", T.fail.sol.title, T.fail.sol.text, "ok"); btn("trAgain", t("Play it yourself"), true); if (more) btn("trNext", t("Skip"));
      } else if (state === "learned") { say1(t("That is the whole line. Now try it without help.")); btn("trRecall", t("Play from memory"), true); btn("trOver", t("Once more with arrows")); }
      else if (state === "solved") {
        h += `<p class="trn-done">${T.fails || T.hints ? t("Solved.") : t("Solved without help!")}</p>`;
        if (more) btn("trNext", t("Next"), true); btn("trDone", t("Back to training"), !more); if (canBack()) btn("trUndo", KBIcon("back", 18) + t("Back")); if (job.type === "opening" || job.type === "endgame") btn("trOver", t("Play again"));
      }
      $("#trRes").innerHTML = h; $("#trBtns").innerHTML = B.join("");
      const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
      on("#trHint", hint); on("#trReplay", replay); on("#trNext", next); on("#trRetry", retry); on("#trSol", solution); on("#trAgain", afterSolution); on("#trDone", close); on("#trOver", loadJob); on("#trLook", lookAgain); on("#trTake", takeIt); on("#trUndo", back); on("#trLine", lineAgain);
      on("#trRecall", () => { T.jobs[T.i] = openingJob(job.o, true); loadJob(); });
      const last = [...$("#trRes").querySelectorAll(".trn-verdict")].pop(); // start of the newest card, not its end
      $("#trRes").scrollTop = last ? last.offsetTop - $("#trRes").offsetTop : 0;
    }

    return { load, view, bind, dailyTile, dailyDone, openDaily, openMistake, openMistakes, openBoard, solved: (key) => !!P.solved[key], close, isOpen: () => !!T, mistakes, keyOf, stopBackground };
  }
  return { create, SUBS };
})();
