#!/usr/bin/env python3
"""Real terrain for the map reels (tools/map_reel.mjs): height, sea depth and satellite pictures, joined from open map tiles. 2026-12-30

  python3 tools/map_data.py outdir     -> wide.jpg, wide.bin (East Asia), near.jpg, near.bin (Toyama), map.json
Sources (credit is shown in the video and the caption):
  heights and sea depth: Terrain Tiles on AWS (GSI Japan, GMTED2010, ETOPO1 and others)
  wide picture: NASA Blue Marble (public domain)
  near picture: GSI Japan seamless photo (zoom 9-13: Landsat 8, courtesy of the U.S. Geological Survey)
.bin = rows x cols of int16 metres, north first. Pictures and grids are in Web Mercator, like the tiles.
"""
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

UA = "Mozilla/5.0 (compatible; LiveWorkToyama/1.0; +https://liveworktoyama.com)"
DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
BLUE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
GSI = "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg"
AREAS = {  # west, south, east, north, picture, its zoom, height zoom, grid columns
    "wide": (108, 20, 158, 60, BLUE, 7, 5, 400),
    "near": (136.55, 36.28, 138.0, 37.32, GSI, 11, 9, 640),
}


def px(lon, lat, z):
    n = 256 * 2 ** z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def mosaic(url, z, box):
    x0, y0 = px(box[0], box[3], z)
    x1, y1 = px(box[2], box[1], z)
    todo = [(x, y) for x in range(int(x0 // 256), int(x1 // 256) + 1) for y in range(int(y0 // 256), int(y1 // 256) + 1)]

    def get(t):
        req = urllib.request.Request(url.format(z=z, x=t[0], y=t[1]), headers={"User-Agent": UA})
        for k in range(4):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return t, Image.open(io.BytesIO(r.read())).convert("RGB")
            except OSError:
                if k == 3:
                    raise
    ox, oy = int(x0 // 256) * 256, int(y0 // 256) * 256
    img = Image.new("RGB", (int(x1 // 256) * 256 + 256 - ox, int(y1 // 256) * 256 + 256 - oy))
    with ThreadPoolExecutor(6) as ex:
        for (x, y), im in ex.map(get, todo):
            img.paste(im, (x * 256 - ox, y * 256 - oy))
    return img.crop((round(x0 - ox), round(y0 - oy), round(x1 - ox), round(y1 - oy)))


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    info = {}
    for name, (w, s, e, n, url, zi, zh, cols) in AREAS.items():
        box = (w, s, e, n)
        d = np.asarray(mosaic(DEM, zh, box)).astype(np.float32)
        h = d[..., 0] * 256 + d[..., 1] + d[..., 2] / 256 - 32768
        for _ in range(4):  # a few broken points in the tiles: take the middle value around them
            bad = (h > 3800) | (h < (-1300 if name == "near" else -11000))
            if not bad.any():
                break
            for y, x in zip(*np.nonzero(bad)):
                a = h[max(0, y - 4): y + 5, max(0, x - 4): x + 5]
                a = a[(a < 3800) & (a > -1300)]
                h[y, x] = np.median(a) if a.size else 0
        rows = round(cols * h.shape[0] / h.shape[1])
        hi = Image.fromarray(h)
        pic = mosaic(url, zi, box)
        if name == "near":  # paint the sea by its depth: the satellite sees only the surface
            big = np.asarray(hi.resize(pic.size, Image.BICUBIC))
            deep = np.clip(-big / 1100, 0, 1)[..., None] ** 0.6
            blue = np.array([104, 190, 226]) * (1 - deep) + np.array([9, 46, 116]) * deep
            m = Image.fromarray(((big < -1.5) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))
            a = np.asarray(m)[..., None] / 255
            land = np.clip((np.asarray(pic).astype(np.float32)) * 1.25, 0, 255)
            pic = Image.fromarray((land * (1 - a) + blue * a).astype(np.uint8))
        else:  # the NASA picture is dark: lift it
            pic = Image.fromarray((np.clip(np.asarray(pic).astype(np.float32) / 255 * 1.25, 0, 1) ** 0.72 * 255).astype(np.uint8))
        pic.thumbnail((4096, 4096))
        pic.save(out / f"{name}.jpg", quality=88)
        if name == "near":  # the same land in winter: white by height, forests still show through
            a = np.asarray(pic).astype(np.float32)
            hh = np.asarray(hi.resize(pic.size, Image.BICUBIC))
            grey = a.mean(axis=2, keepdims=True)
            cover = (np.clip(0.62 + hh / 1500, 0, 0.93) * (np.asarray(Image.fromarray(((hh > 0.5) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))) / 255))[..., None]
            Image.fromarray((a * (1 - cover) + np.clip(np.array([214, 226, 240]) + (grey - 90) * 0.35, 0, 255) * cover).astype(np.uint8)).save(out / "snow.jpg", quality=88)
        grid = np.asarray(hi.resize((cols, rows), Image.BOX)).round().astype("<i2")
        (out / f"{name}.bin").write_bytes(grid.tobytes())
        info[name] = {"box": box, "cols": cols, "rows": rows, "min": int(grid.min()), "max": int(grid.max())}
    (out / "map.json").write_text(json.dumps(info))
    print(json.dumps(info))


if __name__ == "__main__":
    main()
