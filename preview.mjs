// Local preview. node preview.mjs [folder] [--lan] [--port=4173]
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dir = path.resolve(root, args.find(a => !a.startsWith("--")) || "public");
const lan = args.includes("--lan");
const port = +(args.find(a => a.startsWith("--port=")) || "").slice(7) || 4173;
const TYPES = { html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", woff2: "font/woff2", txt: "text/plain; charset=utf-8" };
const extra = {};
try { for (const l of fs.readFileSync(path.join(dir, "_headers"), "utf8").split("\n")) { const m = l.match(/^\s+([\w-]+):\s*(.+)$/); if (m) extra[m[1]] = m[2]; } } catch {}
http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(dir, p);
  if (!f.startsWith(dir + path.sep) || p === "/_headers" || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); return; }
  const size = fs.statSync(f).size;
  const h = { ...extra, "Content-Type": TYPES[f.split(".").pop().toLowerCase()] || "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (r && (r[1] || r[2])) {
    const a = r[1] ? +r[1] : Math.max(0, size - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], size - 1) : size - 1;
    if (a > b) { res.writeHead(416, { "Content-Range": `bytes */${size}` }).end(); return; }
    res.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${b}/${size}`, "Content-Length": b - a + 1 });
    fs.createReadStream(f, { start: a, end: b }).pipe(res);
  } else { res.writeHead(200, { ...h, "Content-Length": size }); fs.createReadStream(f).pipe(res); }
}).listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`PC:  http://localhost:${port}`);
  if (lan) for (const i of Object.values(os.networkInterfaces()).flat()) if (i.family === "IPv4" && !i.internal) console.log(`휴대폰(같은 와이파이):  http://${i.address}:${port}`);
  console.log("끝내려면 Ctrl+C");
});
