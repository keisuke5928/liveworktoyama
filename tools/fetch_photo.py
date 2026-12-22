#!/usr/bin/env python3
"""Find and save free photos (Wikimedia Commons) for articles and guides, with credits.

  python3 tools/fetch_photo.py search "Kansui Park Toyama"            # list candidates with license and author
  python3 tools/fetch_photo.py get "File:Some photo.jpg" kansui-park   # save static/img/photos/kansui-park.jpg
  python3 tools/fetch_photo.py auto 2026-12-16-some-article            # pick a new, never-used photo for an article
  python3 tools/fetch_photo.py auto 2026-12-16-some-article --skip      # the picked photo was not suitable: pick another

  python3 tools/fetch_photo.py own <image file> <article id> --drive-id <id> --alt-en ... --alt-ja ... (and easy, vi, id)
                                                                        # use an owner photo from the Drive stock folder

"own" (2026-12-17 owner: "make a Drive folder for stock photos and pick a fitting one from there when posting"):
the owner's own photo, downloaded from the Drive folder "LWT 写真ストック" (folder id in content/site.json
"photo_stock_drive_folder"). It is cropped to 1200x630 and 1080x1920, all camera data (location) is removed, it is
credited to "Live & Work Toyama" (no personal name), and its Drive id is recorded so the same photo is not used again.
Owner photos come first; "auto" (Wikimedia) is used only when the folder has no fitting, unused photo.

"auto" (2026-12-17 owner: SNS posts kept showing the same few photos; "pick a different picture from the web every
time"): for an article with no photo of its own, it searches Wikimedia Commons for a Toyama place that fits the
article (town, scene, season), takes the first landscape photo with an allowed license that no page has used before,
saves the wide (1200x630) and tall (1080x1920, for reels) versions, and writes "photo" in meta.json and photo_alt in
the 5 language files. Look at the photo before posting: no clear faces, no logo or sign as the main subject, and it
must not look like the news event itself. If it is not suitable, run it again with --skip.

Only licenses that allow commercial use are accepted: CC0, public domain, CC BY, CC BY-SA.
The photo is cropped to 1200x630 (same shape as the article cards), saved as a small JPEG
without camera data, and its author, license and source are written to content/photos.json.
build.py shows the credit under the photo. Use it in a news meta.json as "photo": "<slug>".
"""
import io
import json
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "static/img/photos"
CREDITS = ROOT / "content/photos.json"
TALL = ROOT / "content/photos/tall"
NEWS = ROOT / "content/news"
LANGS = ("en", "easy", "ja", "vi", "id")

# Toyama places to search, with the photo's alt text in 5 languages. Keys follow the news "region" (toyama = Toyama City).
PLACES = {
    "toyama": [(("Toyama city Tateyama view", ['Tateyama Mountain Range from Toyama City', 'Views of the Tateyama Mountains']), "View of Toyama City and the Tateyama mountains", "とやましと たてやま", "富山市の街と立山連峰", "Thành phố Toyama và dãy núi Tateyama", "Kota Toyama dan Pegunungan Tateyama"),
               (("Toyama Castle", ['Toyama Castle']), "Toyama Castle", "とやまじょう", "富山城", "Lâu đài Toyama", "Kastil Toyama"),
               (("Fugan Canal Kansui Park", ['Fugan Canal Kansui Park', 'Fugan Canal']), "Fugan Canal Kansui Park in Toyama City", "ふがんうんが かんすいこうえん", "富岩運河環水公園", "Công viên Kansui, thành phố Toyama", "Taman Kansui di Kota Toyama"),
               (("Iwase Toyama", ['Iwase, Toyama', 'Higashi-Iwase']), "Old street in Iwase, Toyama City", "とやまし いわせの まち", "富山市岩瀬の町並み", "Phố cổ Iwase, thành phố Toyama", "Jalan lama Iwase, Kota Toyama")],
    "takaoka": [(("Takaoka Daibutsu", ['Takaoka Great Buddha', 'Takaoka Daibutsu']), "Takaoka Great Buddha", "たかおか だいぶつ", "高岡大仏", "Tượng Phật lớn Takaoka", "Patung Buddha Besar Takaoka"),
                (("Zuiryuji Takaoka", ['Zuiryū-ji (Takaoka)', 'Zuiryuji (Takaoka)']), "Zuiryuji Temple in Takaoka", "たかおかの ずいりゅうじ", "高岡の瑞龍寺", "Chùa Zuiryuji, Takaoka", "Kuil Zuiryuji, Takaoka"),
                (("Amaharashi coast", ['Amaharashi Coast', 'Amaharashi']), "Amaharashi coast and the Tateyama mountains", "あまはらし かいがん", "雨晴海岸", "Bờ biển Amaharashi", "Pantai Amaharashi")],
    "imizu": [(("Shinminato Uchikawa", ['Uchikawa (Imizu)', 'Shinminato']), "Uchikawa canal in Shinminato, Imizu", "いみずし しんみなとの うちかわ", "射水市新湊の内川", "Kênh Uchikawa, Shinminato, Imizu", "Kanal Uchikawa, Shinminato, Imizu"),
              (("Shinminato Bridge", ['Shinminato Bridge']), "Shinminato Bridge in Imizu", "しんみなと おおはし", "新湊大橋", "Cầu Shinminato, Imizu", "Jembatan Shinminato, Imizu")],
    "himi": [(("Himi fishing port", ['Himi Fishing Port', 'Himi, Toyama']), "Fishing port in Himi", "ひみの ぎょこう", "氷見漁港", "Cảng cá Himi", "Pelabuhan ikan Himi")],
    "uozu": [(("Uozu Toyama Bay", ['Uozu, Toyama', 'Toyama Bay']), "Toyama Bay seen from Uozu", "うおづから みた とやまわん", "魚津から見た富山湾", "Vịnh Toyama nhìn từ Uozu", "Teluk Toyama dilihat dari Uozu")],
    "kurobe": [(("Kurobe Gorge", ['Kurobe Gorge']), "Kurobe Gorge", "くろべきょうこく", "黒部峡谷", "Hẻm núi Kurobe", "Ngarai Kurobe"),
               (("Unazuki Onsen", ['Unazuki Onsen']), "Unazuki Onsen in Kurobe", "うなづき おんせん", "宇奈月温泉", "Suối nước nóng Unazuki", "Pemandian air panas Unazuki")],
    "namerikawa": [(("Namerikawa", ['Namerikawa, Toyama']), "Namerikawa town and the sea", "なめりかわし", "滑川市の町並み", "Thành phố Namerikawa", "Kota Namerikawa")],
    "tonami": [(("Tonami tulip", ['Tonami Tulip Park', 'Tonami, Toyama']), "Tulip fields in Tonami", "となみの チューリップ", "砺波のチューリップ", "Cánh đồng tulip Tonami", "Ladang tulip Tonami"),
               (("Tonami scattered village", ['Tonami Plain']), "Scattered farm houses on the Tonami plain", "となみ へいやの さんきょそん", "砺波平野の散居村", "Làng tản cư trên đồng bằng Tonami", "Desa tersebar di dataran Tonami")],
    "nanto": [(("Gokayama", ['Gokayama', 'Ainokura', 'Suganuma']), "Gokayama village in Nanto", "なんとし ごかやま", "南砺市五箇山", "Làng Gokayama, Nanto", "Desa Gokayama, Nanto"),
              (("Inami Zuisenji", ['Inami, Toyama', 'Zuisen-ji (Nanto)']), "Inami town in Nanto", "なんとし いなみ", "南砺市井波", "Thị trấn Inami, Nanto", "Kota Inami, Nanto")],
    "oyabe": [(("Oyabe", ['Oyabe, Toyama']), "Oyabe City", "おやべし", "小矢部市", "Thành phố Oyabe", "Kota Oyabe")],
    "tateyama": [(("Tateyama Kurobe Alpine Route", ['Tateyama Kurobe Alpine Route', 'Murodō']), "Tateyama Kurobe Alpine Route", "たてやま くろべ アルペンルート", "立山黒部アルペンルート", "Tuyến Alpine Tateyama Kurobe", "Rute Alpine Tateyama Kurobe"),
                 (("Shomyo Falls", ['Shōmyō Falls']), "Shomyo Falls in Tateyama", "しょうみょうだき", "称名滝", "Thác Shomyo", "Air Terjun Shomyo")],
    "asahi": [(("Asahi Toyama Funakawa", ['Asahi, Toyama']), "Spring view in Asahi Town", "あさひまち", "朝日町", "Thị trấn Asahi", "Kota Asahi")],
}
SCENE = {
    "snow": [(("Toyama snow", ['Snow in Toyama Prefecture', 'Winter in Toyama Prefecture']), "Snow in Toyama", "とやまの ゆき", "富山の雪景色", "Tuyết ở Toyama", "Salju di Toyama"),
             (("Toyama tram snow", ['Toyama Chiho Railway Toyama City Tram Line']), "Toyama tram in the snow", "ゆきの なかの とやまの でんしゃ", "雪の中を走る富山の路面電車", "Tàu điện Toyama trong tuyết", "Trem Toyama di tengah salju")],
    "work": [(("Toyama Station", ['Toyama Station']), "Toyama Station", "とやまえき", "富山駅", "Ga Toyama", "Stasiun Toyama"),
             (("Toyama city street", ['Streets in Toyama, Toyama', 'Toyama, Toyama']), "A street in Toyama City", "とやましの みち", "富山市の街並み", "Đường phố thành phố Toyama", "Jalan di Kota Toyama")],
    "school": [(("Toyama city tram", ['Toyama Chiho Railway Toyama City Tram Line', 'Toyama Light Rail']), "Toyama city tram", "とやまの ろめんでんしゃ", "富山の路面電車", "Tàu điện Toyama", "Trem Kota Toyama")],
}

API = "https://commons.wikimedia.org/w/api.php"
UA = "LiveWorkToyamaBot/1.0 (https://liveworktoyama.com/about/)"  # Wikimedia asks for a descriptive User-Agent
OK = re.compile(r"^(CC0|Public domain|PD.*|CC BY(-SA)? \d(\.\d)?.*)$", re.I)


def api(**params):
    params.update(format="json")
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers={"User-Agent": UA})
    for wait in (5, 15, 45, 90, 0):  # Wikimedia rate limits busy clients (HTTP 429): wait and try again
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read().decode()
            try:
                d = json.loads(raw)
            except ValueError:  # an empty answer when Wikimedia is busy
                if not wait:
                    raise SystemExit("Wikimedia gave no answer (busy). Try again later.")
                time.sleep(wait)
                continue
            if "error" in d and "busy" in d["error"].get("code", "") and wait:
                time.sleep(wait)  # "search is too busy": wait and try again
                continue
            if "error" in d:
                raise SystemExit(f'Wikimedia API error: {d["error"].get("code")}')
            return d
        except urllib.error.HTTPError as e:
            if "robot policy" in str(e.reason):  # a refusal, not a busy signal: do not keep asking
                raise SystemExit("Wikimedia refused automated access (robot policy). Use an owner photo or the landscape pool.")
            if e.code != 429 or not wait:
                raise
            time.sleep(int(e.headers.get("Retry-After") or wait))


def clean(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html or "")).strip()


def info(titles, width=1280):  # Wikimedia asks clients to use its standard thumbnail sizes
    d = api(action="query", prop="imageinfo", titles=titles, iiprop="url|extmetadata|size|mime", iiurlwidth=width)
    out = []
    for p in d["query"]["pages"].values():
        if "imageinfo" not in p:
            continue
        ii = p["imageinfo"][0]
        m = ii.get("extmetadata", {})
        out.append({
            "file": p["title"],
            "license": m.get("LicenseShortName", {}).get("value", ""),
            "license_url": m.get("LicenseUrl", {}).get("value", ""),
            "author": clean(m.get("Artist", {}).get("value", "")) or "Unknown",
            "date": clean(m.get("DateTimeOriginal", {}).get("value", ""))[:10],
            "desc": clean(m.get("ImageDescription", {}).get("value", ""))[:120],
            "size": f'{ii.get("width")}x{ii.get("height")}',
            "mime": ii.get("mime"),
            "thumb": ii.get("thumburl") or ii.get("url"),
            "source": ii.get("descriptionurl"),
        })
    return out


def search(q):
    d = api(action="query", list="search", srsearch=q, srnamespace=6, srlimit=30)
    titles = [x["title"] for x in d["query"]["search"] if re.search(r"\.(jpe?g|png)$", x["title"], re.I)]
    for i in range(0, len(titles), 20):
        for x in info("|".join(titles[i:i + 20])):
            ok = "OK " if OK.match(x["license"]) else "NO "
            print(f'{ok}{x["file"]} | {x["license"]} | {x["author"][:40]} | {x["size"]} | {x["date"]} | {x["desc"]}')


def get(title, slug, tall=False):
    try:
        return _get(title, slug, tall, 2560 if tall else 1280)
    except urllib.error.HTTPError as e:
        if e.code != 429 or not tall:
            raise
        print("2560px thumbnail refused (429); retrying with the standard 1920px size")
        return _get(title, slug, tall, 1920)


def _get(title, slug, tall, width):
    x = info(title, width)[0]
    if not OK.match(x["license"]):
        raise SystemExit(f'license not allowed: {x["license"]}')
    # Thumbnails are now linked on thumb.wikimedia.org; the same path works on upload.wikimedia.org (the allowed host).
    url = x["thumb"].replace("://thumb.wikimedia.org/", "://upload.wikimedia.org/")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for wait in ((10, 30, 90, 0) if width != 2560 else (10, 0)):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                im = Image.open(io.BytesIO(r.read()))
            break
        except urllib.error.HTTPError as e:
            if "robot policy" in str(e.reason):  # a refusal, not a busy signal: do not keep asking
                raise SystemExit("Wikimedia refused automated access (robot policy). Use an owner photo or the landscape pool.")
            if e.code != 429 or not wait:
                raise
            time.sleep(wait)
    im = ImageOps.exif_transpose(im).convert("RGB")
    full = im
    im = ImageOps.fit(im, (1200, 630), Image.LANCZOS, centering=(0.5, 0.5))
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / f"{slug}.jpg"
    im.save(f, "JPEG", quality=78, optimize=True, progressive=True)  # no EXIF is written
    credits = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {}
    credits[slug] = {"src": f"/img/photos/{slug}.jpg", "file": x["file"], "author": x["author"], "license": x["license"],
                     "license_url": x["license_url"], "source": x["source"], "site": "Wikimedia Commons"}
    if tall:
        TALL.mkdir(parents=True, exist_ok=True)
        tf = TALL / f"{slug}.jpg"
        ImageOps.fit(full, (1080, 1920), Image.LANCZOS, centering=(0.5, 0.5)).save(tf, "JPEG", quality=80, optimize=True, progressive=True)
        credits[slug]["tall"] = str(tf.relative_to(ROOT))
    CREDITS.write_text(json.dumps(credits, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f'saved {f.relative_to(ROOT)} ({f.stat().st_size // 1024} KB) | {x["license"]} | {x["author"]}')


SKIP_WORDS = re.compile(r"portrait|people|person|man|woman|girl|boy|child|crowd|festival|logo|sign|map|diagram|poster|"
                        r"menu|food|dish|interior|museum exhibit|train interior|selfie|wedding|accident|fire|"
                        r"人|祭|看板|地図", re.I)


def used_files():
    credits = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {}
    return credits, {c.get("file") for c in credits.values()}


def _keep(x, used):
    try:
        w, h = (int(v) for v in x["size"].split("x"))
    except ValueError:
        return False
    return (OK.match(x["license"]) and x["file"] not in used and w >= 1600 and w >= h * 1.2
            and (x.get("mime") or "").endswith("jpeg") and not SKIP_WORDS.search(x["file"] + " " + x["desc"]))


def from_category(cat, used):
    """Files in a Commons category, with their license and size, in one request (lighter than full-text search)."""
    d = api(action="query", generator="categorymembers", gcmtitle="Category:" + cat, gcmtype="file", gcmlimit=50,
            prop="imageinfo", iiprop="url|extmetadata|size|mime", iiurlwidth=1280)
    out = []
    for p in (d.get("query") or {}).get("pages", {}).values():
        if "imageinfo" not in p:
            continue
        ii, m = p["imageinfo"][0], p["imageinfo"][0].get("extmetadata", {})
        x = {"file": p["title"], "license": m.get("LicenseShortName", {}).get("value", ""),
             "desc": clean(m.get("ImageDescription", {}).get("value", ""))[:120],
             "size": f'{ii.get("width")}x{ii.get("height")}', "mime": ii.get("mime")}
        if _keep(x, used):
            out.append(x)
    return out


def candidates(place, used):
    """place = (search words, [Commons categories]). Categories first; text search only when they give nothing."""
    q, cats = place
    out = []
    for cat in cats:
        out += from_category(cat, used)
        if out:
            return out
        time.sleep(1)
    d = api(action="query", list="search", srsearch=q + " filetype:bitmap", srnamespace=6, srlimit=40)
    titles = [x["title"] for x in d["query"]["search"] if re.search(r"\.jpe?g$", x["title"], re.I)]
    for i in range(0, len(titles), 20):
        out += [x for x in info("|".join(titles[i:i + 20])) if _keep(x, used)]
    return out


def auto(news_id, skip=False):
    meta_f = NEWS / news_id / "meta.json"
    meta = json.loads(meta_f.read_text(encoding="utf-8"))
    credits, used = used_files()
    if meta.get("photo") and not skip:
        others = [m.parent.name for m in NEWS.glob("*/meta.json") if m.parent.name != news_id
                  and json.loads(m.read_text(encoding="utf-8")).get("photo") == meta["photo"]]
        if not others:
            print(f'{news_id} already has its own photo: {meta["photo"]}')
            return
    if skip and meta.get("photo"):
        used.add(credits.get(meta["photo"], {}).get("file"))
    # Places: the article's towns first, then its scene, then all of Toyama, in an order that changes with the article.
    region = {"toyama_city": "toyama"}.get(meta.get("region"), meta.get("region"))
    towns = [region] if region in PLACES and meta.get("region") != "toyama" else []
    rnd = random.Random(news_id)
    rest = [p for k, v in PLACES.items() if k not in towns for p in v]
    rnd.shuffle(rest)
    plan = [p for tw in towns for p in PLACES[tw]] + SCENE.get(meta.get("scene"), []) + rest
    for q, *alts in plan:
        found = candidates(q, used | set(meta.get("photo_rejected", [])))
        q = q[0]
        if found:
            x = found[0]
            slug = f"auto-{news_id[:10]}-{re.sub(r'[^a-z0-9]+', '-', q.lower()).strip('-')}"[:60]
            get(x["file"], slug, tall=True)
            if skip and meta.get("photo"):
                old = credits.get(meta["photo"], {}).get("file")
                if old:
                    meta.setdefault("photo_rejected", []).append(old)
            meta["photo"] = slug
            # Edit the file as text so the rest of meta.json keeps its layout.
            text = meta_f.read_text(encoding="utf-8")
            if re.search(r'"photo"\s*:', text):
                text = re.sub(r'"photo"\s*:\s*"[^"]*"', f'"photo": "{slug}"', text, count=1)
            else:
                text = text.replace("{", f'{{\n  "photo": "{slug}",', 1)
            if meta.get("photo_rejected"):
                text = re.sub(r'\n\s*"photo_rejected"\s*:\s*\[[^\]]*\],?', "", text)
                text = text.replace(f'"photo": "{slug}",', f'"photo": "{slug}",\n  "photo_rejected": {json.dumps(meta["photo_rejected"], ensure_ascii=False)},', 1)
            json.loads(text)
            meta_f.write_text(text, encoding="utf-8")
            for lang, alt in zip(LANGS, alts):
                f = NEWS / news_id / f"{lang}.md"
                if not f.exists():
                    continue
                text = f.read_text(encoding="utf-8")
                head, sep, body = text.partition("\n---\n")
                head = "\n".join(l for l in head.splitlines() if not l.startswith("photo_alt:"))
                f.write_text(f"{head}\nphoto_alt: {alt}{sep}{body}", encoding="utf-8")
            print(f'{news_id}: photo "{slug}" from "{q}" | {x["file"]} | {x["desc"][:80]}')
            print(f"look at static/img/photos/{slug}.jpg before posting; if not suitable: fetch_photo.py auto {news_id} --skip")
            return
        time.sleep(1)
    raise SystemExit(f"{news_id}: no new photo found")


def used_drive_ids():
    credits = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {}
    return {c.get("drive_id") for c in credits.values() if c.get("drive_id")}


def set_article_photo(news_id, slug, alts):
    meta_f = NEWS / news_id / "meta.json"
    text = meta_f.read_text(encoding="utf-8")
    if re.search(r'"photo"\s*:', text):
        text = re.sub(r'"photo"\s*:\s*"[^"]*"', f'"photo": "{slug}"', text, count=1)
    else:
        text = text.replace("{", f'{{\n  "photo": "{slug}",', 1)
    json.loads(text)
    meta_f.write_text(text, encoding="utf-8")
    for lang, alt in alts.items():
        f = NEWS / news_id / f"{lang}.md"
        if not f.exists() or not alt:
            continue
        head, sep, body = f.read_text(encoding="utf-8").partition("\n---\n")
        head = "\n".join(l for l in head.splitlines() if not l.startswith("photo_alt:"))
        f.write_text(f"{head}\nphoto_alt: {alt}{sep}{body}", encoding="utf-8")


def own(path, news_id, drive_id, alts):
    if drive_id in used_drive_ids():
        raise SystemExit(f"this Drive photo was already used: {drive_id}")
    im = Image.open(path)
    im = ImageOps.exif_transpose(im).convert("RGB")  # new image without EXIF/GPS
    slug = f"own-{news_id[:10]}-{drive_id[-8:].lower()}"
    OUT.mkdir(parents=True, exist_ok=True)
    TALL.mkdir(parents=True, exist_ok=True)
    wide, tall = OUT / f"{slug}.jpg", TALL / f"{slug}.jpg"
    ImageOps.fit(im, (1200, 630), Image.LANCZOS).save(wide, "JPEG", quality=80, optimize=True, progressive=True)
    ImageOps.fit(im, (1080, 1920), Image.LANCZOS).save(tall, "JPEG", quality=82, optimize=True, progressive=True)
    credits = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {}
    credits[slug] = {"src": f"/img/photos/{slug}.jpg", "own": True, "author": "Live & Work Toyama",
                     "tall": str(tall.relative_to(ROOT)), "drive_id": drive_id}
    CREDITS.write_text(json.dumps(credits, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    set_article_photo(news_id, slug, alts)
    print(f"{news_id}: own photo {slug} ({wide.stat().st_size // 1024} KB, no camera data)")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "search":
        search(" ".join(sys.argv[2:]))
    elif len(sys.argv) >= 4 and sys.argv[1] == "own":
        a = sys.argv
        opt = lambda k: a[a.index(k) + 1] if k in a else ""
        if not opt("--drive-id"):
            raise SystemExit("--drive-id is required")
        own(a[2], a[3], opt("--drive-id"), {l: opt("--alt-" + l) for l in LANGS})
    elif len(sys.argv) >= 3 and sys.argv[1] == "auto":
        auto(sys.argv[2], skip="--skip" in sys.argv)
    elif len(sys.argv) == 4 and sys.argv[1] == "get":
        get(sys.argv[2], sys.argv[3])
    else:
        print(__doc__)
