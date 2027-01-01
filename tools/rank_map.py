#!/usr/bin/env python3
"""World map for the ranking reels (tools/rank_reel.mjs): NASA Blue Marble pictures and country shapes, $0.
usage: python3 tools/rank_map.py <out dir> <views.json>   views: [{"name": "Nepal", "iso": "NPL", "at": [lon, lat], "s": 3}, ..] (iso, at, s are optional)
Everything is measured in Web Mercator pixels of zoom 5 (the world is 8192 wide). Borders: Natural Earth 1:10m, the version with Japan's
view of borders (public domain); simplified, and never a statement about a border. Pictures: NASA Blue Marble through NASA GIBS (public domain)."""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

UA = {"User-Agent": "Mozilla/5.0 (compatible; LiveWorkToyama/1.0; +https://liveworktoyama.com)"}
BLUE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
SHAPES = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_jpn.geojson"
W = 8192


def get(url):
    for k in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception:
            if k == 3:
                raise


def merc(lon, lat):
    lat = max(-85, min(85, lat))
    return (lon + 180) / 360 * W, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * W


def crop(x0, y0, x1, y1, z, out, q=86):
    """the part x0..x1, y0..y1 (zoom-5 pixels) of the world picture, at zoom z"""
    k = 2 ** (z - 5)
    a, b, c, d = (int(v * k) for v in (x0, y0, x1, y1))
    im = Image.new("RGB", (c - a, d - b), (10, 20, 48))
    n = 2 ** z
    todo = [(x, y) for y in range(max(0, b // 256), min(n - 1, d // 256) + 1) for x in range(max(0, a // 256), min(n - 1, c // 256) + 1)]
    with ThreadPoolExecutor(8) as ex:
        for (x, y), raw in zip(todo, ex.map(lambda p: get(BLUE.format(z=z, x=p[0], y=p[1])), todo)):
            im.paste(Image.open(io.BytesIO(raw)).convert("RGB"), (x * 256 - a, y * 256 - b))
    im.save(out, quality=q)


def thin(pts, tol):
    """Douglas-Peucker without recursion"""
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (ax, ay), (bx, by) = pts[i], pts[j]
        L = math.hypot(bx - ax, by - ay)
        best, m = 0, None
        for k in range(i + 1, j):
            px, py = pts[k]
            e = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L if L else math.hypot(px - ax, py - ay)
            if e > best:
                best, m = e, k
        if m and best > tol:
            keep.add(m); stack += [(i, m), (m, j)]
    return [pts[k] for k in sorted(keep)]


def main():
    out, views = sys.argv[1], json.load(open(sys.argv[2]))
    os.makedirs(out, exist_ok=True)
    f = os.path.join(out, "countries.geojson")
    if not os.path.exists(f):
        raw = get(SHAPES)
        open(f, "wb").write(raw)
    geo = {}
    for x in json.load(open(f))["features"]:
        for k in ("NAME", "NAME_LONG", "ADMIN", "ADM0_A3"):
            geo.setdefault(x["properties"].get(k), x["geometry"])
    if not os.path.exists(os.path.join(out, "world.jpg")):
        crop(0, 0, W, W, 4, os.path.join(out, "world.jpg"))
    res = {}
    for v in views:
        g = geo[v.get("iso") or v["name"]]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = [[merc(*p[:2]) for p in r] for q in polys for r in q[:1]]
        size = lambda r: (max(p[0] for p in r) - min(p[0] for p in r)) * (max(p[1] for p in r) - min(p[1] for p in r))
        big = max(size(r) for r in rings)
        rings = [r for r in rings if size(r) > big * 0.0002]
        main_ = [r for r in rings if size(r) > big * 0.02]
        bx = [min(p[0] for r in main_ for p in r), min(p[1] for r in main_ for p in r), max(p[0] for r in main_ for p in r), max(p[1] for r in main_ for p in r)]
        s = v.get("s") or min(860 / (bx[2] - bx[0]), 760 / (bx[3] - bx[1]), 3.2)
        cx, cy = merc(*v["at"]) if v.get("at") else ((bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2)
        o = [min(p[0] for r in rings for p in r) - 4, min(p[1] for r in rings for p in r) - 4, max(p[0] for r in rings for p in r) + 4, max(p[1] for r in rings for p in r) + 4]
        d = "".join("M" + "L".join(f"{x - o[0]:.2f} {y - o[1]:.2f}" for x, y in thin(r, 0.5 / s)) + "Z" for r in rings)
        # the sharp picture behind the country: a bit more than the screen shows (the country sits at y 930 of 1920)
        z = max(4, min(8, math.ceil(5 + math.log2(s * 0.85))))
        p = [max(0, cx - 680 / s), max(0, cy - 1070 / s), min(W, cx + 680 / s), min(W, cy + 1130 / s)]
        pic = f"{v['name'].lower().replace(' ', '-')}.jpg"
        crop(*p, z, os.path.join(out, pic))
        res[v["name"]] = {"d": d, "o": [round(x, 2) for x in o], "at": [round(cx, 2), round(cy, 2)], "s": round(s, 4), "pic": pic, "p": [round(x, 2) for x in p]}
    json.dump(res, open(os.path.join(out, "rank.json"), "w"))


if __name__ == "__main__":
    main()
