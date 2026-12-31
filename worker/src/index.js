// Rechess user counter: one number. A browser reports once that it uses the web app; the request carries
// nothing about the person or the device, and nothing is stored per visitor.
const ORIGINS = ["https://wladermisch.github.io", "https://outpostchess.pages.dev", "https://rechess.pages.dev"];

const cors = (req) => {
  const o = req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
};
const json = (req, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req) } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });

    if (url.pathname === "/stats" && req.method === "GET") {
      const r = await env.DB.prepare("SELECT n FROM counter WHERE id = 1").first();
      return json(req, { users: (r && r.n) || 0 });
    }

    // The body is never read.
    if (url.pathname === "/count" && req.method === "POST") {
      if (!ORIGINS.includes(req.headers.get("Origin"))) return json(req, { ok: false }, 403);
      await env.DB.prepare("UPDATE counter SET n = n + 1 WHERE id = 1").run();
      return json(req, { ok: true });
    }
    // Cached copies of the app from before still send a name hash request here: answered, but nothing is kept.
    if (url.pathname === "/hello" && req.method === "POST") return json(req, { ok: true });
    // Take Take Take pages for the web app (the site can't be read from other sites): only a game page or a profile page,
    // only for Rechess's own pages, kept 5 minutes. Nothing is stored about who asked.
    if (url.pathname === "/ttt" && req.method === "GET") {
      if (!ORIGINS.includes(req.headers.get("Origin"))) return json(req, { ok: false }, 403);
      const p = url.searchParams.get("p") || "";
      if (!/^(games\/[a-z0-9]{32}|users\/[A-Za-z0-9_-]{2,30})$/.test(p)) return json(req, { ok: false }, 400);
      const key = new Request("https://ttt-cache.outpost/" + p);
      let r = await caches.default.match(key);
      if (!r) {
        const up = await fetch("https://taketaketake.com/" + p, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Rechess chess review)" } });
        if (!up.ok) return json(req, { ok: false }, up.status === 404 ? 404 : 502);
        r = new Response(await up.text(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
        await caches.default.put(key, r.clone());
      }
      return new Response(r.body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...cors(req) } });
    }
    return json(req, { ok: false }, 404);
  },
};
