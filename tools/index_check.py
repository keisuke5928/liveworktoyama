#!/usr/bin/env python3
"""Ask Search Console which of our pages Google has in its index (URL Inspection API, read-only).

Hand-made pages (guides, news, help, columns, towns ...) are all checked. The automatic job and employer
pages are only sampled, because there are thousands. Runs in GitHub Actions (metrics.yml) with GA_SA_KEY.
Google allows 2,000 checks a day; this uses about 900.

Output: docs/metrics/index.json  {generated, sitemaps, hubs, by_section, not_indexed}
hubs = the day Google last read our entrance pages; new pages are found from these and from the sitemaps.
"""
import collections
import concurrent.futures
import datetime
import json
import os
import re
import sys
import threading
import time
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

from fetch_metrics import LANGS, OUT, session

BASE = "https://liveworktoyama.com"
HIDDEN_SAMPLE = 100  # noindex pages checked: how many Google still has (they should go down to 0)
SAMPLE = 20  # automatic pages checked per language and kind
BUDGET = 420  # seconds; pages not reached by then are left out
AUTO = re.compile(r"^/[a-z]+/(jobs|employers)/")
local = threading.local()
START = time.monotonic()


def section(path):
    seg = [x for x in path.split("/") if x]
    if AUTO.match(path) and len(seg) > 2:
        return "/" + "/".join(seg[:2]) + "/*"
    return "/" + "/".join(seg[:2] if seg and seg[0] in LANGS else seg[:2 if len(seg) > 2 else 1])


def sitemap_paths():
    def get(u):
        with urllib.request.urlopen(u, timeout=60) as r:
            return re.findall(r"<loc>([^<]+)</loc>", r.read().decode())
    maps = get(BASE + "/sitemap.xml")
    hidden = sorted(u[len(BASE):] for m in maps if "sitemap-hidden" in m for u in get(m))
    return [u[len(BASE):] for m in maps if "sitemap-hidden" not in m for u in get(m)], hidden[::max(1, len(hidden) // HIDDEN_SAMPLE)][:HIDDEN_SAMPLE]


def choose(paths):
    auto, own = collections.defaultdict(list), []
    for p in paths:
        (auto[section(p)] if section(p).endswith("/*") else own).append(p)
    for v in auto.values():
        v.sort()
        own += v[::max(1, len(v) // SAMPLE)][:SAMPLE]
    return own[:1900]


def inspect(path, site):
    if time.monotonic() - START > BUDGET:
        return path, None
    if not hasattr(local, "s"):
        local.s = session()
    try:
        r = local.s.post("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
                         json={"inspectionUrl": BASE + path, "siteUrl": site}, timeout=90)
    except Exception as e:
        return path, {"error": type(e).__name__}
    if r.status_code != 200:
        return path, {"error": f"{r.status_code} {r.text[:200]}"}
    x = r.json().get("inspectionResult", {}).get("indexStatusResult", {})
    return path, {"verdict": x.get("verdict"), "state": x.get("coverageState"), "crawled": (x.get("lastCrawlTime") or "")[:10],
                  "canonical": x.get("googleCanonical", "")}


def sitemaps(site):
    """When Google last read each sitemap, and what it says about it."""
    try:
        r = session().get(f"https://www.googleapis.com/webmasters/v3/sites/{urllib.parse.quote(site, safe='')}/sitemaps", timeout=60)
        if r.status_code != 200:
            return {"error": f"{r.status_code} {r.text[:200]}"}
        keep = ("lastSubmitted", "lastDownloaded", "isPending", "errors", "warnings", "contents")
        return {x["path"].replace(BASE, ""): {k: x[k] for k in keep if k in x} for x in r.json().get("sitemap", [])}
    except Exception as e:
        return {"error": type(e).__name__}


def main():
    if not os.environ.get("GA_SA_KEY"):
        print("GA_SA_KEY is not set; nothing to do.")
        return 0
    today = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date()
    site = os.environ.get("GSC_SITE", "sc-domain:liveworktoyama.com")
    shown, hidden = sitemap_paths()
    paths = choose(shown)
    first = inspect(paths[0], site)[1]
    if "error" in first:  # no permission: say so once instead of 1,000 times
        print("URL inspection failed:", first["error"])
        return 1
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        gone = [r for _, r in ex.map(lambda p: inspect(p, site), hidden) if r and "error" not in r]
        res = {p: r for p, r in ex.map(lambda p: inspect(p, site), paths) if r}
    secs, left = {}, {}
    for p, r in res.items():
        o = secs.setdefault(section(p), {"checked": 0, "indexed": 0, "states": collections.Counter()})
        o["checked"] += 1
        o["states"][r.get("state") or r.get("error", "unknown")[:60]] += 1
        if r.get("verdict") == "PASS":
            o["indexed"] += 1
        else:
            left[p] = {k: v for k, v in r.items() if v and k != "verdict"}
            if left[p].get("canonical") == BASE + p:
                del left[p]["canonical"]
    out = {"generated": today.isoformat(), "note": "Google index status. Sections ending in /* are samples.",
           "hidden_pages": {"checked": len(gone), "still_in_google": sum(r.get("verdict") == "PASS" for r in gone),
                            "states": collections.Counter(r.get("state") or "unknown" for r in gone),
                            "read_since_noindex": sum((r.get("crawled") or "") >= "2026-12-27" for r in gone)},
           "sitemaps": sitemaps(site),
           "hubs": {p: res[p].get("crawled") for p in sorted(res) if p.count("/") <= 3 and "error" not in res[p]},
           "by_section": dict(sorted(secs.items())), "not_indexed": dict(sorted(left.items()))}
    (OUT / "index.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("checked", len(res), "indexed", sum(o["indexed"] for o in secs.values()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
