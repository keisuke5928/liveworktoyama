#!/usr/bin/env python3
"""Post news articles to Instagram (@liveworktoyama) as Reels.

Only strong topics go to Instagram (owner 2027-01-02): meta.json "ig" holds the reason in a few words, for example
"ig": "minimum wage by prefecture: big numbers, a comparison". With "ig": false the article goes to the site and Facebook only,
and --stage makes just the Facebook picture. What counts as strong: CLAUDE.md 4章6-5-0-4.

Instagram reads the video from a public URL, so posting has two steps:

  python3 tools/post_instagram.py --stage [<news-id>]   # make the reel and put it in static/reels/ (every unposted article)
                                                        # with its cover (<id>.jpg, the grid thumbnail) and the Facebook image (<id>-fb.jpg)
  (build, commit and merge to main, so the video is live at https://liveworktoyama.com/reels/<id>.mp4)
  python3 tools/post_instagram.py                       # publish every staged reel that is live, then remove it from static/reels/
  python3 tools/post_instagram.py --dry-run             # show what would happen

The token is never stored here: in the Claude cloud session the network proxy adds the Page token
to requests to graph.facebook.com. Posted reels are recorded in content/social/instagram.json.
The removal of the posted video from static/reels/ goes out with the next commit.
"""
import json
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NEWS = ROOT / "content/news"
REELS = ROOT / "_reels"
STAGE = ROOT / "static/reels"
LOG = ROOT / "content/social/instagram.json"
API = "https://graph.facebook.com/v27.0"
SITE = "https://liveworktoyama.com"
IG_USER = "17841466716525932"  # @liveworktoyama
HDR = {"Authorization": "Bearer placeholder"}  # the real token is added by the network proxy


def call(path, data=None, method="GET"):
    url = f"{API}/{path}"
    body = None
    if data is not None:
        body = urllib.parse.urlencode(data).encode()
        method = "POST"
    req = urllib.request.Request(url, data=body, headers=HDR, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Graph API error {e.code}: {e.read().decode()[:400]}")


def load_log():
    return json.loads(LOG.read_text(encoding="utf-8")) if LOG.exists() else {}


def make(news_id):
    mp4, txt = REELS / f"{news_id}.mp4", REELS / f"{news_id}.txt"
    if not (mp4.exists() and txt.exists() and (REELS / f"{news_id}-cover.jpg").exists()):
        subprocess.run(["node", str(ROOT / "tools/make_reel.mjs"), news_id], check=True)
    return mp4, txt


def strong(news_id):
    """The reason this article goes to Instagram, or "" (site and Facebook only)."""
    v = json.loads((NEWS / news_id / "meta.json").read_text(encoding="utf-8")).get("ig")
    return v.strip() if isinstance(v, str) else ""


def stage_card(news_id):
    """Facebook only: the photo card, no video."""
    subprocess.run(["node", str(ROOT / "tools/make_reel.mjs"), news_id, "--card"], check=True)
    card = REELS / f"{news_id}-fb.jpg"
    if card.exists():
        shutil.copy(card, STAGE / card.name)
        print(f"staged static/reels/{card.name} (Facebook only: not a strong topic for Instagram)")


def stage(args):
    log = load_log()
    fb = json.loads((LOG.parent / "facebook.json").read_text(encoding="utf-8"))
    ids = args or [d.name for d in sorted(NEWS.iterdir(), reverse=True)
                   if (d / "meta.json").exists() and (
                       d.name not in log and not (STAGE / f"{d.name}.mp4").exists() if strong(d.name)
                       else d.name not in fb and not (STAGE / f"{d.name}-fb.jpg").exists())]
    if not ids:
        print("nothing new to stage")
        return
    STAGE.mkdir(parents=True, exist_ok=True)
    for news_id in ids:
        if not strong(news_id):
            stage_card(news_id)
            continue
        mp4, _ = make(news_id)
        shutil.copy(mp4, STAGE / f"{news_id}.mp4")
        for src, dst in ((f"{news_id}-cover.jpg", f"{news_id}.jpg"), (f"{news_id}-fb.jpg", f"{news_id}-fb.jpg")):
            if (REELS / src).exists():
                shutil.copy(REELS / src, STAGE / dst)
        print(f"staged static/reels/{news_id}.mp4 ({mp4.stat().st_size / 1e6:.1f} MB). Build, commit and merge, then run without --stage.")


def live(url, size):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status == 200 and int(r.headers.get("Content-Length") or size) == size
    except Exception:
        return False


def publish(dry):
    log = load_log()
    staged = sorted(STAGE.glob("*.mp4")) if STAGE.exists() else []
    if not staged:
        print("no staged reels")
        return
    for f in staged:
        news_id = f.stem
        if not (NEWS / news_id).exists():
            continue  # guide reels are posted by tools/post_guide_reel.py
        if news_id in log:
            f.unlink()
            (STAGE / f"{news_id}.jpg").unlink(missing_ok=True)
            continue
        url = f"{SITE}/reels/{f.name}"
        if not live(url, f.stat().st_size):
            print(f"{news_id}: not live yet at {url} (merge to main and wait for the deploy)")
            continue
        _, txt = make(news_id)
        caption = txt.read_text(encoding="utf-8").strip()
        if dry:
            print(f"--- would post {news_id} from {url}\n{caption}\n")
            continue
        req = {"media_type": "REELS", "video_url": url, "caption": caption, "share_to_feed": "true"}
        cover = STAGE / f"{news_id}.jpg"
        if cover.exists() and live(f"{SITE}/reels/{cover.name}", cover.stat().st_size):
            req["cover_url"] = f"{SITE}/reels/{cover.name}"  # the grid thumbnail: photo and headline instead of the first frame
        c = call(f"{IG_USER}/media", req)
        cid = c["id"]
        for _ in range(60):  # Instagram downloads and processes the video
            st = call(f"{cid}?fields=status_code,status")
            if st.get("status_code") == "FINISHED":
                break
            if st.get("status_code") in ("ERROR", "EXPIRED"):
                raise SystemExit(f"{news_id}: Instagram could not process the video: {st}")
            time.sleep(10)
        else:
            raise SystemExit(f"{news_id}: processing took too long; try again later")
        res = call(f"{IG_USER}/media_publish", {"creation_id": cid})
        log[news_id] = res.get("id")
        LOG.parent.mkdir(parents=True, exist_ok=True)
        LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        f.unlink()
        cover.unlink(missing_ok=True)
        print(f"posted {news_id}: {res.get('id')} (removed static/reels/{f.name}; commit the removal)")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--stage" in sys.argv:
        stage(args)
    else:
        publish("--dry-run" in sys.argv)
    return 0


if __name__ == "__main__":
    sys.exit(main())
