// KBBoard: interactive chess board for the Training view.
// DOM based: piece animation, drag and drop, click-to-move, right-click arrows and square marks, small synthesized sounds.
(() => {
  const FILES = "abcdefgh";

  // ---------- Look and sound (chosen in the settings, kept in localStorage) ----------
  const PIECES = { modern: "Modern", classic: "Classic", merida: "Merida", papercut: "Papercut", warm: "Warm", fantasy: "Fantasy" };
  const COLORS = {
    blue: ["Rechess blue", "#e6e9fa", "#6f7cc6"], green: ["Green", "#eeeed2", "#769656"], brown: ["Brown", "#f0d9b5", "#b58863"], sea: ["Sea", "#dee6ea", "#7c9fb0"],
    purple: ["Purple", "#e9e2f2", "#8d78b0"], rose: ["Rose", "#f5e3e0", "#b9797a"], grey: ["Grey", "#e2e2e0", "#8b8d90"], night: ["Night", "#9aa1b8", "#4a5170"],
  };
  const SOUNDS = { wood: "Wood", table: "Table" };
  const DEF = { pieces: "modern", colors: "blue", sounds: "wood", volume: 60, sound: true, fx: true, calm: false }; // calm: no animations; fx: effects and tones on special moves
  let PREF = { ...DEF };
  try {
    const saved = JSON.parse(localStorage.getItem("kb-board") || "{}");
    // up to 0.7.1 every change also stored the old default colour, so green from then was not necessarily a choice
    if (!saved.v && saved.colors === "green") delete saved.colors;
    PREF = { ...DEF, sound: localStorage.getItem("kb-sound") !== "0", ...Object.fromEntries(Object.entries(saved).filter(([k]) => k in DEF)) };
  } catch {}
  // a stored value or one from an imported settings file may be unknown here
  function fixPrefs() {
    if (!PIECES[PREF.pieces]) PREF.pieces = DEF.pieces;
    if (!COLORS[PREF.colors]) PREF.colors = DEF.colors;
    if (!SOUNDS[PREF.sounds]) PREF.sounds = DEF.sounds;
  }
  fixPrefs();
  const boards = new Set();
  const PIECE = (c, t, set = PREF.pieces) => `pieces/${set}/${c}${t.toUpperCase()}.svg`;
  function paint() { const [, l, d] = COLORS[PREF.colors], s = document.documentElement.style; s.setProperty("--kb-l", l); s.setProperty("--kb-d", d); document.documentElement.classList.toggle("kb-calm", !!PREF.calm); }
  paint();
  function setPrefs(p) {
    PREF = { ...PREF, ...p }; fixPrefs();
    try { localStorage.setItem("kb-board", JSON.stringify({ ...PREF, v: 2 })); } catch {}
    paint(); boards.forEach((b) => b.restyle());
    window.dispatchEvent(new Event("kb-prefs"));
  }

  // ---------- Sounds: short recordings, plus gentle tones for right / wrong / solved ----------
  const HAVE = ["move", "capture", "check"];
  let AC = null, OUT = null;
  const BUF = {};
  function audio() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.connect(AC.destination); } catch { return null; } }
    if (AC.state !== "running") AC.resume().catch(() => {}); // "interrupted" on iOS after a call or the lock screen
    OUT.gain.value = Math.pow(PREF.volume / 100, 1.5) * 1.6;
    return AC;
  }
  // iOS only lets a page start its audio inside a tap. The first sound often comes from the opponent's move (a timer),
  // so the audio is unlocked by the user's first tap or key, with a silent sound, and again after the page was in the background.
  function unlock() {
    const a = audio(); if (!a) return;
    try { const s = a.createBufferSource(); s.buffer = a.createBuffer(1, 1, 22050); s.connect(a.destination); s.start(0); } catch {}
    if (a.state === "running") ["touchend", "click", "keydown"].forEach((ev) => document.removeEventListener(ev, unlock, true));
  }
  ["touchend", "click", "keydown"].forEach((ev) => document.addEventListener(ev, unlock, true));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && AC && AC.state !== "running") ["touchend", "click", "keydown"].forEach((ev) => document.addEventListener(ev, unlock, true)); });
  const sample = (pack, name) => (BUF[pack + name] = BUF[pack + name] || fetch(`sounds/${pack}/${name}.wav`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no))).catch(() => { delete BUF[pack + name]; return null; }));
  async function hit(name, delay = 0) {
    const a = audio(); if (!a) return;
    const pack = PREF.sounds, asked = a.currentTime, b = await sample(pack, name);
    if (!b) return;
    const s = a.createBufferSource(); s.buffer = b; s.connect(OUT); s.start(Math.max(a.currentTime, asked + delay));
  }
  function tone(freq, delay, dur, gain) { // soft mallet: slow attack, only a hint of the octave
    const a = audio(); if (!a) return;
    const at = a.currentTime + 0.01 + delay;
    [[1, gain], [2, gain * 0.12]].forEach(([m, g0]) => {
      const o = a.createOscillator(), g = a.createGain(); o.type = "sine"; o.frequency.value = freq * m;
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(g0, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(OUT); o.start(at); o.stop(at + dur + 0.02);
    });
  }
  // When the piece that is moving right now arrives on its square: sounds, symbols and effects wait for it
  let landAt = 0;
  const untilLanding = () => Math.max(0, landAt - performance.now());
  const still = () => PREF.calm || matchMedia("(prefers-reduced-motion: reduce)").matches;
  // run: how many good moves in a row, "correct" sounds a little higher with every one
  function sound(kind, run = 0) {
    if (!PREF.sound || !PREF.volume) return;
    const d = Math.max(0, untilLanding() - 25) / 1000, up = PREF.fx ? Math.pow(2, (Math.min(run, 8) * 1.5) / 12) : 1;
    if (HAVE.includes(kind)) return void hit(kind, d);
    if (kind === "castle") { hit("move", d); hit("move", d + 0.1); }
    else if (kind === "promote") { hit("move", d); [659, 831, 988].forEach((f, i) => tone(f, d + 0.04 + i * 0.07, 0.4, 0.08)); }
    else if (kind === "correct") { tone(440 * up, d, 0.3, 0.12); tone(587 * up, d + 0.11, 0.42, 0.12); }
    else if (kind === "wrong") { tone(262, d, 0.3, 0.13); tone(220, d + 0.14, 0.42, 0.13); }
    else if (kind === "done") { tone(392, d, 0.35, 0.11); tone(494, d + 0.12, 0.35, 0.11); tone(587, d + 0.24, 0.6, 0.12); }
    else if (kind === "win") [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, d + i * 0.1, i === 4 ? 1.1 : 0.4, 0.1));
  }
  // tones that reward good play: they start when the effect of the move does (delay in seconds)
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319]; // a run of good moves climbs this scale
  function chime(cls, run, delay) {
    if (!PREF.sound || !PREF.volume || !PREF.fx) return;
    if (cls === "brilliant") { tone(98, delay, 0.5, 0.26); [784, 988, 1175, 1568].forEach((f, i) => tone(f, delay + 0.05 + i * 0.07, 0.7, 0.075)); }
    else if (cls === "great") { tone(131, delay, 0.3, 0.14); tone(659, delay + 0.03, 0.4, 0.07); tone(988, delay + 0.12, 0.6, 0.07); }
    else if (cls === "blunder") { tone(156, delay, 0.3, 0.15); tone(117, delay + 0.13, 0.55, 0.17); }
    else if (run >= 3) tone(SCALE[Math.min(run - 3, SCALE.length - 1)], delay + 0.03, 0.55, 0.06);
  }
  const setSound = (on) => setPrefs({ sound: !!on });
  const sndFor = (mv, inCheck) => (inCheck ? "check" : mv.promotion ? "promote" : /[kq]/.test(mv.flags || "") || /^O-O/.test(mv.san || "") ? "castle" : mv.captured || /x/.test(mv.san || "") ? "capture" : "move");

  // ---------- Static picture of a position ----------
  function svg(fen, flipped, hl = [], arrow = null) {
    const S = 40, rows = fen.split(" ")[0].split("/");
    const sq = (f, r) => [(flipped ? 7 - f : f) * S, (flipped ? r : 7 - r) * S];
    let s = "";
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const [x, y] = sq(f, r), dark = (f + r) % 2 === 0, on = hl.includes(FILES[f] + (r + 1));
      s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" style="fill:var(--kb-${dark ? "d" : "l"})"/>${on ? `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="rgba(255,235,59,.5)"/>` : ""}`;
    }
    rows.forEach((row, i) => { let f = 0; for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      const [x, y] = sq(f, 7 - i), c = ch === ch.toUpperCase() ? "w" : "b";
      s += `<image href="${PIECE(c, ch.toLowerCase())}" x="${x}" y="${y}" width="${S}" height="${S}"/>`; f++;
    } });
    if (arrow) {
      const c = (q) => { const [x, y] = sq(FILES.indexOf(q[0]), +q[1] - 1); return [x + S / 2, y + S / 2]; };
      const [x1, y1] = c(arrow.slice(0, 2)), [x2, y2] = c(arrow.slice(2, 4)), a = Math.atan2(y2 - y1, x2 - x1), h = 14;
      s += `<g opacity=".85" fill="#81b64c" stroke="#81b64c"><line x1="${x1}" y1="${y1}" x2="${x2 - Math.cos(a) * h * 0.8}" y2="${y2 - Math.sin(a) * h * 0.8}" stroke-width="6" stroke-linecap="round"/><polygon stroke="none" points="${x2},${y2} ${x2 - Math.cos(a - 0.45) * h},${y2 - Math.sin(a - 0.45) * h} ${x2 - Math.cos(a + 0.45) * h},${y2 - Math.sin(a + 0.45) * h}"/></g>`;
    }
    return `<svg viewBox="0 0 320 320" width="100%" aria-hidden="true">${s}</svg>`;
  }

  // ---------- Board ----------
  function create(host, o = {}) {
    const off = new AbortController(), sig = { signal: off.signal }; // destroy() removes every listener, the host element is reused
    const B = {
      flipped: false, pieces: new Map(), sel: null, targets: [], last: [], badge: null, hint: null, arrows: [], marks: {}, drag: null, ar: null, hintSq: null, mate: null,
    };
    host.classList.add("kbb");
    host.innerHTML = '<div class="kbb-sq"></div><div class="kbb-hl"></div><div class="kbb-fx"></div><div class="kbb-pc"></div><div class="kbb-fx"></div><svg class="kbb-ov" viewBox="0 0 80 80" aria-hidden="true"></svg>';
    const L = { sq: host.querySelector(".kbb-sq"), hl: host.querySelector(".kbb-hl"), pc: host.querySelector(".kbb-pc"), ov: host.querySelector(".kbb-ov"), fx: host.querySelectorAll(".kbb-fx") }; // fx: effects under and over the pieces

    const rc = (sq) => { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return [B.flipped ? 7 - f : f, B.flipped ? r : 7 - r]; };
    const pos = (sq) => { const [c, r] = rc(sq); return [c * 12.5, r * 12.5]; };
    function at(e) {
      const R = host.getBoundingClientRect();
      const x = (e.clientX - R.left) / R.width, y = (e.clientY - R.top) / R.height;
      if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
      const c = Math.floor(x * 8), r = Math.floor(y * 8);
      return FILES[B.flipped ? 7 - c : c] + (B.flipped ? r + 1 : 8 - r);
    }

    function drawSquares() {
      let h = "";
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const f = B.flipped ? 7 - c : c, rk = B.flipped ? r : 7 - r, dark = (f + rk) % 2 === 0;
        const lab = (c === 0 ? `<i class="rk">${rk + 1}</i>` : "") + (r === 7 ? `<i class="fl">${FILES[f]}</i>` : "");
        h += `<div class="${dark ? "d" : "l"}" style="left:${c * 12.5}%;top:${r * 12.5}%">${lab}</div>`;
      }
      L.sq.innerHTML = h;
    }
    // Animations that started (or will start) at the time "at" go on where they were when their part of the board is drawn again
    const late = (at) => !!at && performance.now() < at + 600, left = (at) => Math.round(at - performance.now());
    function drawHl() {
      let h = "";
      const box = (sq, cls) => { const [x, y] = pos(sq); return `<div class="${cls}" style="left:${x}%;top:${y}%"></div>`; };
      B.last.forEach((q) => (h += box(q, "last")));
      Object.entries(B.marks).forEach(([q, c]) => { const [x, y] = pos(q); h += `<div class="mark" style="left:${x}%;top:${y}%;background:${c}"></div>`; });
      if (B.hintSq) h += box(B.hintSq, "hintsq");
      if (B.sel) h += box(B.sel, "sel");
      B.targets.forEach((q) => (h += box(q, B.pieces.has(q) ? "cap" : "dot")));
      if (B.badge) { const [x, y] = pos(B.badge.sq); h += `<div class="kbb-badge${late(B.pop) ? " pop" : ""}" style="left:${x + 8}%;top:${y - 2}%;background:${B.badge.col}${late(B.pop) ? `;animation-delay:${left(B.pop)}ms` : ""}">${B.badge.sym}</div>`; }
      if (B.mate) { // checkmate: a red glow and "#" on the mated king, a crown on the winner
        const [lx, ly] = pos(B.mate.loser), [wx, wy] = pos(B.mate.winner);
        h += `<div class="kbb-matesq" style="left:${lx}%;top:${ly}%;animation-delay:${left(B.mate.at)}ms"></div><div class="kbb-mate" style="left:${lx + 8}%;top:${ly - 2}%;animation-delay:${left(B.mate.at) + 250}ms">#</div>`;
        h += `<div class="kbb-win" style="left:${wx + 8}%;top:${wy - 2}%;animation-delay:${left(B.mate.at) + 400}ms"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg></div>`;
      }
      L.hl.innerHTML = h;
    }
    // Arrows like on a real board: knight jumps are drawn as an "L" (first the long leg, then the short one)
    function arrowSvg(a, preview) {
      const c = (q) => { const [x, y] = pos(q); return [x * 0.8 + 5, y * 0.8 + 5]; };
      const [x1, y1] = c(a.from), [x2, y2] = c(a.to), hl = 3.2, w = a.w || 1.6, op = a.op || (preview ? 0.5 : 0.85);
      const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1), knight = Math.round(Math.min(dx, dy)) === 10 && Math.round(Math.max(dx, dy)) === 20; // one square = 10 units
      const [mx, my] = knight ? (dx > dy ? [x2, y1] : [x1, y2]) : [x1, y1]; // corner of the "L"
      const ang = Math.atan2(y2 - my, x2 - mx), ex = x2 - Math.cos(ang) * hl * 0.8, ey = y2 - Math.sin(ang) * hl * 0.8;
      const line = `${x1},${y1} ${knight ? `${mx},${my} ` : ""}${ex},${ey}`;
      return `<g opacity="${op}"${late(a.at) ? ` class="draw" style="--d:${left(a.at)}ms"` : ""} fill="${a.color}" stroke="${a.color}"><polyline pathLength="1" points="${line}" fill="none" stroke-width="${w}" stroke-linecap="${knight ? "butt" : "round"}" stroke-linejoin="miter"/><polygon stroke="none" points="${x2},${y2} ${x2 - Math.cos(ang - 0.5) * hl},${y2 - Math.sin(ang - 0.5) * hl} ${x2 - Math.cos(ang + 0.5) * hl},${y2 - Math.sin(ang + 0.5) * hl}"/></g>`;
    }
    function drawOv() {
      let h = (B.ideas || []).map((a) => arrowSvg({ ...a, color: "#f6c043", w: 1.8, op: 0.78, at: B.ideasAt })).join("") + B.arrows.map((a) => arrowSvg(a)).join("");
      if (B.hint) h += arrowSvg({ ...B.hint, w: 2 });
      if (B.ar && B.ar.to && B.ar.to !== B.ar.from) h += arrowSvg(B.ar, true);
      L.ov.innerHTML = h;
    }
    function place(el, sq, anim) {
      const [x, y] = pos(sq);
      el.classList.toggle("anim", !!anim);
      // moved with transform, not left/top: iOS Safari left streaks of the piece behind when left/top were animated
      el.style.transform = `translate(${x * 8}%, ${y * 8}%) rotate(var(--kbb-rot, 0deg))`; // --kbb-rot: the mated king tips over
      el.dataset.sq = sq;
    }
    const T = (x, y, s = 1, r = 0) => `translate(${(x * 8).toFixed(2)}%, ${(y * 8).toFixed(2)}%) rotate(${r}deg) scale(${s.toFixed(3)})`;
    // where a piece is on the screen right now, in % of the board (it may still be on its way)
    function here(el, sq) {
      if (el._go && el._go.playState === "running" && el.offsetWidth) { const m = new DOMMatrix(getComputedStyle(el).transform); return [(m.m41 / el.offsetWidth) * 12.5, (m.m42 / el.offsetWidth) * 12.5]; }
      return pos(sq);
    }
    // Moves a piece like a hand does: it is lifted, carried over and set down. Knights jump, captures strike.
    // Returns the time until it lands (ms).
    function glide(el, from, to, how = {}) {
      const [x1, y1] = here(el, from), [x2, y2] = pos(to), dist = Math.hypot(x2 - x1, y2 - y1) / 12.5;
      place(el, to, false);
      if (el._go) el._go.cancel();
      if (still() || !el.animate || !dist) return 0;
      const dur = Math.min(340, (how.back ? 130 : how.strike ? 165 : 160) + 20 * dist + (how.hop ? 40 : 0)), up = (how.hop ? 0.24 : 0.06 + 0.012 * dist) + (how.strike ? 0.07 : 0), N = 14, frames = [];
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        let p; // the way: a capture draws back a little first and gets faster until it hits
        if (how.strike) p = k < 0.2 ? -0.05 * Math.sin((Math.PI * k) / 0.2) : Math.pow((k - 0.2) / 0.8, 1.7);
        else p = 0.5 * k * k * (3 - 2 * k) + 0.5 * (1 - Math.pow(1 - k, 3));
        frames.push({ transform: T(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, 1 + up * Math.pow(Math.sin(Math.PI * k), 0.8)) });
      }
      el.classList.add("fly");
      const a = (el._go = el.animate(frames, { duration: dur, delay: how.delay || 0, fill: "backwards" }));
      a.onfinish = a.oncancel = () => { if (el._go === a) el.classList.remove("fly"); };
      settle(el, to, dur + (how.delay || 0), how.strike ? 0.12 : 0.05 + (how.hop ? 0.05 : 0));
      return dur + (how.delay || 0);
    }
    // the piece gives way a little as it touches the board
    function settle(el, sq, delay, by) {
      if (still() || !el.animate) return;
      const [x, y] = pos(sq);
      el.animate([{ transform: T(x, y, 1) }, { transform: T(x, y, 1 - by), offset: 0.35 }, { transform: T(x, y, 1 + by * 0.35), offset: 0.7 }, { transform: T(x, y, 1) }], { delay, duration: 190, easing: "ease-out" });
    }
    // an effect that goes on by itself and is removed when it is over (life in ms)
    function fxNode(layer, sq, inner, css, life) {
      const [x, y] = pos(sq), d = document.createElement("div");
      d.className = "fx"; d.style.cssText = `left:${x}%;top:${y}%;${css}`; d.innerHTML = inner;
      L.fx[layer].appendChild(d); setTimeout(() => d.remove(), life);
    }
    // A captured piece is knocked off its square in the direction of the blow; the bigger the piece, the bigger the impact
    const WORTH = { p: 1, n: 2, b: 2, r: 3, q: 4, k: 4 };
    function knock(el, sq, from, hit) {
      if (still() || !el.animate) { el.classList.add("gone"); setTimeout(() => el.remove(), 220); return; }
      const [x, y] = pos(sq), [x0, y0] = pos(from), len = Math.hypot(x - x0, y - y0) || 1, dx = (x - x0) / len, dy = (y - y0) / len;
      const [c, kind] = el.dataset.p, w = WORTH[kind] || 1, side = dx < -0.01 || (Math.abs(dx) < 0.01 && Math.random() < 0.5) ? -1 : 1;
      if (el._go) el._go.cancel();
      el.classList.add("hit");
      el.animate([{ transform: T(x, y), opacity: 1 }, { transform: T(x + dx * 6, y + dy * 6, 0.96, side * 22), opacity: 1, offset: 0.25 }, { transform: T(x + dx * 14, y + dy * 14 + 2, 0.55, side * 75), opacity: 0 }], { delay: Math.max(0, hit - 30), duration: 340, easing: "cubic-bezier(.2,.7,.4,1)", fill: "both" });
      setTimeout(() => el.remove(), hit + 340);
      const n = 4 + w * 3, a0 = (Math.atan2(dy, dx) * 180) / Math.PI;
      let h = `<i class="fx-hit" style="--big:${1.3 + w * 0.22}"></i>`;
      for (let i = 0; i < n; i++) h += `<i class="fx-spark" style="--a:${Math.round(a0 - 75 + (150 / (n - 1)) * i)}deg;--d:${70 + w * 12 + ((i * 37) % 5) * 12}%"><em></em></i>`;
      fxNode(1, sq, h, `--c:${c === "w" ? "#f6f1e4" : "#2c3150"};--e:${c === "w" ? "#a9a290" : "#8b93c4"};--hit:${Math.round(hit)}ms`, hit + 700);
      if (w >= 3) host.animate(["0 0", `${dx * 0.7}% ${dy * 0.7}%`, `${-dx * 0.3}% ${-dy * 0.3}%`, "0 0"].map((v) => ({ translate: v })), { delay: hit, duration: 200, easing: "ease-out" });
    }
    // a streak of light behind a piece that crosses the board
    function trail(from, to, dur) {
      const [x1, y1] = pos(from), [x2, y2] = pos(to), d = document.createElement("div"), len = Math.hypot(x2 - x1, y2 - y1);
      d.className = "fx-trail"; d.style.cssText = `left:${x1 + 6.25}%;top:${y1 + 6.25}%;width:${len}%;transform:translateY(-50%) rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)`;
      L.fx[0].appendChild(d);
      d.animate([{ opacity: 0, clipPath: "inset(0 100% 0 0)" }, { opacity: 0.75, clipPath: "inset(0 0 0 0)", offset: 0.5 }, { opacity: 0, clipPath: "inset(0 0 0 60%)" }], { duration: dur * 1.9, easing: "ease-out", fill: "both" });
      setTimeout(() => d.remove(), dur * 1.9);
    }
    const kingOf = (c) => { for (const [sq, el] of B.pieces) if (el.dataset.p === c + "k") return sq; return null; };
    function checkFx(c, hit) { // the king in check flinches on a red square
      const sq = kingOf(c), el = sq && B.pieces.get(sq); if (!el || still() || !el.animate) return;
      fxNode(0, sq, '<i class="fx-check"></i>', `--hit:${Math.round(hit)}ms`, hit + 1100);
      el.animate([0, -7, 6, -4, 3, 0].map((v) => ({ translate: `${v}% 0` })), { delay: hit, duration: 360 });
    }
    const face = (el, p) => { el.dataset.p = p; el.style.backgroundImage = `url(${PIECE(p[0], p[1])})`; };
    function makePiece(sq, c, t) {
      const el = document.createElement("div");
      el.className = "kbb-p"; face(el, c + t);
      place(el, sq, false); L.pc.appendChild(el); B.pieces.set(sq, el);
    }

    // ----- effects for special moves -----
    // up: how far the piece is lifted before it lands, rings: shock waves, sparks, push: the neighbours are knocked aside, shake: the whole board
    // dim: the rest of the board steps back for a moment, crack: the square breaks, glow: only a soft light on the square
    const FX = {
      brilliant: { up: 1.6, land: 320, rings: 3, sparks: 18, push: 10, shake: 1, dim: 0.62 },
      great: { up: 1.34, land: 230, rings: 2, sparks: 10, push: 4, dim: 0.34 },
      tricky: { up: 1.28, land: 210, rings: 1, sparks: 5 },
      best: { up: 1.13, land: 130, rings: 1, small: 1 },
      excellent: { land: 0, glow: 1 }, good: { land: 0, glow: 1 }, book: { land: 0, glow: 1 },
      blunder: { land: 0, wobble: 9, crack: 1, dim: 0.4, sink: 1 }, miss: { land: 0, wobble: 5 }, mistake: { land: 0, wobble: 6, sink: 1 }, inaccuracy: { land: 0, wobble: 3 },
    };
    const CRACK = "M50 50 38 38 41 27 26 14 22 0M50 50 63 40 70 24 84 17 100 10M50 50 66 58 78 55 100 68M50 50 56 66 50 80 60 100M50 50 36 60 20 58 0 72M63 40 78 41M41 27 52 16M56 66 70 78";
        let fxRun = [], fxEnd = 0;
    function stopFx() { // the next move must not wait for an effect
      if (!fxRun.length) return;
      clearTimeout(fxEnd); fxRun.forEach((a) => a.cancel()); fxRun = [];
      L.fx.forEach((l) => l.querySelectorAll(".cel").forEach((n) => n.remove()));
      B.pieces.forEach((el) => el.classList.remove("fxup"));
    }
    // plays the effect of the class "cls" on the move that has just arrived on "sq" (call it after setBadge)
    // o2.run: good moves in a row up to this one, o2.quiet: no tone (the caller plays its own)
    B.celebrate = (sq, cls, col, { run: row = 0, quiet = false } = {}) => {
      stopFx();
      const f = FX[cls], el = B.pieces.get(sq);
      if (!f || !el || !PREF.fx) return;
      const start = untilLanding(), hit = start + f.land, [x, y] = pos(sq), at0 = el.style.transform; // start: the piece has finished its way
      if (!quiet) chime(cls, row, hit / 1000);
      if (!el.animate || still()) return;
      const run = (node, frames, o2) => { const a = node.animate(frames, o2); fxRun.push(a); };
      const put = (layer, html) => L.fx[layer].insertAdjacentHTML("beforeend", html);
      const tile = (inner) => `<div class="fx cel" style="left:${x}%;top:${y}%;--c:${col};--hit:${Math.round(hit)}ms">${inner}</div>`;
      if (f.up) {
        el.classList.add("fxup");
        run(el, [
          { transform: `${at0} scale(1)`, easing: "cubic-bezier(.2,.8,.4,1)" },
          { transform: `${at0} scale(${f.up})`, offset: 0.36, easing: "cubic-bezier(.7,0,1,.6)" },
          { transform: `${at0} scale(${1 - (f.up - 1) * 0.28})`, offset: 0.6, easing: "ease-out" },
          { transform: `${at0} scale(${1 + (f.up - 1) * 0.12})`, offset: 0.8 },
          { transform: `${at0} scale(1)` },
        ], { delay: start, duration: f.land / 0.6 });
      } else if (f.wobble) {
        const w = f.wobble;
        run(el, [0, -w, w, -w * 0.6, w * 0.4, 0].map((v) => ({ translate: `${v}% 0` })), { delay: start, duration: 380 });
        if (f.sink) run(el, [{ transform: `${at0} scale(1)` }, { transform: `${at0} translateY(5%) scale(.86) rotate(-7deg)`, offset: 0.3 }, { transform: `${at0} translateY(3%) scale(.92) rotate(-3deg)`, offset: 0.7 }, { transform: `${at0} scale(1)` }], { delay: start, duration: 760, easing: "ease-out" });
      }
      if (f.dim) put(0, `<div class="fx-dim cel" style="--x:${x + 6.25}%;--y:${y + 6.25}%;--o:${f.dim};--c:${col};--s:${Math.round(start)}ms"></div>`);
      put(0, tile(`<i class="fx-tile${f.rings && !f.small ? " shine" : ""}${f.glow ? " glow" : ""}"></i>${f.crack ? `<svg class="fx-crack" viewBox="0 0 100 100"><path pathLength="1" d="${CRACK}"/></svg>` : ""}`));
      if (f.rings) {
        let h = "";
        for (let i = 0; i < f.rings; i++) h += `<i class="fx-ring" style="--n:${i};--big:${f.push > 5 ? 4.6 : f.small ? 1.7 : 2.6}"></i>`;
        for (let i = 0; i < (f.sparks || 0); i++) h += `<i class="fx-spark" style="--a:${Math.round((360 / f.sparks) * i + (i % 3) * 7)}deg;--d:${(f.push > 5 ? 150 : 95) + (i % 4) * 22}%"><b></b></i>`;
        put(1, tile(h));
      }
      if (f.push) B.pieces.forEach((p, q) => {
        const [px, py] = pos(q), dx = (px - x) / 12.5, dy = (py - y) / 12.5, d = Math.hypot(dx, dy);
        if (!d || d > 2.3) return;
        const k = f.push / (d * d);
        run(p, [{ translate: "0 0", easing: "ease-out" }, { translate: `${dx * k}% ${dy * k}%`, offset: 0.25, easing: "ease-in-out" }, { translate: "0 0" }], { delay: hit + (d - 1) * 40, duration: 380 });
      });
      if (f.shake) run(host, ["0 0", "0 .8%", "-.5% -.5%", ".35% .3%", "0 0"].map((v) => ({ translate: v })), { delay: hit, duration: 280 });
      B.pop = performance.now() + hit; drawHl(); // the symbol lands together with the piece, also if the board is drawn again meanwhile
      fxEnd = setTimeout(stopFx, hit + 1200);
    };
    // a won game or a solved exercise: paper flies up from both lower corners
    B.confetti = () => {
      if (!PREF.fx || still() || !host.animate) return;
      const COL = ["#7a88ff", "#f6c043", "#26c2a3", "#efeadf", "#ff8f84"], wait0 = untilLanding() + 120;
      for (let i = 0; i < 44; i++) {
        const l = i % 2, d = document.createElement("i"), r = Math.random, far = 12 + r() * 62, high = 45 + r() * 50, w = host.clientWidth / 100;
        d.className = "fx-paper"; d.style.cssText = `left:${l ? 98 : 0}%;background:${COL[i % 5]};width:${1.1 + r()}%;height:${1.8 + r() * 1.4}%`;
        L.fx[1].appendChild(d);
        const x1 = (l ? -1 : 1) * far * w, spin = (r() - 0.5) * 1400;
        d.animate([
          { transform: "translate(0, 0) rotate(0deg)", opacity: 1, easing: "cubic-bezier(.1,.7,.4,1)" },
          { transform: `translate(${x1 * 0.8}px, ${-high * w}px) rotate(${spin * 0.5}deg) rotateX(180deg)`, opacity: 1, offset: 0.38, easing: "cubic-bezier(.5,0,.8,.6)" },
          { transform: `translate(${x1}px, ${8 * w}px) rotate(${spin}deg) rotateX(720deg)`, opacity: 0.6 },
        ], { duration: 1500 + r() * 900, delay: wait0 + r() * 160, fill: "both" }).onfinish = () => d.remove();
      }
    };

        B.setPosition = (fen) => {
      stopFx(); landAt = 0; B.pop = 0;
      L.fx.forEach((l) => (l.innerHTML = ""));
      L.pc.innerHTML = ""; B.pieces.clear();
      fen.split(" ")[0].split("/").forEach((row, i) => {
        let f = 0;
        for (const ch of row) {
          if (/\d/.test(ch)) { f += +ch; continue; }
          makePiece(FILES[f] + (8 - i), ch === ch.toUpperCase() ? "w" : "b", ch.toLowerCase()); f++;
        }
      });
      B.sel = null; B.targets = []; B.last = []; B.badge = null; B.hint = null; B.hintSq = null; unmate();
      drawHl(); drawOv();
    };
    B.setFlipped = (f, anim) => { // anim: the pieces glide to their new squares
      stopFx(); B.flipped = !!f; drawSquares();
      B.pieces.forEach((el, sq) => { place(el, sq, !!anim); if (anim) el.classList.add("flip"); });
      if (anim) setTimeout(() => B.pieces.forEach((el) => el.classList.remove("flip")), 420);
      drawHl(); drawOv();
    };
    // animate = false: the piece was dropped there by hand and only touches down
    B.applyMove = (mv, animate = true) => {
      stopFx();
      const el = B.pieces.get(mv.from), take = mv.flags.includes("e") ? mv.to[0] + mv.from[1] : B.pieces.has(mv.to) ? mv.to : null;
      let ms = 0;
      if (el) {
        const foe = take && B.pieces.get(take); // stays to be seen until it is hit
        if (foe) B.pieces.delete(take);
        B.pieces.delete(mv.from); B.pieces.set(mv.to, el);
        if (animate) ms = glide(el, mv.from, mv.to, { hop: mv.piece === "n", strike: !!take });
        else { if (el._go) el._go.cancel(); place(el, mv.to, false); settle(el, mv.to, 0, 0.12); }
        if (foe) knock(foe, take, mv.from, ms);
        if (ms && !still()) { const [x1, y1] = pos(mv.from), [x2, y2] = pos(mv.to); if (mv.piece !== "n" && Math.hypot(x2 - x1, y2 - y1) > 36) trail(mv.from, mv.to, ms); }
        if (mv.promotion) {
          setTimeout(() => { if (B.pieces.get(mv.to) === el) face(el, mv.color + mv.promotion); }, ms);
          if (!still()) {
            fxNode(0, mv.to, '<i class="fx-promo"></i>', `--hit:${Math.round(ms)}ms`, ms + 900);
            const at0 = el.style.transform; el.animate([{ transform: `${at0} scale(.4)` }, { transform: `${at0} scale(1.3)`, offset: 0.55 }, { transform: `${at0} scale(1)` }], { delay: ms, duration: 420, easing: "ease-out" });
          }
        }
      }
      if (/[kq]/.test(mv.flags)) {
        const n = mv.from[1], k = mv.flags.includes("k"), rf = (k ? "h" : "a") + n, rt = (k ? "f" : "d") + n, rook = B.pieces.get(rf);
        if (rook) { B.pieces.delete(rf); B.pieces.set(rt, rook); glide(rook, rf, rt, { hop: true, delay: animate ? 70 : 0 }); }
      }
      landAt = performance.now() + ms; B.pop = 0;
      if (/\+$/.test(mv.san || "")) checkFx(mv.color === "w" ? "b" : "w", ms);
      B.last = [mv.from, mv.to]; B.sel = null; B.targets = []; B.badge = null; B.hint = null; B.hintSq = null; unmate();
      drawHl(); drawOv();
    };
    // Takes a move back with an animation. The promise resolves when the piece has arrived.
    B.undoMove = (mv) => {
      stopFx();
      const el = B.pieces.get(mv.to), foe = mv.color === "w" ? "b" : "w";
      let ms = 0;
      B.sel = null; B.targets = []; B.last = []; B.badge = null; B.hint = null; B.hintSq = null; unmate();
      if (el) {
        B.pieces.delete(mv.to); B.pieces.set(mv.from, el); ms = glide(el, mv.to, mv.from, { hop: mv.piece === "n", back: true });
        if (mv.promotion) face(el, mv.color + "p");
      }
      if (mv.captured) { // the captured piece comes back
        const sq = mv.flags.includes("e") ? mv.to[0] + mv.from[1] : mv.to, [x, y] = pos(sq);
        makePiece(sq, foe, mv.captured);
        const p = B.pieces.get(sq); if (!still() && p.animate) p.animate([{ opacity: 0, transform: T(x, y, 0.7) }, { opacity: 1, transform: T(x, y) }], { delay: 40, duration: 170, easing: "ease-out", fill: "backwards" });
      }
      if (/[kq]/.test(mv.flags)) {
        const n = mv.from[1], k = mv.flags.includes("k"), rt = (k ? "f" : "d") + n, rf = (k ? "h" : "a") + n, rook = B.pieces.get(rt);
        if (rook) { B.pieces.delete(rt); B.pieces.set(rf, rook); glide(rook, rt, rf, { hop: true, back: true }); }
      }
      landAt = performance.now() + ms; B.pop = 0;
      drawHl(); drawOv();
      return new Promise((res) => setTimeout(res, 300));
    };
        // checkmate on the board: the mated king topples over, with "#" on it and a crown on the winning king
    function unmate() { if (!B.mate) return; B.mate = null; B.pieces.forEach((el) => el.classList.remove("mated")); }
    B.showMate = (fen) => {
      const was = B.mate; unmate();
      try {
        const C = window.__Chess, g = C && new C(fen);
        if (g && g.isCheckmate()) {
          const loser = g.turn(), find = (c) => { for (const row of g.board()) for (const q of row) if (q && q.type === "k" && q.color === c) return q.square; return null; };
          const l = find(loser), w = find(loser === "w" ? "b" : "w");
          if (l && w) { B.mate = { loser: l, winner: w, at: was && was.loser === l ? was.at : performance.now() + untilLanding() }; const el = B.pieces.get(l); if (el) { el.style.setProperty("--land", left(B.mate.at) + "ms"); el.classList.add("mated"); } }
        }
      } catch { /* no chess.js here: no mate marks */ }
      drawHl();
      return !!B.mate;
    };
    B.setLast = (a, b) => { B.last = a ? [a, b] : []; drawHl(); };
    B.restyle = () => B.pieces.forEach((el) => face(el, el.dataset.p));
    B.setBadge = (sq, sym, col) => {
      if (sq && !(B.badge && B.badge.sq === sq && B.badge.sym === sym)) B.pop = performance.now() + untilLanding(); // a new symbol pops up when the piece is there
      B.badge = sq ? { sq, sym, col } : null; drawHl();
    };
    B.setHint = (uci) => {
      const old = B.hint, at = old && old.uci === uci ? old.at : performance.now() + untilLanding() + 60;
      B.hint = uci ? { uci, at, from: uci.slice(0, 2), to: uci.slice(2, 4), color: "#81b64c" } : null; drawOv();
    };
    B.setIdeas = (list) => { // yellow arrows: what the last move does
      const key = (l) => (l || []).map((a) => a.from + a.to).join();
      if (key(list) !== key(B.ideas)) B.ideasAt = performance.now() + untilLanding();
      B.ideas = list || []; drawOv();
    };
    B.setHintSquare = (sq) => { B.hintSq = sq; drawHl(); };
    B.clearMarks = () => { B.arrows = []; B.marks = {}; drawHl(); drawOv(); };
    B.select = (sq) => { B.sel = sq; B.targets = sq && o.legal ? o.legal(sq) : []; drawHl(); };
    B.destroy = () => { stopFx(); off.abort(); boards.delete(B); if (B.drag) B.drag.ghost.remove(); host.innerHTML = ""; host.classList.remove("kbb"); };

    // ----- interaction -----
    const colorOf = (e) => (e.shiftKey ? "#fa412d" : e.ctrlKey || e.altKey ? "#f7c631" : "#81b64c");
    const watch = () => { window.addEventListener("pointermove", onMove, sig); window.addEventListener("pointerup", onUp, sig); window.addEventListener("pointercancel", onCancel, sig); };
    const unwatch = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onCancel); };
    function onCancel(e) {
      if (!mine(e)) return;
      unwatch(); B.ar = null; drawOv();
      if (B.drag) { B.drag.ghost.remove(); B.drag.el.classList.remove("lifted"); over(null); B.drag = null; }
    }
    // the square under the dragged piece lights up if it may go there
    let overEl = null;
    function over(q) {
      if (overEl && overEl.dataset.q === q) return;
      if (overEl) { overEl.remove(); overEl = null; }
      if (!q || !B.targets.includes(q)) return;
      const [x, y] = pos(q); overEl = document.createElement("div"); overEl.className = "fx-over"; overEl.dataset.q = q; overEl.style.cssText = `left:${x}%;top:${y}%`; L.fx[0].appendChild(overEl);
    }
    host.addEventListener("contextmenu", (e) => e.preventDefault(), sig);
    host.addEventListener("pointerdown", (e) => {
      if ((B.drag || B.ar) && Date.now() - B.downAt < 8000) return; // a second finger must not start a second drag (a lost one expires)
      if (B.drag) onCancel({ pointerId: B.pid });
      B.ar = null; B.downAt = Date.now();
      if (e.button === 2) {
        const q = at(e); if (!q) return;
        B.ar = { from: q, to: q, color: colorOf(e) }; B.pid = e.pointerId;
        watch();
        return;
      }
      if (e.button !== 0) return;
      if (B.arrows.length || Object.keys(B.marks).length) B.clearMarks();
      const q = at(e);
      if (!q || !(o.enabled && o.enabled())) return;
      if (B.sel && B.sel !== q && B.targets.includes(q)) { const f = B.sel; B.select(null); o.onMove && o.onMove(f, q, false); return; }
      if (o.canSelect && o.canSelect(q)) {
        B.select(q);
        if (!B.targets.length) { flash(q); if (o.onBlocked) o.onBlocked(q); return; } // own piece without a legal move: say why instead of doing nothing
        const el = B.pieces.get(q);
        if (el) {
          const R = el.getBoundingClientRect(), ghost = el.cloneNode(false);
          ghost.className = "kbb-ghost"; ghost.style.cssText = `width:${R.width}px;height:${R.height}px;background-image:${el.style.backgroundImage};left:${e.clientX - R.width / 2}px;top:${e.clientY - R.height / 2}px`;
          document.body.appendChild(ghost); el.classList.add("lifted");
          B.pid = e.pointerId;
          B.drag = { from: q, ghost, el, w: R.width, x: e.clientX, tilt: 0 };
          watch();
        }
      } else B.select(null);
    }, sig);
    const mine = (e) => e.pointerId === B.pid;
    function flash(q) { // short red blink on a piece that cannot move
      const el = B.pieces.get(q); if (!el || !el.animate) return;
      el.animate([{ translate: "0 0" }, { translate: "-6% 0" }, { translate: "6% 0" }, { translate: "0 0" }], { duration: 260 }); // "translate" adds to the position held in "transform"
      const [x, y] = pos(q), m = document.createElement("div"); m.className = "nomove"; m.style.cssText = `left:${x}%;top:${y}%`; L.hl.appendChild(m); setTimeout(() => m.remove(), 450);
    }
    function onMove(e) {
      if (!mine(e)) return;
      if (B.drag) { B.drag.ghost.style.left = e.clientX - B.drag.w / 2 + "px"; B.drag.ghost.style.top = e.clientY - B.drag.w / 2 + "px";
        B.drag.tilt = Math.max(-14, Math.min(14, B.drag.tilt * 0.8 + (e.clientX - B.drag.x) * 0.5)); B.drag.x = e.clientX; // it swings a little in the hand
        if (!still()) B.drag.ghost.style.rotate = B.drag.tilt.toFixed(1) + "deg";
        over(at(e));
      }
      if (B.ar) { B.ar.to = at(e) || B.ar.from; drawOv(); }
    }
    function onUp(e) {
      if (!mine(e)) return;
      unwatch();
      if (B.drag) {
        const { from, ghost, el } = B.drag; over(null); B.drag = null; ghost.remove(); el.classList.remove("lifted");
        const q = at(e);
        if (q && q !== from && B.targets.includes(q)) { B.select(null); o.onMove && o.onMove(from, q, true); }
        else if (q !== from && el.animate && !still()) { // let go somewhere else: the piece flies back to its square
          const R = host.getBoundingClientRect(), [x, y] = pos(from);
          el.classList.add("fly");
          el.animate([{ transform: T(((e.clientX - R.left) / R.width) * 100 - 6.25, ((e.clientY - R.top) / R.height) * 100 - 6.25, 1.12) }, { transform: T(x, y) }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)" }).onfinish = () => el.classList.remove("fly");
        }
      }
      if (B.ar) {
        const a = B.ar; B.ar = null; const q = at(e) || a.from;
        if (q === a.from) { if (B.marks[q] && B.marks[q] === markColor(a.color)) delete B.marks[q]; else B.marks[q] = markColor(a.color); }
        else {
          const i = B.arrows.findIndex((x) => x.from === a.from && x.to === q);
          if (i >= 0) B.arrows.splice(i, 1); else B.arrows.push({ from: a.from, to: q, color: a.color });
        }
        drawHl(); drawOv();
      }
    }
    const markColor = (c) => ({ "#81b64c": "rgba(235,97,80,.6)", "#fa412d": "rgba(250,65,45,.6)", "#f7c631": "rgba(247,198,49,.6)" }[c] || "rgba(235,97,80,.6)");

    drawSquares(); drawHl(); drawOv(); boards.add(B);
    return B;
  }

  // ---------- Settings: board, pieces, sounds (dashboard and phone app) ----------
  const DEMO = "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5";
  // loads all pictures of a piece set (so switching does not show empty squares for a moment)
  const preload = (set) => Promise.all(["w", "b"].flatMap((c) => [..."KQRBNP"].map((p) => { const i = new Image(); i.src = PIECE(c, p, set); return (i.decode ? i.decode() : Promise.resolve()).catch(() => {}); })));
  function settings(root, toast) {
    const pick = (name, map, cur, draw) => `<div class="kbs-row kbs-${name}" role="radiogroup">${Object.keys(map).map((k) => `<button type="button" role="radio" aria-checked="${k === cur}" class="${k === cur ? "on" : ""}" data-${name}="${k}">${draw(k)}</button>`).join("")}</div>`;
    const draw = () => {
      root.innerHTML = `<div class="kbs"><div class="kbs-prev">${svg(DEMO, false, ["d2", "d3"])}</div><div class="kbs-opts">
        <h3>${t("Pieces")}</h3>${pick("pieces", PIECES, PREF.pieces, (k) => `<span>${["wK", "bQ", "wN"].map((p) => `<img src="${PIECE(p[0], p[1], k)}" alt="" width="34" height="34">`).join("")}</span>${t(PIECES[k])}`)}
        <h3>${t("Board colours")}</h3>${pick("colors", COLORS, PREF.colors, (k) => `<i style="background:conic-gradient(${COLORS[k][2]} 25%,${COLORS[k][1]} 0 50%,${COLORS[k][2]} 0 75%,${COLORS[k][1]} 0)"></i>${t(COLORS[k][0])}`)}
        <h3>${t("Sounds")}</h3><label class="kbs-on"><input type="checkbox" ${PREF.sound ? "checked" : ""}> ${t("Play sounds")}</label>
        ${pick("sounds", SOUNDS, PREF.sounds, (k) => t(SOUNDS[k]))}
        <label class="kbs-vol">${t("Volume")} <input type="range" min="0" max="100" step="5" value="${PREF.volume}"><b>${PREF.volume} %</b></label>
        <h3>${t("Animations")}</h3><label class="kbs-on kbs-calm"><input type="checkbox" ${PREF.calm ? "checked" : ""}> ${t("Reduce animations")}</label><p class="kbs-hint">${t("No movement and no effects. Easier on slower devices and calmer for the eyes.")}</p><label class="kbs-on kbs-fx"><input type="checkbox" ${PREF.fx ? "checked" : ""}> ${t("Celebrate good moves")}</label><p class="kbs-hint">${t("Light, sparks and a rising tone on brilliant moves and on a run of good ones.")}</p></div></div>`;
      // only what changed is updated (redrawing everything made every picture flicker)
      const update = (look) => {
        [["pieces", PREF.pieces], ["colors", PREF.colors], ["sounds", PREF.sounds]].forEach(([n, cur]) => root.querySelectorAll(`[data-${n}]`).forEach((b) => { const on = b.dataset[n] === cur; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }));
        root.querySelector(".kbs-on input").checked = PREF.sound; root.querySelector(".kbs-fx input").checked = PREF.fx; root.querySelector(".kbs-calm input").checked = PREF.calm;
        if (look) root.querySelector(".kbs-prev").innerHTML = svg(DEMO, false, ["d2", "d3"]);
      };
      const saved = async (p) => {
        if (p.pieces && p.pieces !== PREF.pieces) await preload(p.pieces); // the new pieces appear at once, on every board
        setPrefs(p); update(!!(p.pieces || p.colors));
        if (toast) toast(t("Saved"));
      };
      const demo = () => { sound("move"); setTimeout(() => sound("capture"), 420); setTimeout(() => sound("correct"), 900); };
      root.querySelectorAll("[data-pieces]").forEach((b) => (b.onclick = () => saved({ pieces: b.dataset.pieces })));
      root.querySelectorAll("[data-colors]").forEach((b) => (b.onclick = () => saved({ colors: b.dataset.colors })));
      root.querySelectorAll("[data-sounds]").forEach((b) => (b.onclick = () => { saved({ sounds: b.dataset.sounds, sound: true }); demo(); }));
      root.querySelector(".kbs-on input").onchange = (e) => { saved({ sound: e.target.checked }); if (e.target.checked) demo(); };
      root.querySelector(".kbs-fx input").onchange = (e) => { saved({ fx: e.target.checked }); if (e.target.checked) chime("brilliant", 0, 0); };
      root.querySelector(".kbs-calm input").onchange = (e) => saved({ calm: e.target.checked });
      const v = root.querySelector(".kbs-vol input");
      v.oninput = () => (v.nextElementSibling.textContent = v.value + " %");
      v.onchange = () => { setPrefs({ volume: +v.value }); sound("move"); };
    };
    draw();
  }

  window.KBBoard = { DEFAULTS: DEF, create, svg, sound, setSound, setPrefs, settings, calm: still, soundOn: () => PREF.sound, prefs: () => ({ ...PREF }), sndFor, untilLanding };
})();
