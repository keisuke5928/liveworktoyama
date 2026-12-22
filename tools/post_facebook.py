#!/usr/bin/env python3
"""Post new news articles to the Facebook Page (https://www.facebook.com/liveworktoyama).

  python3 tools/post_facebook.py            # post every article not posted yet (no daily limit, owner 2026-11-29)
  python3 tools/post_facebook.py --dry-run  # show what would be posted
  python3 tools/post_facebook.py <news-id>  # post one article

Uses the Graph API with a Page access token. The token is never stored in this repository:
in the Claude cloud session the network proxy adds it to requests to graph.facebook.com.
Posted articles are recorded in content/social/facebook.json so nothing is posted twice.
Run only after the article is live on the site (the link preview is read from the page).
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NEWS = ROOT / "content/news"
LOG = ROOT / "content/social/facebook.json"
STAGE = ROOT / "static/reels"  # <id>-fb.jpg is put here by post_instagram.py --stage
API = "https://graph.facebook.com/v27.0"
SITE = "https://liveworktoyama.com"
UTM = "?utm_source=facebook&utm_medium=social"  # so GA4 can tell readers who came from our Facebook posts


def read_doc(path):
    raw = path.read_text(encoding="utf-8")
    head, rest = raw.split("\n---\n", 1)
    fm = {}
    for line in head.splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            fm[k.strip()] = v.strip()
    sec = {}
    for part in rest.split("\n+++ ")[1:] if not rest.startswith("+++ ") else ("\n" + rest).split("\n+++ ")[1:]:
        name, _, body = part.partition("\n")
        sec[name.strip()] = body.strip()
    fm["points"] = [l.split(". ", 1)[-1].strip() for l in sec.get("short", "").splitlines() if l.strip()]
    return fm


def guide_line(news_id, lang):
    """The first related life guide (meta.json "related") as ["📘 Guide: <title>", "<url>"], or []."""
    try:
        rel = json.loads((NEWS / news_id / "meta.json").read_text(encoding="utf-8")).get("related") or []
    except (OSError, ValueError):
        return []
    for slug in rel:
        f = ROOT / "content/guides" / slug / f"{lang}.md"
        if f.exists():
            return [f"📘 Guide: {read_doc(f)['title']}", f"{SITE}/{lang}/guides/{slug}/{UTM}"]
    return []


def message(news_id):
    d = NEWS / news_id
    en = read_doc(d / "en.md")
    other = {l: read_doc(d / f"{l}.md") for l in ("vi", "id", "easy") if (d / f"{l}.md").exists()}
    # 2026-12-23: the English link comes right after the title. Facebook hides everything after a few lines
    # behind "See more", and the link used to be at the very end.
    lines = [en["title"], f"👉 {SITE}/en/news/{news_id}/{UTM}", ""] + [f"✅ {p}" for p in en["points"][:3]] + [""]
    flags = {"vi": "🇻🇳", "id": "🇮🇩", "easy": "🇯🇵"}
    # Each language gets its own link, so readers land on the page in their language.
    for l, doc in other.items():
        lines += [f"{flags[l]} {doc['title']}", f"👉 {SITE}/{l}/news/{news_id}/{UTM}", ""]
    # 2026-12-19: point readers to the life guide that helps them act next (more visits beyond the news itself).
    g = guide_line(news_id, "en")
    if g:
        lines += g + [""]
    lines += ["👍 Follow this Page for tips about life and work in Toyama, a few times a week.", "",
              "Private information site, not a public office. For your own visa, ask immigration or a gyoseishoshi.", "",
              "#Toyama #富山 #LiveInJapan #WorkInJapan #NguoiVietTaiNhat #OrangIndonesiaDiJepang"]
    return "\n".join(lines)


def post(news_id, dry):
    msg = message(news_id)
    link = f"{SITE}/en/news/{news_id}/{UTM}"
    if dry:
        print(f"--- {news_id}\n{msg}\n")
        return None
    # A photo post (photo and headline, made with the reel) gets far more attention than a plain link preview.
    # The links stay in the text. Without a live image, fall back to a link post.
    # 2026-12-23: photo first again. As videos (12/14-12/23) each post got 0-4 views and engaged visits from
    # Facebook fell from 41 to 8 a week. The video is used only when there is no photo card.
    card = STAGE / f"{news_id}-fb.jpg"
    card_url = f"{SITE}/reels/{card.name}"
    video = STAGE / f"{news_id}.mp4"
    video_url = f"{SITE}/reels/{video.name}"
    if card.exists() and live(card_url):
        data = urllib.parse.urlencode({"url": card_url, "caption": msg}).encode()
        endpoint = f"{API}/me/photos"
    elif video.exists() and live(video_url):
        title = message(news_id).split("\n", 1)[0]
        data = urllib.parse.urlencode({"file_url": video_url, "description": msg, "title": title[:250]}).encode()
        endpoint = f"{API}/me/videos"
    else:
        data = urllib.parse.urlencode({"message": msg, "link": link}).encode()
        endpoint = f"{API}/me/feed"
    # The real token is added by the network proxy; this placeholder is replaced.
    req = urllib.request.Request(endpoint, data=data, headers={"Authorization": "Bearer placeholder"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            res = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        if not endpoint.endswith("/videos") or e.code in (401, 403):
            raise
        # The video could not be posted: fall back to the photo post so the article still goes out.
        print(f"{news_id}: video post failed ({e.code} {e.read().decode()[:200]}); posting the photo instead")
        if card.exists() and live(card_url):
            data, endpoint = urllib.parse.urlencode({"url": card_url, "caption": msg}).encode(), f"{API}/me/photos"
        else:
            data, endpoint = urllib.parse.urlencode({"message": msg, "link": link}).encode(), f"{API}/me/feed"
        req = urllib.request.Request(endpoint, data=data, headers={"Authorization": "Bearer placeholder"})
        with urllib.request.urlopen(req, timeout=60) as r:
            res = json.loads(r.read().decode())
    pid = res.get("post_id") or res.get("id")
    card.unlink(missing_ok=True)  # the removal goes out with the next commit
    print(f"posted {news_id}: {pid}" + {"photos": " (photo)", "videos": " (video)"}.get(endpoint.rsplit("/", 1)[-1], ""))
    return pid


def live(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status == 200
    except Exception:
        return False


def main():
    dry = "--dry-run" in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    log = json.loads(LOG.read_text(encoding="utf-8")) if LOG.exists() else {}
    ids = args or [d.name for d in sorted(NEWS.iterdir(), reverse=True) if (d / "meta.json").exists() and d.name not in log]
    if not ids:
        print("nothing new to post")
        return 0
    for news_id in reversed(ids):  # older first, so the newest ends up on top
        if news_id in log and not args:
            continue
        pid = post(news_id, dry)
        if pid:
            log[news_id] = pid
            LOG.parent.mkdir(parents=True, exist_ok=True)
            LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
