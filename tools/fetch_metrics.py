#!/usr/bin/env python3
"""Fetch site data from GA4 and Search Console and save a small summary for the automatic review.

Runs in GitHub Actions (.github/workflows/metrics.yml) with a Google service account.
Only aggregated numbers are saved (pages, languages, devices, countries, search queries,
cta_click by data-cta value, share by method and page, and UTM source/campaign). No personal data is collected or stored.

Environment:
  GA_SA_KEY         service account key (JSON text)
  GA4_PROPERTY_ID   numeric GA4 property ID (GA4 > Admin > Property details)
  GSC_SITE          Search Console property, default "sc-domain:liveworktoyama.com"

Output: docs/metrics/latest.json and docs/metrics/history/YYYY-MM-DD.json (Mondays)
"""
import datetime
import json
import re
import os
import sys
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs/metrics"
LANGS = ["en", "easy", "ja", "vi", "id"]


def session():
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession
    info = json.loads(os.environ["GA_SA_KEY"])
    creds = service_account.Credentials.from_service_account_info(info, scopes=[
        "https://www.googleapis.com/auth/analytics.readonly",
        "https://www.googleapis.com/auth/webmasters.readonly"])
    return AuthorizedSession(creds)


def ga(s, prop, days, dims, mets, limit=50, flt=None, order=None):
    body = {"dateRanges": [{"startDate": f"{days}daysAgo", "endDate": "yesterday"}],
            "dimensions": [{"name": d} for d in dims], "metrics": [{"name": m} for m in mets], "limit": limit}
    if flt:
        body["dimensionFilter"] = flt
    body["orderBys"] = [order or {"metric": {"metricName": mets[0]}, "desc": True}]
    try:
        r = s.post(f"https://analyticsdata.googleapis.com/v1beta/properties/{prop}:runReport", json=body, timeout=60)
    except Exception as e:
        return {"error": str(e)[:300]}
    if r.status_code != 200:
        return {"error": r.text[:300]}
    rows = []
    for row in r.json().get("rows", []):
        d = {k: v["value"] for k, v in zip(dims, row.get("dimensionValues", []))}
        for k, v in zip(mets, row.get("metricValues", [])):
            x = float(v["value"])
            d[k] = round(x, 4) if not x.is_integer() else int(x)
        rows.append(d)
    return rows


def gsc(s, site, days, dims, today, limit=100):
    end = today - datetime.timedelta(days=3)  # Search Console data is 2–3 days late
    start = end - datetime.timedelta(days=days - 1)
    body = {"startDate": start.isoformat(), "endDate": end.isoformat(), "dimensions": dims, "rowLimit": limit}
    r = s.post(f"https://www.googleapis.com/webmasters/v3/sites/{quote(site, safe='')}/searchAnalytics/query", json=body, timeout=60)
    if r.status_code != 200:
        return {"error": r.text[:300]}
    return [{**{d: k for d, k in zip(dims, row["keys"])}, "clicks": row["clicks"], "impressions": row["impressions"],
             "ctr": round(row["ctr"], 4), "position": round(row["position"], 1)} for row in r.json().get("rows", [])]


def by_section(rows):
    """Clicks and impressions added up by language and section, e.g. /ja/employers."""
    out = {}
    for p in rows:
        seg = [x for x in p["page"].split("//", 1)[-1].split("/")[1:] if x]
        key = "/" + "/".join(seg[:2] if seg and seg[0] in LANGS else seg[:1])
        o = out.setdefault(key, {"section": key, "pages": 0, "clicks": 0, "impressions": 0})
        o["pages"] += 1
        o["clicks"] += p["clicks"]
        o["impressions"] += p["impressions"]
    return sorted(out.values(), key=lambda o: -o["impressions"])


def section_days(s, site, today, days=21):
    """Impressions and clicks a day by section, up to yesterday (the last days are still partial).
    Shows which kind of page fell when the total falls (2026-12-26)."""
    end = today - datetime.timedelta(days=1)
    url = f"https://www.googleapis.com/webmasters/v3/sites/{quote(site, safe='')}/searchAnalytics/query"
    def ask(dims, start):
        r = s.post(url, json={"startDate": start.isoformat(), "endDate": end.isoformat(), "dimensions": dims, "rowLimit": 25000,
                              "dataState": "all"}, timeout=60)
        return r.json() if r.status_code == 200 else {"error": r.text[:300]}
    start = end - datetime.timedelta(days=days - 1)
    got = ask(["date", "page"], start)
    if "error" in got:
        return got
    out = {}
    for row in got.get("rows", []):
        day, page = row["keys"]
        for x in by_section([{"page": page, "clicks": row["clicks"], "impressions": row["impressions"]}]):
            o = out.setdefault(day, {}).setdefault(x["section"], [0, 0, 0])  # pages, impressions, clicks
            o[0] += 1
            o[1] += x["impressions"]
            o[2] += x["clicks"]
    countries = {}
    for row in ask(["date", "country"], start).get("rows", []):
        countries.setdefault(row["keys"][0], {})[row["keys"][1]] = row["impressions"]
    return {"_columns": ["pages", "impressions", "clicks"], "partial_from": got.get("metadata", {}).get("first_incomplete_date"),
            "days": {d: dict(sorted(v.items(), key=lambda kv: -kv[1][1])[:16]) for d, v in sorted(out.items())},
            "countries": {d: dict(sorted(v.items(), key=lambda kv: -kv[1])[:6]) for d, v in sorted(countries.items())}}


def lang_of(path):
    seg = (path or "/").strip("/").split("/")[0]
    return seg if seg in LANGS else ("ja-only" if seg in ("business", "partners", "about") else "other")


def ga_or_note(s, prop, days, dims, mets, note, **kwargs):
    """Like ga(), but a missing dimension or API error becomes a note so the rest of the fetch still saves."""
    try:
        rows = ga(s, prop, days, dims, mets, **kwargs)
    except Exception as e:
        return {"note": note, "detail": str(e)[:200]}
    if isinstance(rows, list):
        return rows
    detail = rows.get("error", "")[:200] if isinstance(rows, dict) else str(rows)[:200]
    return {"note": note, "detail": detail} if detail else {"note": note}


def main():
    today = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date()
    generated = today.isoformat()
    try:
        latest = json.loads((OUT / "latest.json").read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        latest = {}
    last7 = latest.get("last7d") if isinstance(latest, dict) else None
    if os.environ.get("GITHUB_EVENT_NAME") != "workflow_dispatch" and ((isinstance(latest, dict) and latest.get("generated") == generated and "news_views_28d" in latest and "search_daily" in latest
            and isinstance(last7, dict) and "cta_clicks_by_cta" in last7 and "utm_sources" in last7)):
        print(f"docs/metrics/latest.json is current for {generated} JST; skipping.")
        return 0
    if not os.environ.get("GA_SA_KEY") or not os.environ.get("GA4_PROPERTY_ID"):
        print("GA_SA_KEY / GA4_PROPERTY_ID are not set; nothing to do.")
        return 0
    s = session()
    prop = os.environ["GA4_PROPERTY_ID"].strip()
    site = os.environ.get("GSC_SITE", "sc-domain:liveworktoyama.com")
    out = {"generated": generated, "note": "Aggregated numbers only. No personal data."}
    for days in (7, 28):
        k = f"last{days}d"
        r = {}
        r["totals"] = ga(s, prop, days, [], ["activeUsers", "newUsers", "sessions", "engagedSessions", "screenPageViews", "engagementRate", "averageSessionDuration"], limit=1,
                         order={"metric": {"metricName": "sessions"}, "desc": True})
        pages = ga(s, prop, days, ["pagePath"], ["screenPageViews", "activeUsers", "userEngagementDuration", "engagementRate"], limit=200)
        r["pages"] = pages[:60] if isinstance(pages, list) else pages
        if isinstance(pages, list):
            by = {}
            for p in pages:
                l = lang_of(p["pagePath"])
                by[l] = by.get(l, 0) + p["screenPageViews"]
            r["views_by_language"] = by
        r["landing_pages"] = ga(s, prop, days, ["landingPage"], ["sessions", "engagementRate", "averageSessionDuration"], limit=40)
        r["channels"] = ga(s, prop, days, ["sessionDefaultChannelGroup"], ["sessions", "engagedSessions", "engagementRate"], limit=20)
        r["sources"] = ga(s, prop, days, ["sessionSource", "sessionMedium"], ["sessions", "engagedSessions"], limit=20)
        # Visits from AI assistants (AIO). Source names seen in GA4: chatgpt.com, openai, perplexity.ai, claude.ai, gemini.google.com, copilot.microsoft.com
        ai = {"filter": {"fieldName": "sessionSource", "stringFilter": {"matchType": "PARTIAL_REGEXP", "value": "chatgpt|openai|perplexity|claude|gemini|copilot|deepseek|you\\.com|phind"}}}
        r["ai_assistant_sources"] = ga(s, prop, days, ["sessionSource", "landingPage"], ["sessions", "engagedSessions"], limit=30, flt=ai)
        r["devices"] = ga(s, prop, days, ["deviceCategory"], ["sessions", "engagementRate"], limit=5)
        r["countries"] = ga(s, prop, days, ["country"], ["activeUsers"], limit=20)
        r["browser_languages"] = ga(s, prop, days, ["language"], ["activeUsers"], limit=20)
        # Most visits are "direct, desktop, United States" and leave at once (probably bots). Visits from Japan show the real readers.
        jp = {"filter": {"fieldName": "country", "stringFilter": {"value": "Japan"}}}
        mets = ["sessions", "engagedSessions", "engagementRate", "averageSessionDuration"]
        r["japan"] = {
            "totals": ga(s, prop, days, [], ["activeUsers", "sessions", "engagedSessions", "screenPageViews", "engagementRate", "averageSessionDuration"], limit=1, flt=jp,
                         order={"metric": {"metricName": "sessions"}, "desc": True}),
            "landing_pages": ga(s, prop, days, ["landingPage"], mets, limit=60, flt=jp),
            "channels": ga(s, prop, days, ["sessionDefaultChannelGroup"], mets, limit=10, flt=jp),
            "devices": ga(s, prop, days, ["deviceCategory"], mets, limit=5, flt=jp),
            "pages": ga(s, prop, days, ["pagePath"], ["screenPageViews", "activeUsers", "userEngagementDuration"], limit=60, flt=jp)}
        r["search_countries"] = gsc(s, site, days, ["country"], today, limit=25)
        r["search_devices"] = gsc(s, site, days, ["device"], today, limit=5)
        flt = {"filter": {"fieldName": "eventName", "stringFilter": {"value": "apply_click"}}}
        r["apply_clicks_by_page"] = ga(s, prop, days, ["pagePath"], ["eventCount"], limit=50, flt=flt)
        typ = ga(s, prop, days, ["customEvent:link_type"], ["eventCount"], limit=5, flt=flt)
        r["apply_clicks_by_type"] = typ if isinstance(typ, list) else {"note": "register custom dimension link_type in GA4"}
        r["events"] = ga(s, prop, days, ["eventName"], ["eventCount"], limit=30)
        # cta_click by data-cta value (follow_facebook, poster_print, partners_poster,
        # home_now_*, guides_now_*, home_lang_*, guides_lang_*, lang_menu_*, ...).
        # Needs the event-scoped custom dimension "cta" in GA4. If it is not registered, keep a note and continue.
        cta_flt = {"filter": {"fieldName": "eventName", "stringFilter": {"value": "cta_click"}}}
        r["cta_clicks_by_cta"] = ga_or_note(
            s, prop, days, ["customEvent:cta"], ["eventCount"],
            "register custom dimension cta in GA4 (event parameter: cta)",
            limit=50, flt=cta_flt)
        # share by method (facebook, line, copy, native, ...). Needs custom dimension "method" if used as a breakdown.
        share_flt = {"filter": {"fieldName": "eventName", "stringFilter": {"value": "share"}}}
        r["share_by_method"] = ga_or_note(
            s, prop, days, ["customEvent:method"], ["eventCount"],
            "register custom dimension method in GA4 (event parameter: method)",
            limit=20, flt=share_flt)
        r["share_by_page"] = ga_or_note(
            s, prop, days, ["pagePath"], ["eventCount"],
            "share events by page unavailable",
            limit=40, flt=share_flt)
        # Manual UTM tags: poster QR (utm_source=poster), contact cards (utm_source=card), Facebook posts, SNS reels.
        # sessionManual* are standard GA4 dimensions; still fall back so a query error cannot stop the rest of the fetch.
        r["utm_sources"] = ga_or_note(
            s, prop, days, ["sessionManualSource", "sessionManualMedium"], ["sessions", "engagedSessions"],
            "UTM source report unavailable", limit=30)
        r["utm_campaigns"] = ga_or_note(
            s, prop, days, ["sessionManualCampaignName", "sessionManualSource"], ["sessions", "engagedSessions"],
            "UTM campaign report unavailable", limit=30)
        rows = gsc(s, site, days, ["query"], today, limit=5000)
        r["search_queries"] = sorted(rows, key=lambda q: (-q["clicks"], -q["impressions"]))[:150] if isinstance(rows, list) else rows
        # Google returns rows by clicks, then by name, so a short limit hides pages that are shown but not clicked.
        rows = gsc(s, site, days, ["page"], today, limit=5000)
        if isinstance(rows, list):
            r["search_by_section"] = by_section(rows)
            rows = sorted(rows, key=lambda p: (-p["clicks"], -p["impressions"]))[:150]
        r["search_pages"] = rows
        if days == 28:  # which words bring up which page (tools/improve.py uses this to choose the daily improvement)
            rows = gsc(s, site, days, ["query", "page"], today, limit=5000)
            r["search_query_pages"] = sorted(rows, key=lambda q: -q["impressions"])[:300] if isinstance(rows, list) else rows
        # Simple hints for the review: pages seen in Google but rarely clicked, and pages people leave fast.
        if isinstance(r["search_pages"], list):
            r["hint_low_ctr"] = [p for p in r["search_pages"] if p["impressions"] >= 50 and p["ctr"] < 0.02][:20]
        # Visits from Japan only: most "United States" visits are bots that leave at once, and they hid the real picture.
        lp, least = (r["japan"]["landing_pages"], 5) if isinstance(r["japan"]["landing_pages"], list) else (r["landing_pages"], 10)
        if isinstance(lp, list):
            r["hint_low_engagement"] = [p for p in lp if p["sessions"] >= least and p["engagementRate"] < 0.4][:20]
        out[k] = r
    # Views of each news article in the last 28 days, all languages added together (the site sorts its news list by this)
    flt = {"filter": {"fieldName": "pagePath", "stringFilter": {"matchType": "CONTAINS", "value": "/news/"}}}
    rows = ga(s, prop, 28, ["pagePath"], ["screenPageViews"], limit=2000, flt=flt)
    if isinstance(rows, list):
        views = {}
        for p in rows:
            hit = re.match(r"^/[a-z]+/news/([^/]+)/?$", p["pagePath"])
            if hit:
                views[hit.group(1)] = views.get(hit.group(1), 0) + int(p["screenPageViews"])
        out["news_views_28d"] = dict(sorted(views.items(), key=lambda kv: -kv[1]))
    else:
        out["news_views_error"] = rows
    # Day-by-day numbers for the last 28 days (for the dashboard's trend line)
    daily = ga(s, prop, 28, ["date"], ["activeUsers", "sessions", "screenPageViews", "engagedSessions"], limit=60,
               order={"dimension": {"dimensionName": "date"}, "desc": False})
    out["daily"] = [{"date": f'{r["date"][:4]}-{r["date"][4:6]}-{r["date"][6:]}', **{k: v for k, v in r.items() if k != "date"}}
                    for r in daily] if isinstance(daily, list) else daily
    # Search Console clicks and impressions day by day (last 28 days of data, 2-3 days late)
    sd = gsc(s, site, 28, ["date"], today, limit=40)
    out["search_daily"] = sorted(sd, key=lambda r: r["date"]) if isinstance(sd, list) else sd
    out["search_days_by_section"] = section_days(s, site, today)
    # Which sitemaps Search Console knows about (read-only). Empty list = sitemap not submitted yet.
    r = s.get(f"https://www.googleapis.com/webmasters/v3/sites/{quote(site, safe='')}/sitemaps", timeout=60)
    out["sitemaps"] = [{k: m.get(k) for k in ("path", "lastSubmitted", "lastDownloaded", "isPending", "warnings", "errors")}
                       for m in r.json().get("sitemap", [])] if r.status_code == 200 else {"error": r.text[:300]}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "latest.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if today.weekday() == 0 or not (OUT / "history").exists():
        (OUT / "history").mkdir(exist_ok=True)
        (OUT / "history" / f"{out['generated']}.json").write_text(json.dumps(out, ensure_ascii=False) + "\n", encoding="utf-8")
    errors = [k for d in ("last7d", "last28d") for k, v in out[d].items() if isinstance(v, dict) and "error" in v]
    print("saved docs/metrics/latest.json", "errors:", errors or "none")
    return 0


if __name__ == "__main__":
    sys.exit(main())
