#!/usr/bin/env python3
"""Real photos as the moving background of a "map" reel with "film": true (owner 2027-01-02, "make it with real photos"). Free, no AI pictures.

  python3 tools/photo_bg.py <name>     after the first run of make_guide_reel.mjs wrote _reels/.bl/<name>/plan.json

content/reels/<name>.json: "map": {"photos": {"<scene>": {"file": "_reels/.photo/x.jpg", "from": [x, y, zoom], "to": [x, y, zoom]}}}
x and y (0-1) = the point of the photo in the middle of the screen, zoom 1 = the photo just fills the screen. Photos that may not be passed on
(Pakutaso, map tiles) stay in _reels/, which is not in the repository. Writes bg.mp4 and bg.json like tools/blender/film.py does.
"""
import json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

W, H, FPS, FADE = 1080, 1920, 30, 0.25
root = Path(__file__).resolve().parent.parent


def frame(img, a, b, u):
    h, w = img.shape[:2]
    u = u * u * (3 - 2 * u) * 0.5 + u * 0.5
    x, y, z = (p + (q - p) * u for p, q in zip(a, b))
    k = max(W / w, H / h) * max(z, 1.0)          # screen pixels per photo pixel
    cx = min(max(x * w, W / 2 / k), w - W / 2 / k)
    cy = min(max(y * h, H / 2 / k), h - H / 2 / k)
    m = np.float32([[k, 0, W / 2 - cx * k], [0, k, H / 2 - cy * k]])
    return cv2.warpAffine(img, m, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def main(name):
    conf = json.loads((root / f"content/reels/{name}.json").read_text("utf-8"))["map"]["photos"]
    work = root / "_reels/.bl" / name
    plan = (work / "plan.json").read_text("utf-8")
    p = json.loads(plan)
    missing = sorted({s["scene"] for s in p["shots"] if s["scene"] not in conf or not (root / conf[s["scene"]]["file"]).exists()})
    if missing:
        sys.exit(f"no photo for: {', '.join(missing)}")
    cache = {}

    def load(s):
        f = conf[s]["file"]
        if f not in cache:
            img = cv2.imread(str(root / f))
            big = max(W / img.shape[1], H / img.shape[0])
            if big < 0.55:                       # a very large photo: shrink first, or the picture flickers
                img = cv2.resize(img, None, fx=big * 1.8, fy=big * 1.8, interpolation=cv2.INTER_AREA)
            cache[f] = img
        return cache[f]

    out = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
                            "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", "-g", "15", str(work / "bg.mp4")], stdin=subprocess.PIPE)
    for i in range(int(round(p["dur"] * FPS)) + 3):
        t = min(i / FPS, p["dur"] - 1e-3)
        k = max(j for j, s in enumerate(p["shots"]) if s["t"] <= t + 1e-6)
        s = p["shots"][k]
        c = conf[s["scene"]]
        f = frame(load(s["scene"]), c["from"], c["to"], (t - s["t"]) / s["d"])
        if k and t - s["t"] < FADE:              # a short cross-fade from the photo before
            q = p["shots"][k - 1]
            f = cv2.addWeighted(f, (t - s["t"]) / FADE, frame(load(q["scene"]), conf[q["scene"]]["from"], conf[q["scene"]]["to"], 1), 1 - (t - s["t"]) / FADE, 0)
        out.stdin.write(f.tobytes())
    out.stdin.close()
    if out.wait():
        sys.exit("ffmpeg failed")
    (work / "bg.json").write_text(plan, "utf-8")


if __name__ == "__main__":
    main(sys.argv[1])
