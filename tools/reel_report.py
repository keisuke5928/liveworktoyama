"""What works on our Instagram: likes and comments of every reel, by type. Run every morning before choosing the day's video. 2027-01-02

  python3 tools/reel_report.py        print the report and save docs/metrics/reels.json (numbers only, no names, no comment texts)

Views, shares, saves and countries need the permission instagram_manage_insights (the key has it since 2027-01-02).
Instagram gives the audience numbers a day or two late, and only for a part of the people.
"""
import datetime
import json
import statistics
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
G, IG = "https://graph.facebook.com/v27.0", "17841466716525932"
OUT = ROOT / "docs/metrics/reels.json"
# how a reel was made -> the name in the report (content/reels/<id>.json)
KINDS = ("cities", "versus", "race", "rank", "places", "explain", "talk", "map", "scenes", "images")
LABEL = {"cities": "町くらべ（cities）", "versus": "くらべる3D（versus）", "race": "レース（race）", "rank": "TOP 10（rank）", "places": "町のまとめ（places）",
         "explain": "解説アニメ（explain）", "talk": "しゃべるモノ（talk）", "map": "地図（map）", "film": "実写風・3D映像（film）", "scenes": "イラスト・図（scenes）",
         "images": "AI画像（images）", "weekly": "今週のニュース（weekly）", "news": "ニュース記事の動画", "other": "そのほか"}


def get(url):
    r = subprocess.run(["curl", "-s", "-m", "30", "-H", "Authorization: Bearer placeholder", url], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
    except ValueError:
        raise SystemExit("Instagram did not answer; choose from the last docs/metrics/reels.json")
    return d


def kind(slug):
    if slug.startswith("week-"):
        return "weekly"
    p = ROOT / f"content/reels/{slug.removeprefix('guide-')}.json"
    if p.exists():
        c = json.loads(p.read_text(encoding="utf-8"))
        if (c.get("map") or {}).get("film"):
            return "film"
        return next((k for k in KINDS if c.get(k)), "other")
    return "news" if (ROOT / "content/news" / slug).exists() else "other"


def audience():
    """Where the people are: countries, and how many are in Toyama (numbers only; only totals are saved)."""
    out = {}
    for name, metric in (("followers", "follower_demographics"), ("reached", "reached_audience_demographics")):
        for by in ("country", "city"):
            d = get(f"{G}/{IG}/insights?metric={metric}&period=lifetime&timeframe=this_month&metric_type=total_value&breakdown={by}")
            try:
                rows = {x["dimension_values"][0]: x["value"] for x in d["data"][0]["total_value"]["breakdowns"][0]["results"]}
            except (KeyError, IndexError):
                continue
            if by == "country":
                out[name] = {"total": sum(rows.values()), "countries": dict(sorted(rows.items(), key=lambda x: -x[1])[:10])}
            else:  # Instagram gives at most 45 cities, so a small number can be missing
                out.setdefault(name, {})["toyama_in_top_cities"] = sum(v for k, v in rows.items() if "Toyama" in k)
    d = get(f"{G}/{IG}/insights?metric=profile_views,website_clicks&period=day&metric_type=total_value")
    out["last_day"] = {x["name"]: x["total_value"]["value"] for x in d.get("data", [])}
    return out


def main():
    posted = {str(v): k for k, v in json.loads((ROOT / "content/social/instagram.json").read_text(encoding="utf-8")).items() if str(v).isdigit()}
    url, media = f"{G}/{IG}/media?fields=id,like_count,comments_count,timestamp,permalink&limit=100", []
    while url:
        d = get(url)
        if "error" in d:
            raise SystemExit("Instagram: " + d["error"]["message"])
        media += d["data"]
        url = (d.get("paging") or {}).get("next")
    now = datetime.datetime.now(datetime.timezone.utc)
    before = {r["ig"]: r for r in json.loads(OUT.read_text(encoding="utf-8"))["reels"]} if OUT.exists() else {}
    rows, insight = [], True
    for m in media:
        slug = posted.get(m["id"], "")
        age = (now - datetime.datetime.strptime(m["timestamp"], "%Y-%m-%dT%H:%M:%S%z")).total_seconds() / 86400
        r = {"ig": m["id"], "slug": slug, "kind": kind(slug), "posted": m["timestamp"][:10], "days": round(age, 1), "likes": m.get("like_count", 0),
             "comments": m.get("comments_count", 0), "link": m["permalink"]}
        r["new_likes"] = r["likes"] - before.get(m["id"], r)["likes"]
        if insight and age < 30:
            d = get(f"{G}/{m['id']}/insights?metric=views,reach,shares,saved")
            if "error" in d:
                insight = False
            else:
                r.update({x["name"]: x["values"][0]["value"] for x in d["data"]})
        rows.append(r)
    rows.sort(key=lambda r: -r["likes"])
    kinds = {}
    for r in rows:
        kinds.setdefault(r["kind"], []).append(r["likes"])
    table = sorted(({"kind": k, "label": LABEL.get(k, k), "reels": len(v), "median": statistics.median(v), "best": max(v)} for k, v in kinds.items()),
                   key=lambda x: (-x["median"], -x["best"]))
    for x in table:
        v = [r["views"] for r in rows if r["kind"] == x["kind"] and "views" in r]
        x["median_views"] = statistics.median(v) if v else None
    aud = audience() if insight else {}
    OUT.write_text(json.dumps({"generated": now.strftime("%Y-%m-%dT%H:%MZ"), "followers": get(f"{G}/{IG}?fields=followers_count").get("followers_count"),
                               "insights": insight, "audience": aud, "kinds": table, "reels": rows}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("型ごとの「いいね」（真ん中の値／最高／本数）と、直近30日の表示（真ん中の値）")
    for x in table:
        print(f"  {x['median']:>6g} / {x['best']:>4} / {x['reels']:>3}本  表示{x['median_views'] or '-'}  {x['label']}")
    print("よい動画の上位8本")
    for r in rows[:8]:
        extra = f" 表示{r['views']} シェア{r['shares']} 保存{r['saved']}" if "views" in r else ""
        print(f"  {r['likes']:>4}（+{r['new_likes']}） コメント{r['comments']}{extra} {r['posted']} {r['slug'] or '?'} [{r['kind']}]")
    print("直近7日で弱い動画（1日以上たって、いいね3以下）")
    for r in rows:
        if 1 <= r["days"] <= 7 and r["likes"] <= 3:
            print(f"  {r['likes']:>4} {r['posted']} {r['slug'] or '?'} [{r['kind']}]")
    for k, n in (("followers", "フォロワー"), ("reached", "今月届いた人")):
        if k in aud:
            print(f"{n}：{aud[k].get('total')}人  {aud[k].get('countries')}  うち富山県（上位の市町村の分だけ）{aud[k].get('toyama_in_top_cities')}人")
    if aud.get("last_day"):
        print(f"直近1日：プロフィールを見た {aud['last_day'].get('profile_views')}回、サイトへのリンクを押した {aud['last_day'].get('website_clicks')}回")
    if not insight:
        print("（表示・シェア・保存は、鍵に instagram_manage_insights がないので取れない）")


if __name__ == "__main__":
    main()
