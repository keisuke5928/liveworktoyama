#!/usr/bin/env python3
"""Weekly Facebook post: new job listings in Toyama that say foreign nationals can apply.

  python3 tools/post_jobs_weekly.py --dry-run   # show the post
  python3 tools/post_jobs_weekly.py             # post once per ISO week (Saturday morning run)

Facts only, from content/jobs_auto/hellowork.json (Hello Work listings re-checked within 3 days).
No ranking words such as "recommended" or "right for you" (CLAUDE.md 6-7, 6-10-10). Readers apply on the
original page; we do not receive applications. Posted weeks are recorded in content/social/facebook_jobs.json.
The Page token is added by the network proxy (same as tools/post_facebook.py).
"""
import datetime
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "content/jobs_auto/hellowork.json"
LOG = ROOT / "content/social/facebook_jobs.json"
API = "https://graph.facebook.com/v27.0"
SITE = "https://liveworktoyama.com"
UTM = "?utm_source=facebook&utm_medium=social&utm_campaign=jobs_weekly"
CAT = {"manufacturing": "🏭 Factory", "care": "🧑‍⚕️ Care", "hotel": "🏨 Hotel", "food": "🍱 Food", "agriculture": "🌾 Farm/fish",
       "construction": "🏗️ Construction", "logistics": "🚚 Logistics", "retail": "🛒 Shop", "office": "💼 Office", "other": "🔧 Other"}
EMP = {"full_time": "Full-time", "part_time": "Part-time", "contract": "Contract", "dispatch": "Agency"}
CITY = {"toyama_city": "Toyama City", "takaoka": "Takaoka", "uozu": "Uozu", "himi": "Himi", "namerikawa": "Namerikawa",
        "kurobe": "Kurobe", "tonami": "Tonami", "oyabe": "Oyabe", "nanto": "Nanto", "imizu": "Imizu", "funahashi": "Funahashi",
        "kamiichi": "Kamiichi", "tateyama": "Tateyama", "nyuzen": "Nyuzen", "asahi": "Asahi"}
PER = {"month": "/month", "hour": "/hour", "day": "/day", "year": "/year"}


def pay(p):
    if not p or not p.get("min"):
        return ""
    x = f"¥{p['min']:,}" + (f"–{p['max']:,}" if p.get("max") and p["max"] != p["min"] else "")
    return x + PER.get(p.get("per"), "")


def message():
    today = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date()
    data = json.loads(DATA.read_text(encoding="utf-8"))
    live = [j for j in data["jobs"] if (today - datetime.date.fromisoformat(j["checked"])).days <= 3]
    since = (today - datetime.timedelta(days=7)).isoformat()
    new = [j for j in live if (j.get("published") or "") >= since]
    stated = [j for j in new if (j.get("basis") or {}).get("kind") == "hw_text"]
    picks = (stated + [j for j in new if j not in stated])[:5]
    lines = [f"🧭 Toyama job listings for foreign applicants — week of {today:%b %d}",
             f"{len(live):,} listings, all re-checked on Hello Work in the last 3 days. New this week: {len(new)}.", ""]
    for j in picks:
        bits = [CAT.get(j["category"], "🔧"), EMP.get(j["employment"], ""), CITY.get(j["region"], ""), pay(j.get("pay"))]
        lines.append(" · ".join(b for b in bits if b))
        lines.append(f"   {j['title_ja'][:40]}（{j['employer_ja'][:24]}）")
        if (j.get("basis") or {}).get("kind") == "hw_text":
            lines.append(f"   ✔ The posting says: 「{j['basis']['text'][:40]}」")
        elif (j.get("basis") or {}).get("kind") == "hw_jlpt":
            lines.append(f"   Japanese level in the posting: 「{j['basis']['text'][:40]}」 (it does not say if foreign applicants are welcome)")
    lines += ["", f"🔎 Search by town, job type and pay: {SITE}/en/jobs/search/{UTM}",
              f"🇯🇵 日本語: {SITE}/ja/jobs/{UTM}",
              "",
              "やさしい にほんご：とやまけんの「がいこくじんも おうぼ できる」しごとの じょうほうです。おうぼは もとの ページから して ください。",
              "Apply on the original job page (Hello Work or the company). We list jobs; we do not introduce or pass on applications. "
              "Check that your status of residence allows the job before you apply.",
              "", "#Toyama #JobsInJapan #富山 #求人 #外国人歓迎 #ViecLamNhatBan #LowonganJepang"]
    return "\n".join(lines), len(new)


def main():
    msg, n_new = message()
    week = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).strftime("%G-W%V")
    if "--dry-run" in sys.argv:
        print(msg)
        return 0
    log = json.loads(LOG.read_text(encoding="utf-8")) if LOG.exists() else {}
    if week in log:
        print(f"already posted for {week}")
        return 0
    if n_new == 0:
        print("no new listings this week; nothing posted")
        return 0
    data = urllib.parse.urlencode({"message": msg, "link": f"{SITE}/en/jobs/{UTM}"}).encode()
    req = urllib.request.Request(f"{API}/me/feed", data=data, headers={"Authorization": "Bearer placeholder"})
    with urllib.request.urlopen(req, timeout=60) as r:
        pid = json.loads(r.read().decode()).get("id")
    log[week] = pid
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"posted {week}: {pid}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
