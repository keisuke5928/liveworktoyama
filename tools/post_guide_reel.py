#!/usr/bin/env python3
"""Post a guide reel (made by tools/make_guide_reel.mjs) to the Facebook Page and Instagram.

  python3 tools/post_guide_reel.py --stage <slug>   # copy _reels/guide-<slug>.mp4 to static/reels/ (then build, commit, merge)
  python3 tools/post_guide_reel.py <slug>           # once live: post to Facebook (video) and Instagram (reel),
                                                    # record in content/social/*.json and remove the staged video
Facebook first, then Instagram, as for news. Tokens are added by the network proxy (never stored here).
"""
import json
import shutil
import sys
import time
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import post_instagram as ig  # noqa: E402

ROOT = ig.ROOT
FB_LOG = ROOT / "content/social/facebook.json"


def log_set(path, key, val):
    d = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    d[key] = val
    path.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    rid = f"guide-{args[0]}"
    src, txt = ig.REELS / f"{rid}.mp4", ig.REELS / f"{rid}.txt"
    staged = ig.STAGE / f"{rid}.mp4"
    if "--stage" in sys.argv:
        ig.STAGE.mkdir(parents=True, exist_ok=True)
        shutil.copy(src, staged)
        print(f"staged {staged.relative_to(ROOT)}")
        return 0
    url = f"{ig.SITE}/reels/{staged.name}"
    if not ig.live(url, staged.stat().st_size):
        raise SystemExit(f"not live yet: {url}")
    caption = txt.read_text(encoding="utf-8").strip()
    fb = json.loads(FB_LOG.read_text(encoding="utf-8")) if FB_LOG.exists() else {}
    if rid not in fb:
        title = caption.split("\n", 1)[0]
        res = ig.call("me/videos", {"file_url": url, "description": caption, "title": title[:250]})
        log_set(FB_LOG, rid, res.get("id"))
        print(f"facebook: {res.get('id')}")
    if rid not in ig.load_log():
        c = ig.call(f"{ig.IG_USER}/media", {"media_type": "REELS", "video_url": url, "caption": caption, "share_to_feed": "true"})
        for _ in range(60):
            st = ig.call(f"{c['id']}?fields=status_code")
            if st.get("status_code") == "FINISHED":
                break
            if st.get("status_code") in ("ERROR", "EXPIRED"):
                raise SystemExit(f"Instagram could not process the video: {st}")
            time.sleep(10)
        res = ig.call(f"{ig.IG_USER}/media_publish", {"creation_id": c["id"]})
        log_set(ig.LOG, rid, res.get("id"))
        link = ig.call(f"{res.get('id')}?fields=permalink").get("permalink")
        print(f"instagram: {res.get('id')} {link}")
    staged.unlink()
    print(f"removed {staged.relative_to(ROOT)} (commit the removal)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
