"""Build rules: bad or missing settings must never reach the public site."""
import json, os, pathlib, shutil, subprocess, sys
R = pathlib.Path(__file__).resolve().parent.parent
T = R / ".tmp-test"
fails = []

def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name, info)
    if not cond: fails.append(name)

def build(name, content=None, *extra):
    args = ["node", str(R / "build.mjs"), f"--out=.tmp-test/{name}", f"--zip=.tmp-test/{name}.zip", *extra]
    if content is not None:
        (T / f"{name}.json").write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
        args.append(f"--content=.tmp-test/{name}.json")
    r = subprocess.run(args, capture_output=True, text=True, encoding="utf-8")
    page = T / name / "index.html"
    return r, page.read_text(encoding="utf-8") if page.exists() else ""

# A fixed sample, so editing content.json never changes what these rules are tested with.
SAMPLE = {
    "site_url": "", "artist": "A", "album": {"title": "T"}, "cover": {"file": "cover.jpg", "alt": "x"},
    "music": [
        {"platform": "Spotify", "album_url": "https://open.spotify.com/album/abc", "artist_url": "https://open.spotify.com/artist/abc"},
        {"platform": "Apple Music", "album_url": "https://music.apple.com/us/album/t/1", "artist_url": "https://music.apple.com/us/artist/a/1"},
        {"platform": "SoundCloud", "use": "artist", "artist_url": "https://soundcloud.com/abc"}],
    "social": [{"label": "Instagram", "url": "https://www.instagram.com/abc/"}, {"label": "Contact", "url": "mailto:a@b.co"}],
}
copy = lambda: json.loads(json.dumps(SAMPLE))

shutil.rmtree(T, ignore_errors=True); T.mkdir()
try:
    r, h = build("base", copy()); ok("sample builds", r.returncode == 0 and h.count("<li>") == 5, r.stderr)
    ok("no address, no share-image tag", "og:image" not in h and "canonical" not in h)
    c = copy(); c["site_url"] = "https://slvrlak.github.io"; r, h = build("meta", c)
    ok("share-image tag uses the set address", 'content="https://slvrlak.github.io/share.jpg"' in h)
    c = copy(); c["music"][1].update(album_url="", artist_url=""); r, h = build("empty", c)
    ok("empty link: only that row goes", ">Apple Music<" not in h and h.count("<li>") == 4 and "Apple Music: " in r.stdout)
    c = copy(); c["music"][0]["public"] = False; r, h = build("hide", c); ok("public:false hides the row", ">Spotify<" not in h)
    c = copy(); c["music"][0].update(album_url="#", artist_url="https://open.spotify.com/"); c["music"][1].update(album_url="http://music.apple.com/us/album/x/1", artist_url="https://example.com/artist/1"); c["social"][1]["url"] = "javascript:alert(1)"
    r, h = build("bad", c); ok("#, home page, http, other site, javascript: are refused", h.count("<li>") == 2 and "example.com" not in h and "javascript:" not in h)
    c = copy(); c["music"][0]["use"] = "artist"; r, h = build("order", c); ok("album links sit above profile links", h.index(">Apple Music<") < h.index(">Spotify"))
    c = copy(); c["album"]["title"] = 'A & <b>"B"</b>'; r, h = build("esc", c); ok("special characters are escaped", "<b>" not in h and "&lt;b&gt;" in h)
    c = copy(); c["cover"]["file"] = "none.jpg"; r, h = build("nocover", c); ok("missing cover still builds", r.returncode == 0 and 'class="cover"' not in h)
    r, h = build("nomore", copy()); ok("no other releases, no extra section", "More releases" not in h)
    c = copy(); c["more_releases"] = [{"title": "One", "url": "https://open.spotify.com/track/abc?si=x"}, {"title": "Two", "url": "https://soundcloud.com/a/sets/two"}, {"title": "Bad", "url": "https://example.com/album/1"}, {"title": "Profile", "url": "https://soundcloud.com/a"}, {"title": "Off", "url": "https://soundcloud.com/a/off", "public": False}]
    r, h = build("more", c); ok("other releases: good ones listed, wrong ones refused", h.count("<li>") == 7 and 'track/abc"' in h and ">Bad<" not in h and ">Profile<" not in h and ">Off<" not in h)
    r, h = build("broken", '{"artist": "A",'); ok("broken content.json stops the build", r.returncode == 1 and not h)
    c = copy(); del c["album"]; r, h = build("noalbum", c); ok("missing album title stops the build", r.returncode == 1)
    for a in ("--out=src", "--out=assets", "--out=.", "--zip=content.json"):
        r = subprocess.run(["node", str(R / "build.mjs"), a], capture_output=True)
        ok(f"build refuses {a}", r.returncode == 1 and (R / "src/styles.css").exists() and (R / "content.json").stat().st_size > 100)
finally:
    shutil.rmtree(T, ignore_errors=True)
print(f"\nFAILED: {', '.join(fails)}" if fails else "\nALL PASSED"); sys.exit(bool(fails))
