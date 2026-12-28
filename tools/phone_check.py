#!/usr/bin/env python3
"""Compare the phone numbers in guides, help pages and columns with the official pages they link to. 2026-12-23

A number is "found" when it is on at least one page or PDF linked anywhere on the site. The rest are
printed for a person to look at (they may be right: some official pages show numbers in pictures).
  python3 tools/phone_check.py           print the numbers to look at (under 1 minute)
  python3 tools/phone_check.py --save    also write docs/metrics/phones.json (GitHub Actions, every Monday)
Needs pdftotext (poppler-utils) for PDFs. Put pages that are not linked on the site in EXTRA, and
numbers a person has checked in another way in CHECKED with the date and the place.
"""
import concurrent.futures as cf
import datetime
import json
import re
import subprocess
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [*ROOT.glob("content/guides/*/*.md"), *ROOT.glob("content/help/*.json"), *ROOT.glob("content/business-column/*.html"),
         *ROOT.glob("content/pages*/*.html"), *ROOT.glob("content/students*/*.md")]
NUM = re.compile(r"(?<![\d-])0\d{1,4}-\d{1,4}-\d{3,4}(?![\d-])")
URL = re.compile(r"https?://[^\s\"'<>)\]]+")
EXTRA = {
    "https://www.otit.go.jp/about/office/",
    "https://www.otit.go.jp/upload/docs/9ed29e4c92cc14fd3f8796de0a04b93a442f7d4a.pdf",  # OTIT phone lines by language
}
CHECKED = {
    "03-3441-4201": "2026-12-28 kemlu.go.id/tokyo (page needs a browser): Embassy of Indonesia",
    "050-3369-6616": "2026-12-28 MLIT road list 2026 (mlit.go.jp road_db/pdf/2026/15-6.pdf): JARTIC Toyama",
    "0120-922-229": "2026-12-28 NEXCO Central page c-nexco.co.jp/topics/2640.html",
    "076-444-4099": "2026-12-23 Toyama Prefecture leaflet (same line as #7119)",
}
UA = {"User-Agent": "Mozilla/5.0 (compatible; phone check for a public information site)"}


def norm(s):
    s = unicodedata.normalize("NFKC", s)
    s = re.sub(r"[‐‑‒–—―−ー]", "-", s)
    s = re.sub(r"(?<=\d)\s*[-.]\s*(?=\d)", "-", s)
    s = re.sub(r"\((0\d{1,4})\)\s*(\d{1,4})-(\d{3,4})", r"\1-\2-\3", s)
    return re.sub(r"(?<!\d)(0\d{1,4})\s*\((\d{1,4})\)\s*(\d{3,4})", r"\1-\2-\3", s)


def digits(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
            raw = r.read(30_000_000)
    except Exception:
        return None
    if raw[:4] == b"%PDF":
        text = subprocess.run(["pdftotext", "-layout", "-", "-"], input=raw, capture_output=True, timeout=40).stdout.decode("utf-8", "ignore")
    else:
        m = re.search(rb"charset=[\"']?([\w-]+)", raw[:3000])
        text = raw.decode((m[1].decode() if m else "utf-8"), "ignore") if m is None or m[1].lower() != b"x-sjis" else raw.decode("cp932", "ignore")
        text = re.sub(r"<[^>]+>", "", text)
    text = norm(text)
    return {re.sub(r"\D", "", n) for n in re.findall(r"0\d{1,4}-\d{1,4}-\d{3,4}|0(?:120|570|50|80|90|76|3)\d{6,8}", text)}


def main():
    where, urls = {}, set(EXTRA)
    for f in FILES:
        text = f.read_text(encoding="utf-8")
        urls |= {u for u in URL.findall(text) if "liveworktoyama.com" not in u}
        for n in NUM.findall(norm(text)):
            where.setdefault(n, set()).add(str(f.relative_to(ROOT)))
    with cf.ThreadPoolExecutor(24) as ex:
        got = list(ex.map(digits, sorted(urls)))
    known = set().union(*(g for g in got if g))
    print(f"{len(where)} numbers, {len(urls)} linked pages ({sum(g is None for g in got)} not opened)")
    miss = {n: w for n, w in where.items() if re.sub(r"\D", "", n) not in known and n not in CHECKED}
    for n, w in sorted(miss.items()):
        print(n, len(w), sorted(w)[:3])
    print(f"not found on an official page: {len(miss)}")
    if "--save" in sys.argv:
        out = {"generated": datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat(),
               "note": "Phone numbers in guides, help pages and columns that are on none of the linked official pages. Look at each one: a wrong number sends a reader in trouble to the wrong place",
               "numbers": len(where), "pages": len(urls), "not_opened": sum(g is None for g in got), "look": {n: sorted(w) for n, w in sorted(miss.items())}}
        (ROOT / "docs/metrics/phones.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
