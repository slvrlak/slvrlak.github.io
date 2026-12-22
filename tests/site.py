"""Opens the finished site on phone and PC screens and checks it.
   python tests/site.py http://localhost:4173            before publishing
   python tests/site.py https://slvrlak.github.io --live --version=<commit>   after publishing"""
import json, os, pathlib, subprocess, sys, time, urllib.request, io
from playwright.sync_api import sync_playwright
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent
base = sys.argv[1].rstrip("/") + "/"
live = "--live" in sys.argv
version = next((a[10:] for a in sys.argv if a.startswith("--version=")), "")
shots = R / "shots"; shots.mkdir(exist_ok=True)
fails, warns = [], []

def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name, info, flush=True)
    if not cond: fails.append(name)

def get(url):
    req = urllib.request.Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "silverlake-check"})
    with urllib.request.urlopen(req, timeout=20) as r: return r.status, r.headers.get("Content-Type", ""), r.read()

# After publishing, wait until the new version is really being served.
if version:
    seen = ""; end = time.time() + int(os.environ.get("WAIT_SECONDS", "300"))
    while time.time() < end:
        try:
            if f'name="version" content="{version}"' in get(f"{base}?v={version[:7]}-{int(time.time())}")[2].decode(): seen = version; break
        except Exception as e: print("waiting:", e, flush=True)
        time.sleep(10)
    ok("the new version is online", seen == version, version[:7])
    if not seen: sys.exit(1)

expected = json.loads(subprocess.run(["node", "--input-type=module", "-e", """
import fs from "node:fs"; const h = fs.readFileSync("public/index.html", "utf8");
const un = s => s.replace(/&quot;/g,'"').replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&");
const part = c => (h.match(new RegExp(`<ul class="${c}">([\\\\s\\\\S]*?)</ul>`))||["",""])[1];
const links = s => [...s.matchAll(/<a href="([^"]+)"[\\s\\S]*?class="label">([^<]+)/g)].map(m => [un(m[2]).trim(), un(m[1])]);
console.log(JSON.stringify({ music: links(part("listen")), more: links(part("more")), social: links(part("social")) }));
"""], cwd=R, capture_output=True, text=True, encoding="utf-8", check=True).stdout)
music, social = expected["music"], expected["social"]; more = expected["more"]; every = music + more + social
ok("at least one music link", len(music) >= 1, [m[0] for m in music])
ok("at least one link opens the album", any("/album/" in u or "list=" in u or "/sets/" in u for _, u in music))

lin = lambda c: c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4
lum = lambda p: sum(w * lin(c / 255) for w, c in zip((.2126, .7152, .0722), p))
MEASURE = """()=>{const r=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};
 return {sw:document.documentElement.scrollWidth, sh:document.documentElement.scrollHeight,
 boxes:[...document.querySelectorAll('.name,.cover,.title,.listen li,.more-title,.more li,.social li')].map(r),
 imgs:[...document.images].every(i=>i.complete&&i.naturalWidth>0), marks:document.querySelectorAll('.mark svg').length,
 font:[...document.fonts].some(f=>f.status==='loaded'),
 links:[...document.querySelectorAll('.listen a,.more a,.social a')].map(a=>[a.querySelector('.label').firstChild.textContent.trim(),a.getAttribute('href'),...r(a)])}}"""

with sync_playwright() as pw:
    engines = []
    for name in ("chromium", "webkit"):
        try:
            kw = {"executable_path": os.environ["CHROME"], "args": ["--no-sandbox"]} if name == "chromium" and os.environ.get("CHROME") else {}
            engines.append((name, getattr(pw, name).launch(**kw)))
        except Exception as e:
            if os.environ.get("CI"): raise
            print(f"SKIP {name}: not installed here")
    phone = {k: v for k, v in pw.devices["iPhone 15"].items() if k != "default_browser_type"}
    screens = [("small-phone", 320, 568, True), ("mobile", 390, 844, True), ("mobile-large", 402, 874, True), ("in-app", 390, 664, True), ("desktop", 1440, 900, False)]
    for ename, br in engines:
        for sname, w, h, mobile in screens:
            opts = {**phone, "viewport": {"width": w, "height": h}} if mobile else {"viewport": {"width": w, "height": h}}
            opts.pop("screen", None)
            cx = br.new_context(**opts); pg = cx.new_page(); errs = []
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("requestfailed", lambda r: errs.append("failed: " + r.url))
            pg.goto(base + (f"?v={version[:7]}" if version else ""), wait_until="load"); pg.evaluate("document.fonts.ready.then(()=>1)")
            m = pg.evaluate(MEASURE); B, L = m["boxes"], m["links"]; tag = f"{ename} {sname} {w}x{h}"
            over = [(i, j) for i in range(len(B)) for j in range(i) if min(B[i][2], B[j][2]) - max(B[i][0], B[j][0]) > .5 and min(B[i][3], B[j][3]) - max(B[i][1], B[j][1]) > .5]
            ok(f"{tag}: no sideways scroll, clipping or overlap", m["sw"] <= w and not over and all(b[0] >= 0 and b[2] <= w + .5 for b in B))
            ok(f"{tag}: links match content.json", [[a[0], a[1]] for a in L] == every)
            ok(f"{tag}: tap areas are 44px or more", all(a[4] - a[2] >= 44 and a[5] - a[3] >= 44 for a in L))
            ok(f"{tag}: first two music links are on the first screen", L[min(1, len(music) - 1)][5] <= h)
            ok(f"{tag}: images, font and marks loaded, no errors", m["imgs"] and m["font"] and m["marks"] in (0, len(music + social)) and not errs, errs[:3] or "")
            pg.screenshot(path=str(shots / f"{'live' if live else 'before'}-{ename}-{sname}.png"))
            if sname == "mobile":
                info = pg.evaluate("[...document.querySelectorAll('.name,.title,.listen a,.listen small,.more-title,.more a,.more small,.social a')].map(e=>{const b=e.getBoundingClientRect();return [getComputedStyle(e).color.match(/\\d+/g).slice(0,3).map(Number),b.left,b.top,b.right,b.bottom]})")
                pg.evaluate("document.querySelectorAll('.page>*').forEach(e=>e.style.opacity=0)")
                im = Image.open(io.BytesIO(pg.screenshot(scale="css"))).convert("RGB"); worst = 99
                for col, x0, y0, x1, y1 in info:
                    hi = max(lum(p) for _, p in im.crop((int(x0), int(y0), int(x1), min(h, int(y1)))).getcolors(10 ** 6))
                    worst = min(worst, (lum(col) + .05) / (hi + .05))
                ok(f"{tag}: text contrast is 4.5 or more", worst >= 4.5, round(worst, 1))
            cx.close()
        # One tap on the edge of every row must leave for the exact address.
        good = 0; web = [u for _, u in every if u.startswith("https:")]
        cx = br.new_context(**phone)
        for i, url in enumerate(web):
            pg = cx.new_page(); pg.route(lambda u: not u.startswith(base), lambda r: r.fulfill(body="arrived", content_type="text/html"))
            pg.goto(base); row = pg.locator('.listen a,.more a,.social a').nth(i); row.scroll_into_view_if_needed(); box = row.bounding_box()
            pg.touchscreen.tap(box["x"] + 3, box["y"] + box["height"] - 4)
            try: pg.wait_for_url(url, timeout=8000); good += 1
            except Exception: print("   not reached:", url, "->", pg.url)
            pg.close()
        ok(f"{ename}: one tap opens each exact address", good == len(web), f"{good}/{len(web)}"); cx.close()
        cx = br.new_context(java_script_enabled=False, viewport={"width": 390, "height": 844}); pg = cx.new_page(); pg.goto(base)
        ok(f"{ename}: links work without JavaScript", pg.locator(".listen a").count() == len(music)); cx.close()
        if ename == "chromium":
            pg = br.new_page(viewport={"width": 1440, "height": 900}); pg.goto(base); seen = []
            for _ in every:
                pg.keyboard.press("Tab"); seen.append(pg.evaluate("[document.activeElement.getAttribute('href'), getComputedStyle(document.activeElement).outlineStyle]"))
            ok("keyboard order and visible focus", seen == [[u, "solid"] for _, u in every])
    for _, br in engines: br.close()

if live:
    page = get(base)[2].decode()
    import re
    for prop in ("og:url", "og:image"):
        m = re.search(f'property="{prop}" content="([^"]+)"', page); ok(f"{prop} points to this address", bool(m) and m[1].startswith(base), m[1] if m else "")
    m = re.search(r'og:image" content="([^"]+)"', page)
    if m:
        s, t, b = get(m[1]); im = Image.open(io.BytesIO(b)); ok("share image opens at 1200x630", s == 200 and t.startswith("image/") and im.size == (1200, 630))
    # Services often block automated visits, so an unreachable address is a warning, not a reason to roll back.
    for name, url in every:
        if not url.startswith("https:"): continue
        try: s = get(url)[0]; print(f"INFO {name} answered {s}")
        except urllib.error.HTTPError as e:
            print(f"{'WARN' if e.code in (404, 410) else 'INFO'} {name} answered {e.code}")
            if e.code in (404, 410): warns.append(f"{name}: {e.code}")
        except Exception as e: print(f"INFO {name} could not be checked: {e}")

out = os.environ.get("GITHUB_STEP_SUMMARY")
if out:
    with open(out, "a", encoding="utf-8") as f:
        f.write(f"### {'공개 주소 검사' if live else '배포 전 검사'}: {'실패 ' + str(len(fails)) + '건' if fails else '통과'}\n")
        for x in fails: f.write(f"- 실패: {x}\n")
        for x in warns: f.write(f"- 확인 필요(링크가 없는 페이지로 응답): {x}\n")
print(f"\nFAILED: {', '.join(fails)}" if fails else "\nALL PASSED"); sys.exit(bool(fails))
