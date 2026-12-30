#!/usr/bin/env python3
"""Tell search engines that use IndexNow (Bing, Yandex, Naver, Seznam; Bing also feeds ChatGPT search and Copilot)
which pages are new or changed.

Usage: python3 tools/indexnow.py [--days 2] [--all]
Reads the live sitemap and submits the URLs whose lastmod is within the last N days (all URLs with --all).
Runs after each deploy (.github/workflows/pages.yml). Sends only public page URLs.
"""
import datetime
import json
import re
import sys
import urllib.request

HOST = "liveworktoyama.com"
KEY = "c0cdc2f8b2bb7ef0514a1f4b2e9dd63d"
UA = "Mozilla/5.0 (compatible; LiveWorkToyamaBot/1.0; +https://liveworktoyama.com/about/)"


def main():
    days = int(sys.argv[sys.argv.index("--days") + 1]) if "--days" in sys.argv else 2
    def get(url):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        return urllib.request.urlopen(req, timeout=60).read().decode("utf-8")

    xml = get(f"https://{HOST}/sitemap.xml")
    if "<sitemapindex" in xml:  # 2026-12-18: sitemap.xml lists one sitemap per language
        xml = "".join(get(u) for u in re.findall(r"<sitemap><loc>([^<]+)</loc>", xml) if "sitemap-hidden" not in u)  # noindex pages
    since = (datetime.date.today() - datetime.timedelta(days=days)).isoformat()
    urls = [u for u, d in re.findall(r"<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>", xml) if "--all" in sys.argv or d >= since]
    print(f"{len(urls)} URLs to submit")
    for i in range(0, len(urls), 10000):
        body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"https://{HOST}/{KEY}.txt",
                           "urlList": urls[i:i + 10000]}).encode()
        r = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, method="POST",
                                   headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": UA})
        try:
            with urllib.request.urlopen(r, timeout=60) as res:
                print("IndexNow:", res.status)
        except urllib.error.HTTPError as e:
            print("IndexNow error:", e.code, e.read()[:300])
            if e.code not in (202, 429):
                sys.exit(1)


if __name__ == "__main__":
    main()
