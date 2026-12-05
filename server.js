#!/usr/bin/env node
// Jev Casebook local server. Zero dependencies; Node.js 18+.
// Serves the static app and relays decision requests to OpenRouter for networks where the
// browser can't call openrouter.ai directly. Your API key goes from your browser to this
// process on your own machine, then to OpenRouter. It is never written to disk.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 4317);
const BASE = (process.env.OPENROUTER_BASE_URL || "https://openrouter.ai").replace(/\/$/, "");
const ROOT = __dirname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
const PUBLIC = new Set(["index.html", "assets", "src"]);

function send(res, code, body, type) {
  res.writeHead(code, { "Content-Type": type || "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/status") return send(res, 200, JSON.stringify({ relay: true }));
  if (url.pathname === "/api/relay" && req.method === "POST") {
    let b = "";
    req.on("data", (c) => { b += c; if (b.length > 4e6) req.destroy(); });
    req.on("end", async () => {
      let j; try { j = JSON.parse(b); } catch (e) { return send(res, 400, JSON.stringify({ error: { message: "Body is not JSON" } })); }
      if (!j.key || !j.body) return send(res, 400, JSON.stringify({ error: { message: "Missing key or body" } }));
      try {
        const r = await fetch(BASE + "/api/alpha/decisions", { method: "POST", headers: { Authorization: "Bearer " + j.key, "Content-Type": "application/json", "X-Title": "Jev Casebook" }, body: JSON.stringify(j.body) });
        send(res, r.status, await r.text());
      } catch (e) {
        send(res, 502, JSON.stringify({ error: { message: "This computer can't reach openrouter.ai. Check your internet, VPN or proxy." } }));
      }
    });
    return;
  }
  const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.normalize(path.join(ROOT, rel));
  if (!PUBLIC.has(rel.split("/")[0]) || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "Not found", "text/plain");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, "127.0.0.1", () => {
  console.log("\n  Jev Casebook is running at http://localhost:" + PORT);
  console.log("  Add your OpenRouter key in Settings. Press Ctrl+C to stop.\n");
});
