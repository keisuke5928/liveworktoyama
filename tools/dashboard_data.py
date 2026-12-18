#!/usr/bin/env python3
"""Make the data files for the owner's dashboard (claude.ai artifact "LWT ダッシュボード").

  python3 tools/dashboard_data.py        # writes _dashboard/*.json (not committed)

Each file is {"rows": [...], "meta": [...]} for one dataset of the dashboard. Sources:
docs/metrics/latest.json (GA4 + Search Console, aggregated numbers only), content/ (articles,
guides, jobs, companies) and content/social/ (posts). Instagram links are read from the Graph API
(the token is added by the network proxy). No personal data.
"""
import collections
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_dashboard"
C = ROOT / "content"


def save(name, rows, note):
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps({"rows": rows, "meta": [{"label": "Made by", "value": "tools/dashboard_data.py"},
                                                                          {"label": "Note", "value": note}]},
                                                 ensure_ascii=False, indent=0) + "\n", encoding="utf-8")


def main():
    m = json.loads((ROOT / "docs/metrics/latest.json").read_text(encoding="utf-8"))
    gen = m["generated"]
    src = f"docs/metrics/latest.json ({gen}), GA4 and Search Console"
    # 1. totals for 7 and 28 days
    rows = []
    for key, label in (("last7d", "7日"), ("last28d", "28日")):
        t = m[key]["totals"][0] if isinstance(m[key]["totals"], list) and m[key]["totals"] else {}
        rows.append({"period": label, "users": t.get("activeUsers", 0), "new_users": t.get("newUsers", 0), "sessions": t.get("sessions", 0), "engaged_sessions": t.get("engagedSessions", 0),
                     "pageviews": t.get("screenPageViews", 0), "engagement_rate": t.get("engagementRate", 0),
                     "avg_session_sec": round(t.get("averageSessionDuration", 0))})
    save("traffic", rows, src)
    # 2. daily trend
    daily = m.get("daily") if isinstance(m.get("daily"), list) else []
    sdaily = {r["date"]: r for r in m.get("search_daily") or [] if isinstance(r, dict)}
    save("daily", [{"date": r["date"], "users": r["activeUsers"], "sessions": r["sessions"], "pageviews": r["screenPageViews"],
                    "engaged_sessions": r.get("engagedSessions"),
                    "search_clicks": sdaily.get(r["date"], {}).get("clicks"), "search_impressions": sdaily.get(r["date"], {}).get("impressions")}
                   for r in daily], src + ". engaged_sessions and search_* are empty on days before they were collected; Search Console is 2-3 days late")
    # week by week: the Monday snapshots in docs/metrics/history plus today's numbers (each is the 7 days before that date)
    snaps = {}
    for f in sorted((ROOT / "docs/metrics/history").glob("*.json")):
        snaps[f.stem] = json.loads(f.read_text(encoding="utf-8"))
    snaps[gen] = m
    weekly = []
    for date, sm in sorted(snaps.items()):
        w = sm.get("last7d") or {}
        t = w["totals"][0] if isinstance(w.get("totals"), list) and w["totals"] else {}
        sp = w.get("search_pages") if isinstance(w.get("search_pages"), list) else []
        evw = {e["eventName"]: e["eventCount"] for e in w.get("events") or [] if isinstance(e, dict)}
        weekly.append({"week_to": date, "users": t.get("activeUsers", 0), "sessions": t.get("sessions", 0),
                       "engaged_sessions": t.get("engagedSessions", 0), "pageviews": t.get("screenPageViews", 0),
                       "search_clicks": sum(p["clicks"] for p in sp), "search_impressions": sum(p["impressions"] for p in sp),
                       "apply_clicks": evw.get("apply_click", 0), "cta_clicks": evw.get("cta_click", 0)})
    save("weekly", [w for w in weekly if w["sessions"]], "docs/metrics/history (one snapshot a week) and latest.json. Each row is the 7 days before week_to. Search numbers are summed over the top 150 pages")
    r28 = m["last28d"]
    # 3. pages
    save("pages", [{"page": p["pagePath"], "views": p["screenPageViews"], "users": p["activeUsers"], "engagement_rate": p["engagementRate"]}
                   for p in (r28["pages"] if isinstance(r28["pages"], list) else [])[:20]], src + " (last 28 days)")
    # 4. language, channels, devices, countries
    save("languages", sorted([{"language": k, "views": v} for k, v in r28.get("views_by_language", {}).items()], key=lambda x: -x["views"]), src + " (last 28 days, by URL)")
    save("channels", [{"channel": c["sessionDefaultChannelGroup"], "sessions": c["sessions"], "engaged_sessions": c.get("engagedSessions", 0), "engagement_rate": c["engagementRate"]}
                      for c in r28["channels"]] if isinstance(r28["channels"], list) else [], src + " (last 28 days)")
    save("devices", [{"device": c["deviceCategory"], "sessions": c["sessions"]} for c in r28["devices"]] if isinstance(r28["devices"], list) else [], src + " (last 28 days)")
    save("countries", [{"country": c["country"], "users": c["activeUsers"]} for c in r28["countries"][:10]] if isinstance(r28["countries"], list) else [], src + " (last 28 days)")
    # 5. events that matter for the business
    ev = {e["eventName"]: e["eventCount"] for e in r28["events"]} if isinstance(r28["events"], list) else {}
    ev7 = {e["eventName"]: e["eventCount"] for e in m["last7d"]["events"]} if isinstance(m["last7d"]["events"], list) else {}
    names = [("apply_click", "求人の応募ボタン"), ("cta_click", "企業向け・SNS などのボタン"), ("page_view", "ページの表示")]
    save("events", [{"event": n, "label": l, "count_7d": ev7.get(n, 0), "count_28d": ev.get(n, 0)} for n, l in names], src)
    # 6. search
    q = r28["search_queries"] if isinstance(r28["search_queries"], list) else []
    save("search", [{"query": x["query"], "clicks": x["clicks"], "impressions": x["impressions"], "ctr": x["ctr"], "position": x["position"]}
                    for x in sorted(q, key=lambda x: -x["impressions"])[:120]],
         "Search Console via " + src + " (28 days, 2-3 days late)")
    sp = r28["search_pages"] if isinstance(r28["search_pages"], list) else []
    save("search_pages", [{"page": x["page"].replace("https://liveworktoyama.com", ""), "clicks": x["clicks"], "impressions": x["impressions"],
                           "ctr": x["ctr"], "position": x["position"]} for x in sorted(sp, key=lambda x: -x["impressions"])[:80]],
         "Search Console via " + src + " (28 days, 2-3 days late)")
    lp = r28["landing_pages"] if isinstance(r28["landing_pages"], list) else []
    save("landing", [{"page": x["landingPage"], "sessions": x["sessions"], "engagement_rate": x["engagementRate"],
                      "avg_session_sec": round(x["averageSessionDuration"])} for x in lp], src + " (last 28 days, first page of each visit)")
    ap = r28["apply_clicks_by_page"] if isinstance(r28["apply_clicks_by_page"], list) else []
    save("apply_pages", [{"page": x["pagePath"], "clicks": x["eventCount"]} for x in ap], src + " (last 28 days, apply_click by page)")
    # news articles and how often they were read (all languages together)
    nv = m.get("news_views_28d") or {}
    names = {"outings": "おでかけ", "rules": "制度", "work": "仕事", "life": "生活", "news": "ニュース"}
    news = []
    for d in sorted((C / "news").iterdir()):
        if (d / "meta.json").exists() and (d / "ja.md").exists():
            meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
            title = (d / "ja.md").read_text(encoding="utf-8").split("\n", 1)[0].removeprefix("title:").strip()
            news.append({"article": d.name, "title": title, "category": names.get(meta.get("category"), meta.get("category")),
                         "date": meta.get("date", d.name[:10]), "views_28d": nv.get(d.name, 0)})
    save("news", sorted(news, key=lambda n: (-n["views_28d"], n["date"])), "content/news and news_views_28d in " + src)
    # 7. content and jobs
    cats = collections.Counter()
    for d in (C / "news").iterdir():
        if (d / "meta.json").exists():
            cats[json.loads((d / "meta.json").read_text(encoding="utf-8")).get("category", "news")] += 1
    jg = json.loads((C / "jobs_auto/hellowork.json").read_text(encoding="utf-8"))
    jobs = jg["jobs"] if isinstance(jg, dict) else jg
    comps = json.loads((C / "jobs_auto/companies.json").read_text(encoding="utf-8"))
    label = {"outings": "記事：おでかけ", "rules": "記事：制度", "work": "記事：仕事", "life": "記事：生活", "news": "記事：ニュース"}
    rows = [{"item": label.get(k, "記事：" + k), "count": v} for k, v in sorted(cats.items())]
    rows += [{"item": "ガイド", "count": sum(1 for d in (C / "guides").iterdir() if d.is_dir())},
             {"item": "求人（自動収集）", "count": len(jobs)},
             {"item": "求人：企業の採用ページあり", "count": sum(1 for j in jobs if j.get("official_url"))},
             {"item": "企業", "count": len(comps)},
             {"item": "注目の求人", "count": sum(1 for f in (C / "jobs").glob("2*.json") if json.loads(f.read_text(encoding="utf-8")).get("status") == "open")}]
    save("content", rows, "content/ in the site repository")
    # 8. social posts
    posts = []
    fb = json.loads((C / "social/facebook.json").read_text(encoding="utf-8"))
    ig = json.loads((C / "social/instagram.json").read_text(encoding="utf-8"))
    for art, pid in fb.items():
        if not str(pid).startswith("skipped"):
            posts.append({"article": art[11:], "date": art[:10], "platform": "Facebook", "url": f"https://www.facebook.com/{pid}"})
    for art, mid in ig.items():
        if str(mid).startswith("skipped"):
            continue
        url = ""
        try:
            req = urllib.request.Request(f"https://graph.facebook.com/v27.0/{mid}?fields=permalink", headers={"Authorization": "Bearer placeholder"})
            url = json.loads(urllib.request.urlopen(req, timeout=30).read()).get("permalink", "")
        except Exception:
            pass
        posts.append({"article": art[11:], "date": art[:10], "platform": "Instagram", "url": url})
    save("social", sorted(posts, key=lambda p: (p["date"], p["platform"]), reverse=True), "content/social/ (posted by the site's tools)")
    # one file with every dataset, for upload to the dashboard (each dataset's loader picks its part)
    allf = {"generated": gen}
    for f in sorted(OUT.glob("*.json")):
        if f.name != "lwt-dashboard.json":
            allf[f.stem] = json.loads(f.read_text(encoding="utf-8"))["rows"]
    (OUT / "lwt-dashboard.json").write_text(json.dumps(allf, ensure_ascii=False) + "\n", encoding="utf-8")
    print("wrote", ", ".join(sorted(f.name for f in OUT.glob("*.json"))), "| metrics", gen)


if __name__ == "__main__":
    main()
