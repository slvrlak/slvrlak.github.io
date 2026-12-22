// content.json -> public/ + SILVERLAKE-site.zip. No packages needed (Node 18+).
// Options: --out=folder  --content=file.json  --background=solid|photo|video  --zip=file.zip
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const opt = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, "").split(/=(.*)/s)));
const at = p => path.resolve(root, p);
const out = at(opt.out || "public");
const zipPath = at(opt.zip || "SILVERLAKE-site.zip");
const hidden = [], notes = [];
const stop = m => { console.error("\n중단: " + m); process.exit(1); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// The output folder is wiped on every build, so source folders are off limits.
const rel = path.relative(root, out).split(path.sep);
if (!/^(public[\w-]*|\.tmp-test)$/.test(rel[0])) stop("--out은 public으로 시작하는 폴더여야 합니다. 예: public-fog");
if (path.dirname(zipPath) !== root && !zipPath.startsWith(at(".tmp-test") + path.sep) || !/\.zip$/i.test(zipPath)) stop("--zip은 프로젝트 폴더 바로 안의 .zip 이름이어야 합니다.");

let data;
try { data = JSON.parse(fs.readFileSync(at(opt.content || "content.json"), "utf8").replace(/^\uFEFF/, "")); }
catch (e) { stop(`content.json을 읽을 수 없습니다. 쉼표나 따옴표가 빠졌는지 확인하세요.\n  ${e.message}`); }
if (!data.artist || !data.album?.title) stop("content.json에 artist와 album.title이 필요합니다.");

// ---------- links ----------
const RULES = {
  "Spotify":     { hosts: ["open.spotify.com"], album: /^\/(intl-[\w-]+\/)?album\/\w+/, artist: /^\/(intl-[\w-]+\/)?artist\/\w+/, release: /^\/(intl-[\w-]+\/)?(album|track)\/\w+/ },
  "Apple Music": { hosts: ["music.apple.com", "geo.music.apple.com"], album: /\/album\/.*\d+$/, artist: /\/artist\/.*\d+$/, release: /\/(album|song)\/.*\d+$/ },
  "YouTube":     { hosts: ["www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com"], album: /^\/(playlist|browse\/\w+)$/, artist: /^\/(@[\w.-]+|channel\/[\w-]+)$/, release: /^\/(playlist|watch)$/ },
  "SoundCloud":  { hosts: ["soundcloud.com", "m.soundcloud.com"], album: /^\/[\w-]+\/(sets\/)?[\w-]+$/, artist: /^\/[\w-]+$/, release: /^\/[\w-]+\/(sets\/)?[\w-]+$/ },
  "Instagram":   { hosts: ["www.instagram.com", "instagram.com"], any: /^\/[\w.]+\/?$/ },
  "TikTok":      { hosts: ["www.tiktok.com", "tiktok.com"], any: /^\/@[\w.]+\/?$/ },
};
const TRACKING = /^(si|utm_.*|ref|igsh|igshid|feature|p|i|c|_t|_r)$/;

function cleanUrl(raw, name, kind) {
  raw = String(raw || "").trim();
  if (!raw) return { why: "주소가 비어 있음" };
  let u;
  try { u = new URL(raw); } catch { return { why: "주소 형식이 아님" }; }
  if (u.protocol !== "https:") return { why: "https 주소가 아님" };
  const rule = RULES[name];
  if (!rule) return { why: "등록되지 않은 서비스 이름" };
  if (!rule.hosts.includes(u.hostname)) return { why: `${name} 주소가 아님 (${u.hostname})` };
  if (!(rule[kind] || rule.any).test(u.pathname)) return { why: `${kind === "album" ? "앨범" : "프로필"} 주소 모양이 아님` };
  if (name === "YouTube" && u.pathname === "/playlist" && !u.searchParams.get("list")) return { why: "재생목록 번호가 없음" };
  if (name === "YouTube" && u.pathname === "/watch" && !u.searchParams.get("v")) return { why: "영상 번호가 없음" };
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = "";
  u.pathname = u.pathname.replace(/^\/intl-[\w-]+\//, "/");
  if (/^m\./.test(u.hostname)) u.hostname = u.hostname === "m.youtube.com" ? "www.youtube.com" : u.hostname.slice(2);
  return { url: u.href };
}

const music = [];
for (const m of data.music || []) {
  if (m.public === false) { hidden.push([m.platform, "비공개로 설정됨"]); continue; }
  const order = m.use === "artist" ? ["artist", "album"] : ["album", "artist"];
  let done = false; const whys = [];
  for (const kind of order) {
    const r = cleanUrl(m[kind + "_url"], m.platform, kind);
    if (r.url) { music.push({ name: m.platform, kind, url: r.url }); done = true; if (whys.length) notes.push(`${m.platform}: 원하는 주소를 쓰지 못해 ${kind === "album" ? "앨범" : "아티스트"} 주소로 연결했습니다 (${whys.join(", ")})`); break; }
    whys.push(`${kind}: ${r.why}`);
  }
  if (!done) hidden.push([m.platform, whys.join(" / ")]);
}
// Album links first; platform order is kept inside each group.
music.sort((a, b) => (a.kind === "album" ? 0 : 1) - (b.kind === "album" ? 0 : 1));
if (!music.some(m => m.kind === "album")) notes.push("앨범 직링크가 0개입니다. '한 번에 앨범 열기' 목표가 충족되지 않습니다.");

const social = [];
for (const s of data.social || []) {
  if (s.public === false) { hidden.push([s.label, "비공개로 설정됨"]); continue; }
  const raw = String(s.url || "").trim();
  if (s.label === "Contact") {
    if (/^mailto:[^\s@?&]+@[^\s@?&]+\.[a-z]{2,}$/i.test(raw)) social.push({ name: "Contact", url: raw });
    else hidden.push(["Contact", raw ? "mailto: 형식이 아님" : "주소가 비어 있음"]);
    continue;
  }
  const r = ["Instagram", "TikTok"].includes(s.label) ? cleanUrl(raw, s.label, "any") : { why: "social에는 Instagram, TikTok, Contact만 넣을 수 있음" };
  if (r.url) social.push({ name: s.label, url: r.url }); else hidden.push([s.label, r.why]);
}

// Other songs and albums, listed under the main one. Nothing is shown while the list is empty.
const more = [];
for (const r of data.more_releases || []) {
  const name = String(r.title || "").trim();
  if (r.public === false) { hidden.push([name || "more_releases", "비공개로 설정됨"]); continue; }
  let host = ""; try { host = new URL(String(r.url)).hostname; } catch {}
  const service = Object.keys(RULES).find(k => RULES[k].release && RULES[k].hosts.includes(host));
  const c = service ? cleanUrl(r.url, service, "release") : { why: "음악 서비스의 곡이나 앨범 주소가 아님" };
  if (name && c.url) more.push({ name, url: c.url, service }); else hidden.push([name || "more_releases", name ? c.why : "제목이 비어 있음"]);
}

// ---------- files ----------
const files = new Map();
const put = (name, body) => files.set(name, Buffer.isBuffer(body) ? body : Buffer.from(body));
const asset = f => {
  if (!f) return null;
  if (!/^(icons\/)?[\w-][\w.-]*$/.test(f)) stop(`파일 이름은 영어, 숫자, - _ . 만 쓸 수 있습니다: ${f}`);
  const p = at("assets/" + f);
  return fs.existsSync(p) ? fs.readFileSync(p) : null;
};

let cover = null;
const alt = data.cover?.alt || `${data.album.title} album cover`;
if (data.cover?.public !== false && data.cover?.file) {
  if (!/\.(jpe?g|png|webp)$/i.test(data.cover.file)) stop("커버는 jpg, png, webp만 됩니다.");
  const b = asset(data.cover.file);
  if (b) { cover = data.cover.file; put(cover, b); } else notes.push("커버 파일이 없어 앨범명만으로 구성했습니다.");
}
let mode = opt.background || data.background?.mode || "solid";
if (!["solid", "photo", "video"].includes(mode)) stop("background.mode는 solid, photo, video 중 하나입니다.");
let photo = null, video = null;
if (mode !== "solid") {
  const b = asset(data.background?.photo);
  if (b) { photo = data.background.photo; put(photo, b); } else { notes.push("배경 사진이 없어 단색으로 만들었습니다."); mode = "solid"; }
}
if (mode === "video") {
  const b = asset(data.background?.video);
  if (!b) notes.push("영상 파일이 없어 정지 사진만 넣었습니다.");
  else {
    if (b.length > 5 * 1024 * 1024) stop("영상이 5MB를 넘습니다.");
    video = data.background.video; put(video, b);
  }
}
put("albert-sans.woff2", fs.readFileSync(at("assets/fonts/albert-sans.woff2")));
put("font-license.txt", fs.readFileSync(at("assets/fonts/OFL.txt")));
put("styles.css", fs.readFileSync(at("src/styles.css")));
if (video) put("motion.js", fs.readFileSync(at("src/motion.js")));
const icon = asset("icon-48.png"), touch = asset("icon-180.png");
if (icon) put("favicon.png", icon);
if (touch) put("apple-touch-icon.png", touch);

let site = "";
if (data.site_url) {
  let u; try { u = new URL(data.site_url); } catch { stop("site_url이 주소 형식이 아닙니다."); }
  if (u.protocol !== "https:" || /(^|\.)example\./.test(u.hostname)) stop("site_url은 실제 https 주소여야 합니다.");
  site = u.origin + "/";
}
const share = site && asset("share.jpg");
if (share) put("share.jpg", share);
if (!site) notes.push("site_url이 비어 있어 공유 이미지와 대표 주소 태그를 넣지 않았습니다.");

// ---------- html ----------
const version = /^[0-9a-f]{7,40}$/.test(process.env.SITE_VERSION || "") ? process.env.SITE_VERSION : "";
const title = `${data.artist} · ${data.album.title}`;
const names = music.map(m => m.name);
const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0] || "";
const desc = `Listen to ${data.album.title} by ${data.artist}${list ? " on " + list : ""}.`;
const meta = [
  `<meta property="og:type" content="website">`,
  `<meta property="og:title" content="${esc(title)}">`,
  `<meta property="og:description" content="${esc(desc)}">`,
  `<meta property="og:site_name" content="${esc(data.artist)}">`,
];
if (site) meta.push(`<link rel="canonical" href="${esc(site)}">`, `<meta property="og:url" content="${esc(site)}">`);
if (share) meta.push(
  `<meta property="og:image" content="${esc(site)}share.jpg">`,
  `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
  `<meta property="og:image:alt" content="${esc(alt)}">`, `<meta name="twitter:card" content="summary_large_image">`);

// Platform marks: official shapes in plain white, drawn inline so nothing extra loads.
const MARKS = {
  "Spotify": ["spotify", "0 0 24 24", 26, 26],
  "Apple Music": ["applemusic", "0 0 24 24", 26, 26],
  "YouTube": ["youtube", "0 3.5 24 17", 30, 21.25],
  "SoundCloud": ["soundcloud", "0 6.6 24 10.8", 32, 14.4],
  "Instagram": ["instagram", "0 0 24 24", 29, 29],
  "TikTok": ["tiktok", "0 0 24 24", 29, 29],
  "Contact": ["mail", "0 0 24 24", 29, 29],
};
function mark(name) {
  const m = MARKS[name], src = m && data.icons !== false && asset("icons/" + m[0] + ".svg");
  if (!src) return "";
  const shape = (String(src).match(/<path [^>]*\/>|<path [^>]*><\/path>/g) || []).join("");
  return `<span class="mark" aria-hidden="true"><svg viewBox="${m[1]}" width="${m[2]}" height="${m[3]}" focusable="false">${shape}</svg></span>`;
}

const row = m => m.kind === "album"
  ? `<li><a href="${esc(m.url)}" aria-label="${esc(`${m.name}: play ${data.album.title}`)}">${mark(m.name)}<span class="label">${esc(m.name)}</span></a></li>`
  : `<li><a href="${esc(m.url)}">${mark(m.name)}<span class="label">${esc(m.name)} <small>Artist profile</small></span></a></li>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; media-src 'self'; font-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#090E13">
<meta name="format-detection" content="telephone=no">
${version ? `<meta name="version" content="${version}">\n` : ""}${meta.join("\n")}
${icon ? `<link rel="icon" type="image/png" href="favicon.png">\n` : ""}${touch ? `<link rel="apple-touch-icon" href="apple-touch-icon.png">\n` : ""}<link rel="preload" href="albert-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="styles.css">
${video ? `<script src="motion.js" defer></script>\n` : ""}</head>
<body>
${photo ? `<div class="scene" aria-hidden="true"${video ? ` data-video="${esc(video)}" data-poster="${esc(photo)}"` : ""}><img src="${esc(photo)}" alt=""></div>\n` : ""}<div class="page">
<header><h1 class="name">${esc(data.artist)}</h1></header>
<main class="release">
${cover ? `<img class="cover" src="${esc(cover)}" width="552" height="552" alt="${esc(alt)}">\n` : ""}<h2 class="title">${esc(data.album.title)}</h2>
${music.length ? `<ul class="listen">\n${music.map(row).join("\n")}\n</ul>\n` : ""}${more.length ? `<h3 class="more-title">More releases</h3>\n<ul class="more">\n${more.map(r => `<li><a href="${esc(r.url)}"><span class="label">${esc(r.name)}</span> <small>${esc(r.service)}</small></a></li>`).join("\n")}\n</ul>\n` : ""}</main>
<footer>
${social.length ? `<ul class="social">\n${social.map(s => `<li><a href="${esc(s.url)}">${mark(s.name)}<span class="label">${esc(s.name)}</span></a></li>`).join("\n")}\n</ul>\n` : ""}</footer>
${video ? `<button class="motion waiting" type="button">Pause motion</button>\n` : ""}</div>
</body>
</html>
`;
put("index.html", html);
// ---------- write ----------
const allowed = /\.(html|css|js|jpe?g|png|webp|mp4|woff2|txt)$/i;
for (const [n, b] of files) {
  if (!allowed.test(n)) stop(`공개하면 안 되는 형식입니다: ${n}`);
  if (b.length > 25 * 1024 * 1024) stop(`25MiB를 넘습니다: ${n}`);
}
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const [n, b] of files) fs.writeFileSync(path.join(out, n), b);
fs.writeFileSync(zipPath, zip(files));

if (mode !== "solid" && data.background?.rights_note) notes.push("배경 소재: " + data.background.rights_note);
const kb = n => (n / 1024).toFixed(0).padStart(5) + " KB";
let first = 0, total = 0;
console.log(`\n배경: ${mode}\n`);
for (const [n, b] of [...files].sort()) {
  total += b.length;
  if (!/\.mp4$|license|apple-touch|share/.test(n)) first += b.length;
  console.log(kb(b.length), n);
}
console.log(`\n첫 로딩(영상 제외): ${kb(first).trim()}${first > 1024 * 1024 ? "  <- 1MB 초과!" : ""}   전체: ${kb(total).trim()}`);
console.log("\n보이는 링크");
for (const m of music) console.log(`  ${m.name} [${m.kind}] ${m.url}`);
for (const r of more) console.log(`  + ${r.name} [${r.service}] ${r.url}`);
for (const s of social) console.log(`  ${s.name} ${s.url}`);
if (hidden.length) { console.log("\n숨긴 항목"); for (const [n, w] of hidden) console.log(`  ${n}: ${w}`); }
if (notes.length) { console.log("\n확인할 것"); for (const n of notes) console.log("  " + n); }
console.log(`\n완료: ${path.relative(root, zipPath)}`);

function zip(map) {
  const parts = [], dir = []; let pos = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const [name, body] of map) {
    const n = Buffer.from(name), c = zlib.deflateRawSync(body, { level: 9 }), crc = crc32(body);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4);
    h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8); h.writeUInt32LE(crc, 10);
    h.writeUInt32LE(c.length, 14); h.writeUInt32LE(body.length, 18); h.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), h, n, c]);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(pos, 10);
    dir.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), h, tail, n]));
    parts.push(local); pos += local.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(18);
  e.writeUInt16LE(map.size, 4); e.writeUInt16LE(map.size, 6);
  e.writeUInt32LE(d.length, 8); e.writeUInt32LE(pos, 12);
  return Buffer.concat([...parts, d, Buffer.from("PK\x05\x06", "latin1"), e]);
}
function crc32(b) {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  return ~c >>> 0;
}
