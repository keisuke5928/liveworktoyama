#!/usr/bin/env python3
"""Decides the daily improvement from the numbers, and checks whether earlier ones worked (CLAUDE.md 12-7).

  python3 tools/improve.py plan                 # what to do today: checks due, then ranked candidates
  python3 tools/improve.py record --kind search --title "..." --why "..." --pages guides/pay-slip,/ja/towns/kurobe/ --metric search
  python3 tools/improve.py close <id> --result good|flat|bad|unknown --note "..."

The log is docs/improvements.json. Only totals from docs/metrics are used, no personal data.
--pages: "guides/<slug>" means all languages, "/ja/..." one page, "/en/employers" (no slash at the end) a whole section.
"""
import argparse
import datetime
import json
import re
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / "docs/improvements.json"
HOST = "https://liveworktoyama.com"
LANGS = ("en", "easy", "ja", "vi", "id")
KINDS = {
    "search": "検索でクリックされる題名・説明・答え方",
    "content": "新しいガイド・記事の補強（読者の悩み、季節）",
    "reading": "読みやすさ・使いやすさ・見た目",
    "business": "企業向けページ・コラム・掲載への導線（収益）",
    "social": "SNS の投稿・動画の質、シェア",
    "quality": "表示速度・リンク切れ・自動化の仕組み",
    "benchmark": "読者の多い他サイトを参考にした新しい機能・ページ",
}
METRICS = ("search", "views", "engaged", "apply", "cta")
REST_DAYS = 14   # a page is left alone this long after a change, so its effect can be seen
CHECK_DAYS = 16  # Search Console numbers are 2-3 days late
CTR = [0, .28, .15, .10, .07, .05, .04, .03, .025, .02, .018]  # rough click rate by position


def load(p, default=None):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def rows(x):
    return x if isinstance(x, list) else []


def today():
    return datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date()


def days_since(iso, now):
    return (now - datetime.date.fromisoformat(iso)).days


def path_of(url):
    p = url.replace(HOST, "")
    return p if p.endswith("/") else p + "/"


def matches(key, path):
    if key.startswith("/"):
        return path == key if key.endswith("/") else path.startswith(key + "/")
    return bool(re.fullmatch(r"/(?:%s)/%s/" % ("|".join(LANGS), re.escape(key.strip("/"))), path))


def measure(m, pages):
    """The last 7 days: search and views for these pages (the whole site without pages), and the site totals."""
    w = m["last7d"]
    sp, sections = rows(w.get("search_pages")), {s["section"]: s for s in rows(w.get("search_by_section"))}
    out = {"clicks": 0, "impressions": 0, "views": 0}
    if not pages:
        for s in sections.values():
            out["clicks"] += s["clicks"]
            out["impressions"] += s["impressions"]
    whole = [k for k in pages if k in sections]
    for k in whole:
        out["clicks"] += sections[k]["clicks"]
        out["impressions"] += sections[k]["impressions"]
    rest = [k for k in pages if k not in whole]
    hit = [p for p in sp if any(matches(k, path_of(p["page"])) for k in rest)]
    out["clicks"] += sum(p["clicks"] for p in hit)
    out["impressions"] += sum(p["impressions"] for p in hit)
    if hit:
        imp = sum(p["impressions"] for p in hit) or 1
        out["position"] = round(sum(p["position"] * p["impressions"] for p in hit) / imp, 1)
    out["views"] = sum(p["screenPageViews"] for p in rows(w.get("pages")) if not pages or any(matches(k, path_of(p["pagePath"])) for k in pages))
    ev = {e["eventName"]: e["eventCount"] for e in rows(w.get("events"))}
    out.update(engaged=(rows(w.get("totals")) or [{}])[0].get("engagedSessions", 0), apply=ev.get("apply_click", 0), cta=ev.get("cta_click", 0),
               site_clicks=sum(s["clicks"] for s in sections.values()), site_impressions=sum(s["impressions"] for s in sections.values()))
    jp = w.get("japan") or {}  # visits from Japan only, without the bots (from 2026-12-23)
    if isinstance(jp.get("totals"), list) and isinstance(jp.get("pages"), list):
        out["engaged_jp"] = (jp["totals"] or [{}])[0].get("engagedSessions", 0)
        out["views_jp"] = sum(p["screenPageViews"] for p in jp["pages"] if not pages or any(matches(k, path_of(p["pagePath"])) for k in pages))
    return out


def judge(entry, now):
    """good / flat / bad / unknown. Small numbers are never called a success or a failure."""
    a, b = entry["baseline"], now
    key = {"search": "clicks"}.get(entry["metric"], entry["metric"])
    if key + "_jp" in a and key + "_jp" in b:
        key += "_jp"
    x, y = a.get(key, 0), b.get(key, 0)
    if key == "clicks" and max(x, y) < 10:
        x, y, key = a["impressions"], b["impressions"], "impressions"
        if max(x, y) < 100:
            return "unknown", f"検索の表示 {x}→{y}。数が少なく、まだ判断できない"
        base = a.get("site_impressions") or 0
        trend = b.get("site_impressions", 0) / base if base else 1
        verdict = "good" if y >= 1.3 * x * max(trend, 1) else "bad" if y <= .5 * x * min(trend, 1) else "flat"
        if verdict == "good" and b["clicks"] <= a["clicks"]:
            verdict = "flat"
        return verdict, f"検索の表示 {x}→{y}、クリック {a['clicks']}→{b['clicks']}（サイト全体の表示は {trend:.1f}倍）"
    if max(x, y) < 10:
        return "unknown", f"{key} {x}→{y}。数が少なく、まだ判断できない"
    verdict = "good" if y >= 1.2 * x else "bad" if y <= .6 * x else "flat"
    return verdict, f"{key} {x}→{y}"


def expected_ctr(pos):
    return CTR[min(max(round(pos), 1), 10)] if pos <= 10.5 else .025  # page 2: what it could get at about 8th


def candidates(m, log, now):
    """[(score, kind, page key, what the numbers say)]; score is roughly the clicks a month that are being missed."""
    out = []
    w = m["last28d"]
    resting = [k for e in log for k in e["pages"] if days_since(e["date"], now) < REST_DAYS]

    def rest(path):
        return any(matches(k, path) or k == path.rstrip("/") for k in resting)
    queries = {}
    for q in rows(w.get("search_query_pages")):
        queries.setdefault(path_of(q["page"]), []).append(q)
    for p in rows(w.get("search_pages")):
        path = path_of(p["page"])
        if p["impressions"] < 20 or p["position"] > 25 or rest(path) or re.search(r"/(?:jobs|employers)/[^/]+/$", path):
            continue
        missed = p["impressions"] * expected_ctr(p["position"]) - p["clicks"]
        if missed > 1:
            words = "、".join(f"「{q['query']}」{q['impressions']}回" for q in sorted(queries.get(path, []), key=lambda q: -q["impressions"])[:4])
            out.append((missed, "business" if path.startswith("/business/") else "search", path,
                        f"28日で表示 {p['impressions']}・クリック {p['clicks']}・平均 {p['position']}位" + (f"。検索語：{words}" if words else "")))
    for s in rows(w.get("search_by_section")):
        if re.fullmatch(r"/\w+/(?:employers|jobs|towns)", s["section"]) and s["impressions"] >= 200 and not rest(s["section"] + "/"):
            missed = s["impressions"] * .025 - s["clicks"]
            if missed > 2:
                out.append((missed, "search", s["section"], f"この種類の{s['pages']}ページ合計で28日の表示 {s['impressions']}・クリック {s['clicks']}。1ページずつでなく型（題名・説明の作り方）を直す"))
    for p in rows(w.get("hint_low_engagement")):
        path = path_of(p["landingPage"]) if p["landingPage"].startswith("/") else ""
        if path and not rest(path) and p["averageSessionDuration"] >= 5:  # under 5 seconds on average is mostly bots
            out.append((p["sessions"] * (.5 - p["engagementRate"]) / 4, "reading", path,
                        f"入口になった {p['sessions']}回のうち、読まれたのは {p['engagementRate']:.0%}。最初の画面を見直す"))
    prev = [load(f) for f in sorted((ROOT / "docs/metrics/history").glob("*.json")) if 5 <= days_since(f.stem, now) <= 11]
    if prev:
        before = {path_of(p["page"]): p for p in rows(prev[-1]["last7d"].get("search_pages"))}
        after = {path_of(p["page"]): p for p in rows(m["last7d"].get("search_pages"))}
        for path, p in before.items():
            drop = p["clicks"] - after.get(path, {}).get("clicks", 0)
            if drop >= 3 and not rest(path):
                out.append((drop * 4, "search", path, f"週のクリックが {p['clicks']}→{p['clicks'] - drop} に減った。題名・順位・内容の古さを確かめる"))
    return sorted(out, key=lambda x: -x[0])


def kind_order(log, now):
    """Kinds that have waited longest come first, so the work does not become titles every day."""
    last = {}
    for e in log:
        d = days_since(e["date"], now)
        last[e["kind"]] = min(d, last.get(e["kind"], 999))
    return sorted(((last.get(k, 999), k) for k in KINDS), key=lambda x: -x[0])


def due_dates(now):
    """Rows of "期限つきの案内の見直し日" that are due and not marked 済."""
    text = (ROOT / "docs/運用ノート.md").read_text(encoding="utf-8")
    return [r.strip("| ").replace(" | ", "：") for r in re.findall(r"^\| \d{4}-\d{2}-\d{2} \|.*$", text, re.M)
            if r[2:12] <= now.isoformat() and "済" not in r]


def old_guides(now):
    out = []
    for f in (ROOT / "content/guides").glob("*/meta.json"):
        c = load(f).get("checked")
        if c and days_since(c, now) >= 60:
            out.append((days_since(c, now), f.parent.name))
    return sorted(out, reverse=True)[:5]


def plan(m, log, now):
    print(f"# 今日の改善の材料（{now}、数字は {m['generated']} 取得）")
    if m["generated"] != now.isoformat():
        print("!! 数字が今日のものではない。GitHub Actions の Fetch site metrics を実行してからやり直す")
    sd = [r["impressions"] for r in m.get("search_daily") or [] if isinstance(r, dict)]
    base = sorted(sd[-9:-2])[3] if len(sd) >= 9 else 0  # the middle day of the week before the last two days
    if base >= 50 and max(sd[-2:]) < base * 0.4:  # both days, so one slow day does not ring (2026-12-26)
        print(f"!! 検索の表示が急に減っている：最近2日 {sd[-2:]}、その前の週のまん中 {base}。ほかの改善より先に search_days_by_section（どの種類のページが減ったか）と、"
              "Search Console の「手動による対策」「セキュリティの問題」（オーナーが見る）を確かめる")
    print("\n## 1. 前の改善の答え合わせ（bad は元に戻すか、別の直し方にする）")
    due = [e for e in log if not e.get("result") and days_since(e["check_from"], now) >= 0]
    for e in due:
        v, text = judge(e, measure(m, e["pages"]))
        print(f"- {e['id']} {e['title']}：{v}。{text}。戻すとき：{e.get('undo') or 'git log で確かめる'}")
    print("" if due else "今日が期限のものはない")
    done = [e for e in log if e.get("result")]
    if done:
        tally = {}
        for e in done:
            tally.setdefault(e["kind"], []).append(e["result"])
        print("これまでの結果：" + "、".join(f"{k} 良{v.count('good')}・変化なし{v.count('flat')}・悪{v.count('bad')}・不明{v.count('unknown')}" for k, v in tally.items()))
    dates = due_dates(now)
    print("\n## 2. 期限が来た案内\n" + ("\n".join("- " + r for r in dates) or "なし"))
    links, phones = load(ROOT / "docs/metrics/links.json", {}), load(ROOT / "docs/metrics/phones.json", {})
    # The checks run on Mondays: leave out what was fixed since (no longer in the files, or checked by hand)
    texts = {p: p.read_text(encoding="utf-8") for p in {ROOT / w for g in (*links.get("gone", {}).values(), *links.get("moved", {}).values()) for w in g["files"]} if p.exists()}
    for k in ("gone", "moved"):
        links[k] = {u: v for u, v in links.get(k, {}).items() if any(u in texts.get(ROOT / w, "") for w in v["files"])}
    done = (ROOT / "tools/phone_check.py").read_text(encoding="utf-8")
    phones["look"] = {n: w for n, w in phones.get("look", {}).items() if f'"{n}":' not in done}
    broken = [f"- リンク切れ {u}（{len(v['files'])}ファイル）" for k in ("gone", "moved") for u, v in links.get(k, {}).items()]
    broken += [f"- 公式ページで見つからない電話番号 {n}（{w[0]} など{len(w)}ファイル）" for n, w in phones.get("look", {}).items()]
    print("\n## 2-2. リンク切れと電話番号（先に直す）\n" + ("\n".join(broken) or "なし"))
    print("\n## 3. 数字から見た候補（点数は、28日で取りこぼしているクリックの目安）")
    for score, kind, page, text in candidates(m, log, now)[:12]:
        print(f"- {score:.0f}点 [{kind}] {page} … {text}")
    print("\n## 4. 種類の偏り（長くやっていないものほど上）")
    for d, k in kind_order(log, now):
        print(f"- {k}（{KINDS[k]}）：" + ("まだ記録なし" if d == 999 else f"{d}日前"))
    old = old_guides(now)
    if old:
        print("\n## 5. 確認日が60日以上前のガイド\n" + "\n".join(f"- {s}（{d}日前）" for d, s in old))


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("plan")
    r = sub.add_parser("record")
    r.add_argument("--kind", choices=KINDS, required=True)
    r.add_argument("--metric", choices=METRICS, required=True)
    for a in ("title", "why"):
        r.add_argument("--" + a, required=True)
    r.add_argument("--pages", default="")
    r.add_argument("--undo", default="", help="PR number or how to undo")
    c = sub.add_parser("close")
    c.add_argument("id")
    c.add_argument("--result", choices=("good", "flat", "bad", "unknown"), required=True)
    c.add_argument("--note", default="")
    a = ap.parse_args()
    m, log, now = load(ROOT / "docs/metrics/latest.json"), load(LOG, []), today()
    if a.cmd == "plan":
        return plan(m, log, now)
    if a.cmd == "record":
        pages = [p for p in re.split(r"[\s,]+", a.pages) if p]
        n = sum(1 for e in log if e["date"] == now.isoformat()) + 1
        log.append({"id": f"{now}-{n}", "date": now.isoformat(), "kind": a.kind, "title": a.title, "why": a.why, "pages": pages, "metric": a.metric,
                    "undo": a.undo, "check_from": (now + datetime.timedelta(days=CHECK_DAYS)).isoformat(), "baseline": measure(m, pages)})
        print("recorded", log[-1]["id"], log[-1]["baseline"])
    else:
        e = next((e for e in log if e["id"] == a.id), None)
        if not e:
            sys.exit(f"no such id: {a.id}")
        e.update(result=a.result, note=a.note, closed=now.isoformat(), after=measure(m, e["pages"]))
        print("closed", a.id, a.result)
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
