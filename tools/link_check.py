#!/usr/bin/env python3
"""Check the outside links written by hand in content/ (guides, news, help pages, columns, ui.json).

  python3 tools/link_check.py            check every link, print the ones that are gone
  python3 tools/link_check.py <text>     only links in files whose path contains <text>
  python3 tools/link_check.py --save     also write docs/metrics/links.json (GitHub Actions, every Monday)

GONE     404 / 410, or the host does not exist: fix or replace the link.
MOVED    the page now sends everyone to the site's front page: the document is probably gone.
UNSURE   403, timeouts, 5xx: open it by hand before changing anything.
BLOCKED  this machine's network does not allow the host, so the link was not checked (only counted).
Automatic job data (content/jobs_auto) is not checked here: collect_hellowork.py does that.
One request at a time per host, plain User-Agent, no personal details.
"""
import collections
import concurrent.futures as cf
import datetime
import json
import pathlib
import re
import subprocess
import sys
import time
from urllib.parse import urlsplit

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP_DIRS = ("jobs_auto", "metrics", "social", "reels")
SKIP_HOSTS = ("liveworktoyama.com", "schema.org", "www.facebook.com", "www.instagram.com", "wa.me", "claude.ai")
UA = "Mozilla/5.0 (compatible; link-check/1.0)"
URL = re.compile(r"https?://[!#-&(-;=?-\[\]_a-z~]+")  # ASCII only: Japanese text can follow a link directly


def clean(u):
    u = u.split("](")[0].split("#")[0].rstrip(".,;:*")
    if ")" in u and "(" not in u:  # end of a Markdown link
        u = u.split(")")[0]
    while u.endswith(")") and u.count("(") < u.count(")"):
        u = u[:-1]
    return u


def collect(only):
    found = collections.defaultdict(set)
    for p in sorted((ROOT / "content").rglob("*")):
        rel = str(p.relative_to(ROOT))
        if not p.is_file() or p.suffix not in (".md", ".json", ".html") or any(f"/{d}/" in rel for d in SKIP_DIRS):
            continue
        if only and only not in rel:
            continue
        for u in URL.findall(p.read_text(encoding="utf-8")):
            u = clean(u)
            host = urlsplit(u).hostname or ""
            if host and "{" not in u and host not in SKIP_HOSTS:
                found[u].add(rel)
    return found


def fetch(u):
    r = subprocess.run(["curl", "-sS", "-L", "-o", "/dev/null", "--range", "0-2047", "--max-time", "20", "-A", UA,
                        "-w", "%{http_code} %{url_effective}", u], capture_output=True, text=True)
    code, _, final = r.stdout.partition(" ")
    return code, final, r.stderr.strip().split("\n")[0]


def judge(u):
    code, final, err = fetch(u)
    if "CONNECT tunnel" not in err and code in ("000", "429", "500", "502", "503", "504"):
        time.sleep(2)
        code, final, err = fetch(u)
    if "CONNECT tunnel failed" in err or (u.startswith("http:") and code == "000"):
        return "BLOCKED", ""
    if code in ("404", "410") or "Could not resolve host" in err:
        return "GONE", code + " " + err
    if code in ("200", "206", "416"):
        a, b = urlsplit(u), urlsplit(final)
        if a.path.strip("/") and not b.path.strip("/") and not b.query:
            return "MOVED", "-> " + final
        return "OK", ""
    return "UNSURE", (code + " " + err).strip()


def by_host(urls):
    out = []
    for u in urls:
        out.append((u, *judge(u)))
        time.sleep(0.2)
    return out


def main():
    args = [a for a in sys.argv[1:] if a != "--save"]
    found = collect(args[0] if args else "")
    hosts = collections.defaultdict(list)
    for u in found:
        hosts[urlsplit(u).hostname].append(u)
    print(f"{len(found)} links on {len(hosts)} hosts")
    rows = []
    with cf.ThreadPoolExecutor(24) as ex:
        for part in ex.map(by_host, sorted(hosts.values(), key=len, reverse=True)):
            rows += part
    for kind in ("GONE", "MOVED", "UNSURE"):
        hit = [r for r in rows if r[1] == kind]
        print(f"\n== {kind} {len(hit)}")
        for u, _, why in sorted(hit):
            files = sorted(found[u])
            print(f"{u}  [{why}]\n    {files[0]}" + (f" (+{len(files) - 1})" if len(files) > 1 else ""))
    blocked = collections.Counter(urlsplit(r[0]).hostname for r in rows if r[1] == "BLOCKED")
    print(f"\n== BLOCKED {sum(blocked.values())} (not checked): " + ", ".join(f"{h} {n}" for h, n in blocked.most_common()))
    if "--save" in sys.argv:
        jst = datetime.timezone(datetime.timedelta(hours=9))
        out = {"generated": datetime.datetime.now(jst).date().isoformat(),
               "note": "Outside links in content/. gone = fix now, moved = the document is probably gone, unsure = open by hand",
               "checked": len(rows) - sum(blocked.values())}
        for kind in ("GONE", "MOVED", "UNSURE"):
            out[kind.lower()] = {u: {"why": why, "files": sorted(found[u])} for u, k, why in sorted(rows) if k == kind}
        (ROOT / "docs/metrics/links.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        return 0
    return 1 if any(r[1] == "GONE" for r in rows) else 0


if __name__ == "__main__":
    sys.exit(main())
