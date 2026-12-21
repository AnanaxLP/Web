// Lokaler Vorschau-Server. Start mit node server.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const types = {
  html: "text/html", css: "text/css", js: "text/javascript", svg: "image/svg+xml",
  webp: "image/webp", woff2: "font/woff2",
};
const files = new Set(["index.html", "config.js", "script.js", "catalog.js", "auth.js",
  "vendor/supabase-2.120.0.js", "style.css", "studio.css", "studio.js",
  "timeline.css", "timeline.js",
  "collections.css", "collections.js", "support.css", "support.js", "tv.css", "tv.js"]);

createServer(async (req, res) => {
  const path = req.url.split("?")[0].slice(1) || "index.html";
  if (files.has(path) || /^assets\/[a-z-]+\.(?:webp|woff2|svg)$/.test(path)) {
    try {
      const file = await readFile(new URL(path, import.meta.url));
      res.writeHead(200, {
        "Content-Type": types[path.split(".").pop()],
        "Cache-Control": "no-store",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
      });
      return res.end(file);
    } catch { /* Auch bei fehlenden Dateien 404 senden. */ }
  }
  res.writeHead(404).end();
}).listen(4187, "127.0.0.1", () => console.log("http://localhost:4187/"));
