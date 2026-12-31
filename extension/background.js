// Only one offscreen document may exist; simultaneous requests share one creation
let creating = null, closing = null, ensured = 0;
async function ensureOffscreen() {
  ensured = Date.now();
  if (closing) await closing;
  const url = chrome.runtime.getURL("offscreen.html");
  const ctx = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
  if (ctx.length && !creating) return;
  creating = creating || chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["WORKERS"],
    justification: "Stockfish engine (WebAssembly workers) for local game analysis",
  }).finally(() => (creating = null));
  await creating;
}

// offscreen.js reports that nobody has used it for a minute: closing it frees its memory. Not when it was just asked for.
async function closeOffscreen() {
  if (creating || closing || Date.now() - ensured < 10000) return;
  closing = chrome.offscreen.closeDocument().catch(() => {}).finally(() => (closing = null));
  await closing;
}

// The content script may only load what it needs: a game and the public monthly archives
const ALLOWED = [/^https:\/\/www\.chess\.com\/callback\/(live|daily)\/game\/\d+$/, /^https:\/\/api\.chess\.com\/pub\/player\/[\w%-]+\/games\/\d{4}\/\d{2}$/];
async function fetchJson(url) {
  if (!ALLOWED.some((re) => re.test(String(url)))) throw new Error("not allowed");
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
// hash: a page inside the dashboard, such as training/mistake/123:20
const openDashboard = (hash) => chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") + (typeof hash === "string" && /^[\w/:-]{1,6000}$/.test(hash) ? "#" + hash : "") });

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || sender.id !== chrome.runtime.id) return;
  const answer = (p) => { p.then((data) => sendResponse({ ok: true, data }), (e) => sendResponse({ ok: false, error: String((e && e.message) || e) })); return true; };
  if (msg.type === "ensure-offscreen") return answer(ensureOffscreen());
  if (msg.type === "offscreen-idle") { closeOffscreen(); return; }
  if (msg.type === "fetch-json") return answer(fetchJson(msg.url));
  if (msg.type === "open-dashboard") return answer(openDashboard(msg.hash).then(() => true));
});
chrome.action.onClicked.addListener(() => openDashboard());
// after the built-in updater replaced the files, the dashboard (closed by the reload) opens again
chrome.runtime.onInstalled.addListener(async () => {
  const { updDone } = await chrome.storage.local.get("updDone");
  if (!updDone) return;
  await chrome.storage.local.remove("updDone");
  await chrome.storage.local.set({ updNote: updDone }); // the dashboard says so once
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
});
