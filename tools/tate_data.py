#!/usr/bin/env python3
"""Fine terrain of the Tateyama mountains for "map" reels with "world": "tateyama" (tools/tate_scene.js). 2027-01-01

  python3 tools/tate_data.py outdir   -> land.jpg, land.bin (int16 metres, north first, Web Mercator), map.json
Credit: heights = Terrain Tiles (GSI Japan and others), picture = GSI Japan seamless photo.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from map_data import DEM, GSI, mosaic

BOX = (137.36, 36.33, 137.82, 36.72)
COLS = 620


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    d = np.asarray(mosaic(DEM, 12, BOX)).astype(np.float32)
    h = d[..., 0] * 256 + d[..., 1] + d[..., 2] / 256 - 32768
    h = np.clip(h, 0, 3100)
    hi = Image.fromarray(h)
    pic = mosaic(GSI, 13, BOX)
    pic = pic.resize((3072, round(3072 * pic.size[1] / pic.size[0])), Image.LANCZOS)
    a = np.asarray(pic).astype(np.float32)
    a = 255 * np.clip(a / 255 * 1.3, 0, 1) ** 0.86
    hh = np.asarray(hi.resize(pic.size, Image.BICUBIC))
    # snow on the high and gentle ground (spring and early summer look); steep walls stay rock
    gy, gx = np.gradient(hh)
    steep = np.hypot(gx, gy) / (41000 / 3072)
    rng = np.random.default_rng(3)
    n = sum(np.asarray(Image.fromarray(rng.random((s, s), dtype=np.float32)).resize(pic.size, Image.BICUBIC)) * w for s, w in ((60, .4), (260, .3), (900, .3)))
    cover = np.clip((hh - 2150 + (n - .5) * 1100 - np.clip(steep - .75, 0, 1) * 900) / 200, 0, 1)
    cover = np.asarray(Image.fromarray((cover * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)))[..., None] / 255 * .94
    a = a * (1 - cover) + np.array([238, 244, 250]) * cover
    Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(out / "land.jpg", quality=87)
    rows = round(COLS * h.shape[0] / h.shape[1])
    grid = np.asarray(hi.resize((COLS, rows), Image.LANCZOS)).clip(0, 3100).round().astype("<i2")
    (out / "land.bin").write_bytes(grid.tobytes())
    info = {"land": {"box": BOX, "cols": COLS, "rows": rows, "max": int(grid.max())}}
    (out / "map.json").write_text(json.dumps(info))
    print(json.dumps(info))


if __name__ == "__main__":
    main()
