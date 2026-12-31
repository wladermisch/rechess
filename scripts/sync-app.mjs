// Copies the shared code from the extension into the web app (docs/app).
// and gives the offline cache (docs/app/sw.js) a version made from the contents of its files.
// Run after every change in extension/ or docs/app/:  node scripts/sync-app.mjs
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "core.js", "icons.js", "openings.js", "pool.js", "board.js", "puzzles.js", "lessons.js", "training.js", "training.css", "i18n.js", "locales/de.js", "dashboard.js", "tour.js", "ttt.js", "sync.js", "engines.js", "maia.js", "lib/maia-worker.js", "lib/ort/ort.wasm.min.js", "lib/ort/ort-wasm-simd-threaded.mjs",
  "lib/chess.global.js", "lib/stockfish-19-lite-single.js", "lib/stockfish-19-lite-single.wasm", "lib/stockfish-19-single.js", "lib/STOCKFISH-LICENSE-GPLv3.txt",
];
for (const f of files) {
  const dest = join(root, "docs", "app", f);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(root, "extension", f), dest);
  console.log("copied", f);
}
for (const d of ["pieces", "sounds"]) cpSync(join(root, "extension", d), join(root, "docs", "app", d), { recursive: true });
// Dashboard for desktop browsers without the extension: same page and styles, different asset paths and scripts
const ext = (f) => readFileSync(join(root, "extension", f), "utf8");
writeFileSync(join(root, "docs", "app", "dashboard.css"), ext("dashboard.css").replaceAll("url(fonts/", "url(../fonts/"));
// the dashboard's own scripts in their order, without the updater and with what the web page adds
const EXTRA = { "locales/de.js": ["locales/app-de.js"], "core.js": ["move.js"], "maia.js": ["pool.js", "web-engine.js", "desk-boot.js"] };
const scripts = ["desk-shim.js", ...[...ext("dashboard.html").matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((s) => s !== "updater.js").flatMap((s) => [s, ...(EXTRA[s] || [])])];
let html = ext("dashboard.html").replaceAll('src="icons/logo.svg"', 'src="../logo.svg"');
// a replacement that no longer finds its place stops the script instead of dropping something from the page
const swap = (what, by) => { const before = html; html = html.replace(what, by); if (html === before) throw new Error("not found in dashboard.html: " + what); };
swap('href="icons/icon32.png"', 'href="icons/icon-192.png"');
swap(/<script src="i18n\.js"><\/script>[\s\S]*<script src="dashboard\.js"><\/script>/,
  scripts.map((s) => `<script src="${s}"></script>`).join("\n"));
swap(/(<a href="https:\/\/ko-fi\.com\/wladermisch"[^>]*>Ko-fi<\/a>)/, '$1 · <a href="index.html?view=mobile#/" data-i18n="Switch to the phone layout">Switch to the phone layout</a>');
swap('<meta charset="utf-8">', (x) => x + "\n" + /<meta http-equiv="Content-Security-Policy"[^\n]*/.exec(readFileSync(join(root, "docs", "app", "index.html"), "utf8"))[0]); // same policy as the phone layout
swap("</head>", '<link rel="manifest" href="manifest.webmanifest">\n</head>');
swap('<link rel="stylesheet" href="dashboard.css">', '<link rel="preload" href="../fonts/display.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="preload" href="../fonts/body.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="dashboard.css">'); // the fonts start loading before the styles ask for them
writeFileSync(join(root, "docs", "app", "dash.html"), html);
console.log("generated dash.html, dashboard.css");
// The version of the offline cache: a hash of every file it holds and of the worker itself (line endings don't count)
const swPath = join(root, "docs", "app", "sw.js"), sw = readFileSync(swPath, "utf8"), LINE = /const VERSION = "[^"]*";/;
const list = new Function(/const FILES = \[[\s\S]*?\n\];/.exec(sw)[0] + /const MAIA = \[.*\];/.exec(sw)[0] + "return [...FILES, ...MAIA];")();
for (const page of ["index.html", "dash.html"]) for (const [, f] of readFileSync(join(root, "docs", "app", page), "utf8").matchAll(/<(?:script src|link rel="stylesheet" href)="([^":]+)"/g))
  if (!list.includes(f)) throw new Error(`${f} (${page}) is missing in FILES of docs/app/sw.js`);
const h = createHash("sha256").update(sw.replace(LINE, "").replaceAll("\r", ""));
for (const f of list) if (f !== "./") h.update(f).update(readFileSync(join(root, "docs", "app", f)).toString("latin1").replaceAll("\r", ""), "latin1");
const version = "kibitz-app-" + h.digest("hex").slice(0, 10);
writeFileSync(swPath, sw.replace(LINE, `const VERSION = "${version}";`));
console.log("offline cache", version);
