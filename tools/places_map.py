#!/usr/bin/env python3
"""Flat satellite map and town outlines for the "places" reels (tools/places_reel.mjs). 2026-12-31

  python3 tools/places_map.py outdir   -> places.jpg, places.json {w, h, towns: {name: {d: svg path, c: [x, y], box: [x0, y0, x1, y1]}}}
Sources (credit is shown in the video): GSI Japan seamless photo (Landsat 8), MLIT National Land Numerical Information (administrative areas, 2024).
"""
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from map_data import DEM, GSI, UA, mosaic, px  # noqa: E402

AROUND = (133.9, 34.0, 140.6, 39.6)
BOX, Z = (136.35, 35.95, 138.15, 37.5), 11
N03 = "https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2024/N03-20240101_16_GML.zip"


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    pic = np.asarray(mosaic(GSI, Z, BOX)).astype(np.float32)
    d = np.asarray(mosaic(DEM, 9, BOX)).astype(np.float32)
    h = Image.fromarray(d[..., 0] * 256 + d[..., 1] + d[..., 2] / 256 - 32768).resize(pic.shape[1::-1], Image.BICUBIC)
    sea = np.clip(-np.asarray(h) / 2, 0, 1)[..., None]
    pic = np.clip(pic * 1.15, 0, 255) * (1 - sea) + np.array([10, 38, 74]) * sea
    Image.fromarray(pic.astype(np.uint8)).save(out / "places.jpg", quality=88)
    wide = mosaic(GSI, 9, AROUND)  # the land around Toyama, for the 3D map reels with towns; the sea is painted like tools/map_data.py
    d = np.asarray(mosaic(DEM, 7, AROUND)).astype(np.float32)
    big = np.asarray(Image.fromarray(d[..., 0] * 256 + d[..., 1] + d[..., 2] / 256 - 32768).resize(wide.size, Image.BICUBIC))
    deep = np.clip(-big / 1100, 0, 1)[..., None] ** 0.6
    sea = (big < -1.5)[..., None]
    far = np.where(sea, np.array([104, 190, 226]) * (1 - deep) + np.array([9, 46, 116]) * deep, np.asarray(wide).astype(np.float32) * 1.25)
    Image.fromarray(np.clip(far, 0, 255).astype(np.uint8)).save(out / "around.jpg", quality=86)
    x0, y0 = px(BOX[0], BOX[3], Z)
    req = urllib.request.Request(N03, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    geo = json.loads(z.read(next(n for n in z.namelist() if n.endswith(".geojson"))))
    towns = {}
    for f in geo["features"]:
        name, g = f["properties"]["N03_004"], f["geometry"]
        for poly in [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]:
            p = np.array([[a - b for a, b in zip(px(lon, lat, Z), (x0, y0))] for lon, lat, *_ in poly[0]])
            if np.ptp(p, 0).max() < 6:  # rocks in the sea
                continue
            keep = [p[0]]
            for q in p[1:]:
                if np.abs(q - keep[-1]).max() > 1.1:
                    keep.append(q)
            towns.setdefault(name, []).append(np.array(keep))
    info = {"w": pic.shape[1], "h": pic.shape[0], "towns": {}}
    for name, ps in towns.items():
        big = max(ps, key=len)
        a = np.vstack(ps)
        info["towns"][name] = {
            "d": "".join("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in p) + "Z" for p in ps),
            "c": [round(float(v), 1) for v in (big.min(0) + big.max(0)) / 2],
            "box": [round(float(v), 1) for v in (*a.min(0), *a.max(0))]}
    (out / "places.json").write_text(json.dumps(info, ensure_ascii=False))
    print(pic.shape, {k: v["box"] for k, v in info["towns"].items()})


if __name__ == "__main__":
    main()
