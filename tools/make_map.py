"""Make the simplified Toyama town map used on the home page and town pages.

Source: 国土数値情報（行政区域データ）, Ministry of Land, Infrastructure, Transport and Tourism,
via the per-town GeoJSON in github.com/niiyz/JapanCityGeoJson. The output is a small JSON of SVG
paths (viewBox 0 0 760 600) and a pin position for each town: content/map/toyama.json.

Usage: python3 tools/make_map.py   (downloads 15 small files; run again only if borders change)
"""
import json, math, pathlib, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOWNS = {"16201": "toyama_city", "16202": "takaoka", "16204": "uozu", "16205": "himi", "16206": "namerikawa",
         "16207": "kurobe", "16208": "tonami", "16209": "oyabe", "16210": "nanto", "16211": "imizu",
         "16321": "funahashi", "16322": "kamiichi", "16323": "tateyama", "16342": "nyuzen", "16343": "asahi"}
URL = "https://raw.githubusercontent.com/niiyz/JapanCityGeoJson/master/geojson/16/{}.json"
W, H = 760, 600
PIN_SHIFT = {"toyama_city": (0, -40), "tateyama": (10, -30), "nanto": (20, -30), "himi": (-8, 14)}


def simplify(pts, eps):
    if len(pts) < 3:
        return pts
    (ax, ay), (bx, by) = pts[0], pts[-1]
    dx, dy = bx - ax, by - ay
    length = math.hypot(dx, dy) or 1e-9
    idx, best = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / length
        if d > best:
            idx, best = i, d
    if best > eps:
        return simplify(pts[:idx + 1], eps)[:-1] + simplify(pts[idx:], eps)
    return [pts[0], pts[-1]]


def main():
    polys = {}
    for code, key in TOWNS.items():
        with urllib.request.urlopen(URL.format(code), timeout=60) as r:
            data = json.load(r)
        for f in data["features"]:
            g = f["geometry"]
            polys.setdefault(key, []).extend(g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]])
    k = math.cos(math.radians(36.65))
    pts = [(x * k, y) for ps in polys.values() for p in ps for x, y in p[0]]
    minx, maxx = min(p[0] for p in pts), max(p[0] for p in pts)
    miny, maxy = min(p[1] for p in pts), max(p[1] for p in pts)
    s = min((W - 40) / (maxx - minx), (H - 40) / (maxy - miny))
    ox, oy = (W - (maxx - minx) * s) / 2, (H - (maxy - miny) * s) / 2
    proj = lambda x, y: ((x * k - minx) * s + ox, (maxy - y) * s + oy)
    out = {"source": "国土数値情報（行政区域データ）を加工", "viewBox": [W, H], "towns": {}}
    for key, ps in polys.items():
        parts, best, pin = [], 0, (0, 0)
        for p in ps:
            ring = [proj(x, y) for x, y in p[0]]
            half = len(ring) // 2
            r = simplify(ring[:half + 1], 0.8)[:-1] + simplify(ring[half:], 0.8)
            if len(r) < 4:
                continue
            parts.append("M" + " ".join(f"{x:.0f},{y:.0f}" for x, y in r) + "Z")
            area = abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])))
            if area > best:
                best, pin = area, (sum(x for x, _ in ring) / len(ring), sum(y for _, y in ring) / len(ring))
        dx, dy = PIN_SHIFT.get(key, (0, 0))
        out["towns"][key] = {"d": "".join(parts), "pin": [round(pin[0] + dx), round(pin[1] + dy)]}
    (ROOT / "content/map").mkdir(exist_ok=True)
    (ROOT / "content/map/toyama.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote content/map/toyama.json", len(out["towns"]), "towns")


if __name__ == "__main__":
    main()
