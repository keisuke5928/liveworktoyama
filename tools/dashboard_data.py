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


def _verdict(now, before, small=10):
    """良好 / 横ばい / ダメ. Small numbers need a change of 3 or more."""
    if now is None or before is None:
        return "データ不足", None
    pct = round((now - before) / before * 100, 1) if before else None
    if max(now, before) < small:
        v = "良好" if now - before >= 3 else "ダメ" if before - now >= 3 else "横ばい"
    else:
        v = "良好" if pct is not None and pct >= 10 else "ダメ" if pct is not None and pct <= -10 else "横ばい"
    return v, pct


def status_rows(m, snaps, news, posts):
    gen = m["generated"]
    gd = __import__("datetime").date.fromisoformat(gen)
    # the Monday snapshot 5-9 days before today, for channels / pages / events a week earlier
    prev = None
    for date in sorted(snaps, reverse=True):
        if date != gen and 5 <= (gd - __import__("datetime").date.fromisoformat(date)).days <= 9:
            prev = snaps[date]
            break
    prev_label = prev["generated"] if prev else None
    w7, p7 = m["last7d"], (prev or {}).get("last7d") or {}

    def series(rows, key):
        r = [x for x in rows if x.get(key) not in (None, "")]
        last, before = r[-7:], r[-14:-7]
        ok = len(last) == 7 and len(before) == 7
        return (sum(x[key] for x in last) if ok else None, sum(x[key] for x in before) if ok else None,
                f"{last[0]['date'][5:]}〜{last[-1]['date'][5:]}" if last else "")

    def by(rows, k, v="sessions"):
        return {x[k]: x for x in rows} if isinstance(rows, list) else {}
    rows = []
    jp = {"Organic Social": "SNS", "Organic Search": "検索", "Direct": "直接（URL入力・ボットをふくむ）", "AI Assistant": "AI（ChatGPT など）", "Referral": "ほかのサイト"}
    ch_now, ch_prev = by(w7.get("channels"), "sessionDefaultChannelGroup"), by(p7.get("channels"), "sessionDefaultChannelGroup")

    # 1. engaged sessions
    now, before, period = series(m["daily"], "engagedSessions")
    v, pct = _verdict(now, before)
    diffs = sorted(((k, ch_now.get(k, {}).get("engagedSessions", 0) - ch_prev.get(k, {}).get("engagedSessions", 0)) for k in set(ch_now) | set(ch_prev)),
                   key=lambda x: -abs(x[1]))
    parts = [f"{jp.get(k, k)}から {ch_prev.get(k, {}).get('engagedSessions', 0)}→{ch_now.get(k, {}).get('engagedSessions', 0)}" for k, d in diffs[:3] if d]
    reason = ("入口ごとの読まれた訪問（前の週の記録と比べて）：" + "、".join(parts) + "。") if parts and prev else ""
    sns_d = ch_now.get("Organic Social", {}).get("engagedSessions", 0) - ch_prev.get("Organic Social", {}).get("engagedSessions", 0)
    if prev and sns_d <= -5:
        reason += "SNS からが減ったのは、12/14〜12/23 に Facebook の投稿を写真から動画に変えたこと（再生は1本0〜4回）と、投稿を週3回に減らしたことの影響と考えられます。12/23 に写真とリンクの投稿へ戻しました。"
    srch_d = ch_now.get("Organic Search", {}).get("engagedSessions", 0) - ch_prev.get("Organic Search", {}).get("engagedSessions", 0)
    if prev and srch_d >= 3:
        reason += "検索からは増えていて、SNS の減りを検索がうめている形です。"
    rows.append({"order": 1, "item": "読まれた訪問（いちばん大事な数字）", "now": now, "before": before, "change_pct": pct, "verdict": v, "period": period, "reason": reason or "大きな変化はありません。"})

    # 2. sessions (bots)
    now_s, before_s, period = series(m["daily"], "sessions")
    v, pct = _verdict(now_s, before_s)
    d = ch_now.get("Direct", {})
    reason = ""
    if d and d.get("sessions", 0) > 0.5 * max(now_s or 1, 1):
        reason = (f"訪問の多くが「直接」（{d['sessions']}回のうち読まれたのは {d.get('engagedSessions', 0)}回）で、ボットとみられます。"
                  "訪問の数が増えても良い知らせではないので、判定には使いません。")
    jt = (w7.get("japan") or {}).get("totals")
    if isinstance(jt, list) and jt:
        reason += f"日本からの訪問は {jt[0].get('sessions', 0)}回、そのうち読まれたのは {jt[0].get('engagedSessions', 0)}回です。"
    rows.append({"order": 2, "item": "訪問（参考・ボットをふくむ）", "now": now_s, "before": before_s, "change_pct": pct, "verdict": "参考", "period": period, "reason": reason or "読まれた訪問と同じ動きです。"})

    # 3-4. search
    sd = m.get("search_daily") or []
    now_c, before_c, period_c = series(sd, "clicks")
    now_i, before_i, period_i = series(sd, "impressions")
    vc, pc = _verdict(now_c, before_c)
    vi, pi = _verdict(now_i, before_i)
    sp_now = {x["page"]: x for x in w7.get("search_pages") or [] if isinstance(x, dict)}
    sp_prev = {x["page"]: x for x in p7.get("search_pages") or [] if isinstance(x, dict)}
    gain = sorted(((pg, x["impressions"] - sp_prev.get(pg, {}).get("impressions", 0)) for pg, x in sp_now.items()), key=lambda x: -x[1])[:3]
    short = lambda u: u.replace("https://liveworktoyama.com", "")
    reason_i = ("表示が増えたページ：" + "、".join(f"{short(pg)}（+{g}）" for pg, g in gain if g > 0) + "。") if prev and gain and gain[0][1] > 0 else ""
    if vi == "ダメ":
        loss = sorted(((pg, x["impressions"] - sp_now.get(pg, {}).get("impressions", 0)) for pg, x in sp_prev.items()), key=lambda x: -x[1])[:3]
        reason_i = ("表示が減ったページ：" + "、".join(f"{short(pg)}（-{g}）" for pg, g in loss if g > 0) + "。") if prev and loss and loss[0][1] > 0 else "前の7日間より表示が減りました。"
        last = [r.get("impressions") or 0 for r in sd[-7:]]
        if len(last) == 7 and last[-1] < 0.5 * sorted(last)[3]:
            reason_i += f"最新の日（{sd[-1]['date'][5:]}）は {last[-1]} 回と少なく、集計の途中の可能性があります。"
    elif sum(1 for pg in sp_now if "/jobs/" in pg) > sum(1 for pg in sp_prev if "/jobs/" in pg):
        reason_i += "求人の1件ずつのページ（Google のしごと検索用）が検索に出はじめています。"
    ctr_now = now_c / now_i if now_c is not None and now_i else None
    ctr_before = before_c / before_i if before_c is not None and before_i else None
    reason_c = ""
    if ctr_now is not None and ctr_before is not None:
        word = lambda n, b: "増え" if n > b else "減り" if n < b else "変わらず"
        reason_c = (f"表示は {before_i}→{now_i} 回で{word(now_i, before_i)}、クリックは {before_c}→{now_c} 回で{word(now_c, before_c)}ました。"
                    f"クリック率は {ctr_before*100:.1f}% → {ctr_now*100:.1f}% です。").replace("変わらずました", "変わりません").replace("変わらず、", "変わらず、")
        if now_i > before_i and ctr_now < ctr_before:
            reason_c += "増えた表示の多くが、まだクリックにつながっていません。題名・説明の見直しで伸ばせます（検索タブの「伸びしろのある言葉」）。"
        elif now_i < before_i and now_c < before_c:
            reason_c += "表示が減った分、クリックも減っています。"
    rows.append({"order": 3, "item": "検索からのクリック", "now": now_c, "before": before_c, "change_pct": pc, "verdict": vc, "period": period_c + "（2〜3日遅れ）", "reason": reason_c})
    rows.append({"order": 4, "item": "検索での表示回数", "now": now_i, "before": before_i, "change_pct": pi, "verdict": vi, "period": period_i + "（2〜3日遅れ）", "reason": reason_i or "大きな変化はありません。"})

    # 5-6. buttons
    ev = lambda w: {e["eventName"]: e["eventCount"] for e in w.get("events") or [] if isinstance(e, dict)}
    e_now, e_prev = ev(w7), ev(p7)
    ap = [x for x in w7.get("apply_clicks_by_page") or [] if isinstance(x, dict)]
    top = "、".join(f"{x['pagePath']}（{x['eventCount']}回）" for x in sorted(ap, key=lambda x: -x["eventCount"])[:2])
    for order, key, label, extra in ((5, "apply_click", "求人の応募ボタン", ("よく押されたページ：" + top + "。") if top else ""),
                                     (6, "cta_click", "企業向け・SNS のボタン", "企業からの問い合わせにつながる数字です。")):
        if prev:
            v, pct = _verdict(e_now.get(key, 0), e_prev.get(key, 0))
        else:
            v, pct = "データ不足", None
        rows.append({"order": order, "item": label, "now": e_now.get(key, 0), "before": e_prev.get(key, 0) if prev else None, "change_pct": pct, "verdict": v,
                     "period": f"直近7日（前は {prev_label} 時点の7日）" if prev else "直近7日", "reason": extra})

    # 7. articles published (target: 7 a week, one a day since 2027-01-02)
    days = lambda n: (gd - __import__("datetime").date.fromisoformat(n["date"])).days
    a_now = sum(1 for n in news if 0 <= days(n) < 7)
    a_prev = sum(1 for n in news if 7 <= days(n) < 14)
    v = "良好" if a_now >= 7 else "ダメ" if a_now < 4 else "横ばい"
    rows.append({"order": 7, "item": "記事の公開（目標 週7本）", "now": a_now, "before": a_prev, "change_pct": None, "verdict": v, "period": "直近7日",
                 "reason": "目標どおりです。" if a_now >= 7 else "2027-01-02 に毎日1本へ戻したところです。目標は週7本です。"})

    # 8. new job listings
    hw = json.loads((C / "jobs_auto/hellowork.json").read_text(encoding="utf-8"))["jobs"]
    open_jobs = [j for j in hw if j.get("status") == "open"]
    def age(j):
        try:
            return (gd - __import__("datetime").date.fromisoformat(str(j.get("published"))[:10])).days
        except ValueError:
            return 999
    j_now = sum(1 for j in open_jobs if 0 <= age(j) < 7)
    j_prev = sum(1 for j in open_jobs if 7 <= age(j) < 14)
    v, pct = _verdict(j_now, j_prev)
    if j_now == 0:
        v = "ダメ"
    rows.append({"order": 8, "item": "新しい求人（ハローワークの受付が7日以内）", "now": j_now, "before": j_prev, "change_pct": pct, "verdict": v, "period": "直近7日",
                 "reason": f"掲載中は {len(open_jobs):,} 件。" + ("新しい求人が入っていません。ジョブズゴーが 12/15 からこちらの読み取りを断っていて（403）、ハローワークの検索では既に載せた求人しか見つからないためです。企業への直接の声かけ（有料掲載・企業ページ）で補うのが近道です。" if j_now == 0 else "")})

    # overall
    judged = [r for r in rows if r["verdict"] in ("良好", "ダメ", "横ばい")]
    good = [r["item"] for r in judged if r["verdict"] == "良好"]
    bad = [r["item"] for r in judged if r["verdict"] == "ダメ"]
    main_v = rows[0]["verdict"]
    if main_v == "ダメ" or len(bad) > len(good):
        overall = "ダメ"
    elif main_v == "良好" or len(good) > len(bad) + 1:
        overall = "良好"
    else:
        overall = "横ばい"
    short_name = lambda s: s.split("（")[0]
    summary = (f"良い点：{'、'.join(map(short_name, good)) or 'なし'}。悪い点：{'、'.join(map(short_name, bad)) or 'なし'}。"
               f"いちばん大事な「読まれた訪問」は{rows[0]['verdict']}（{rows[0]['before']}→{rows[0]['now']}）。")
    rows.insert(0, {"order": 0, "item": "総合", "now": None, "before": None, "change_pct": None, "verdict": overall, "period": rows[0]["period"], "reason": summary})
    return rows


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
    jp_lp = (r28.get("japan") or {}).get("landing_pages")  # visits from Japan only: most of the others are bots
    lp = jp_lp if isinstance(jp_lp, list) else r28["landing_pages"] if isinstance(r28["landing_pages"], list) else []
    save("landing", [{"page": x["landingPage"], "sessions": x["sessions"], "engagement_rate": x["engagementRate"],
                      "avg_session_sec": round(x["averageSessionDuration"])} for x in lp], src + " (last 28 days, first page of each visit" + (", Japan only)" if isinstance(jp_lp, list) else ")"))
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
    def label(art):  # news ids start with the date; guide reels and the weekly news reel do not
        if art[:4].isdigit():
            return {"article": art[11:], "date": art[:10]}
        if art.startswith("week-"):
            return {"article": "今週のニュース3つ（動画）", "date": art[5:]}
        f = C / "reels" / f"{art.removeprefix('guide-')}.json"
        posted = json.loads(f.read_text(encoding="utf-8")).get("posted") if f.exists() else ""
        return {"article": f"{art.removeprefix('guide-')}（ガイド動画）", "date": str(posted or "")}

    for art, pid in fb.items():
        if not str(pid).startswith("skipped"):
            posts.append({**label(art), "platform": "Facebook", "url": f"https://www.facebook.com/{pid}"})
    for art, mid in ig.items():
        if str(mid).startswith("skipped"):
            continue
        url = ""
        try:
            req = urllib.request.Request(f"https://graph.facebook.com/v27.0/{mid}?fields=permalink", headers={"Authorization": "Bearer placeholder"})
            url = json.loads(urllib.request.urlopen(req, timeout=30).read()).get("permalink", "")
        except Exception:
            pass
        posts.append({**label(art), "platform": "Instagram", "url": url})
    save("social", sorted(posts, key=lambda p: (p["date"], p["platform"]), reverse=True), "content/social/ (posted by the site's tools)")
    # 9. verdict for the first page: good or bad this week, and why
    save("status", status_rows(m, snaps, news, posts), "Worked out by status_rows() in tools/dashboard_data.py from latest.json, the Monday snapshot about a week earlier, content/news and content/jobs_auto")
    # one file with every dataset, for upload to the dashboard (each dataset's loader picks its part)
    allf = {"generated": gen}
    for f in sorted(OUT.glob("*.json")):
        if f.name != "lwt-dashboard.json":
            allf[f.stem] = json.loads(f.read_text(encoding="utf-8"))["rows"]
    (OUT / "lwt-dashboard.json").write_text(json.dumps(allf, ensure_ascii=False) + "\n", encoding="utf-8")
    print("wrote", ", ".join(sorted(f.name for f in OUT.glob("*.json"))), "| metrics", gen)


if __name__ == "__main__":
    main()
