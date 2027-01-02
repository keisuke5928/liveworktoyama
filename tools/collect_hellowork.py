#!/usr/bin/env python3
"""Collect and re-check Toyama job listings from Hello Work Internet Service (ハローワークインターネットサービス).

Usage: python3 tools/collect_hellowork.py                 # search + re-check, writes content/jobs_auto/hellowork.json
       python3 tools/collect_hellowork.py --recheck-max 300
       python3 tools/collect_hellowork.py --no-search    # only re-check listings we already show
       python3 tools/collect_hellowork.py --fill-apply   # re-check every listing whose way of applying is not read yet
       python3 tools/collect_hellowork.py --fill-missing # fetch workplace address, postal code and deadline when missing

What it does (CLAUDE.md chapter 6):
1. Searches public Hello Work listings with a work place in Toyama Prefecture for words such as 外国人・外国籍・国籍不問.
   A listing is kept only when its own text says foreign nationals can apply / are welcome / already work there
   (not, for example, when the company only describes a "foreign worker support" business).
2. Keeps listings first found on JobsGo's "外国人積極採用" category (their basis stays "JobsGo classification")
   and re-checks every listing on Hello Work itself. A listing that Hello Work no longer shows is removed.
3. Uses only listings whose employer name is public (公開範囲 1). Images and maps are never copied.

One request per second, with an honest User-Agent. Hello Work site policy (転載等について): show the source,
keep listings up to date, remove cancelled ones quickly, and show the site operator's name, address and phone number.
"""
import datetime
import html
import http.cookiejar
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect_jobs as cj  # noqa: E402  (shared helpers: CITIES, CATEGORY, QUALS, parse_pay, parse_hours, enrich)
import archive_listings as archive  # noqa: E402  (keep ended job/company URLs as notice pages)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "content/jobs_auto/hellowork.json"
SEED = ROOT / "content/jobs_auto/jobsgo.json"
UA = cj.UA
BASE = "https://www.hellowork.mhlw.go.jp/kensaku/GECA110010.do"
DETAIL_URL = (BASE + "?screenId=GECA110010&action=dispDetailBtn&kJNo={no}&kJKbn=1&jGSHNo=&fullPart=1"
              "&iNFTeikyoRiyoDtiID=&kSNo=&newArrival=&tatZngy=1&shogaiKbn=0")
# 2026-12-19: more words. The JobsGo seed stopped on 12/15, and the first six words found only known listings.
# A listing is still kept only when its own text says foreign nationals can apply (foreign_basis).
KEYWORDS = ["外国人", "外国籍", "国籍不問", "国籍問わず", "国籍を問わず", "留学生",
            "外国人材", "外国人スタッフ", "多国籍", "特定技能", "技能実習", "在留資格", "日本語能力",
            "ベトナム", "インドネシア", "フィリピン", "ミャンマー", "ネパール",
            "日本語能力試験", "ＪＬＰＴ", "JLPT"]  # 2026-12-22 owner: also list postings that only state a JLPT level
TOYAMA = "16"
MABA = ("infTkRiyoDantaiBtn,searchShosaiBtn,searchBtn,searchNoBtn,searchClearBtn,searchNoClearBtn,"
        "searchNoClearBtn_mobile,dispDetailBtn,kyujinhyoBtn,checkedKyujinViewBtn,checkedKyujinhyoIppanBtn,"
        "checkedKyujinhyoDsBtn,changeSearchCond")
OWN_TEXT = ("hw_text", "hw_jlpt")  # listings kept because of the posting's own words
RECHECK_DAYS = 3  # Hello Work asks for listings to be kept current; check each one at least every 3 days

# Fields of the job form whose text may state that foreign nationals can apply. The company's business
# description (事業内容) is left out: "we support foreign workers" there says nothing about this job.
TEXT_FIELDS = {
    "kjTkjk": "求人に関する特記事項", "shigotoNy": "仕事の内容", "jgshKaraNoMsg": "事業所からのメッセージ",
    "kaishaNoTokucho": "会社の特長", "sksu": "職種", "sntaNoOboShorui": "応募書類等", "selectTkjk": "選考に関する特記事項",
    "hynaKikntNoNy": "必要な経験等", "hynaPc": "必要なPCスキル", "sntaTatFukiJk": "賃金に関する特記事項",
    "fukuriKoseiNoNy": "福利厚生の内容", "shgJiknTkjk": "就業時間に関する特記事項",
}
FOREIGN = r"外国|国籍|留学生"
POSITIVE = (r"歓迎|応募可|応募も可|応募可能|応募ＯＫ|応募OK|ＯＫ|OK|可能です|も可|不問|問わず|問いません|活躍|在籍|働いて|就労中|"
            r"採用実績|雇用実績|受入実績|受け入れ実績|ビザ取得|ビザ申請|ビザサポート|ビザのサポート|日本語能力|日本語でのコミュニケーション|N[1-5]|Ｎ[１-５]")
JLPT_CONDITION = r"(?:日本語能力試験|JLPT|ＪＬＰＴ)[^NＮ]{0,12}[NＮ][1-5１-５].{0,8}(?:以上|相当|必要|必須|程度)"
NEGATIVE = r"不可|できません|お断り|日本国籍|対象外|ご遠慮"


def today_jst():
    return datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date().isoformat()


OPENER = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def get(url, data=None):
    body = urllib.parse.urlencode(data, doseq=True).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, headers={"User-Agent": UA, "Accept-Language": "ja"})
    for attempt in range(3):
        try:
            with OPENER.open(req, timeout=60) as r:
                page = r.read().decode("utf-8", "ignore")
            time.sleep(1)
            return page
        except Exception:
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))


def past_term(published, today):
    """True when the usual term of a listing (to the end of the second month after it was accepted) is over."""
    if not published:
        return False
    (y, m), (ty, tm) = (map(int, d.split("-")[:2]) for d in (published, today))
    return (ty * 12 + tm) - (y * 12 + m) > 2


def plain(s):
    s = re.sub(r"<br\s*/?>", "\n", s or "")
    s = html.unescape(re.sub(r"<[^>]+>", "", s))
    return re.sub(r"[ \t　]+", " ", s).strip()


def field(page, fid):
    m = re.search(r'id="ID_%s"[^>]*>(.*?)</(?:div|span|td|p|a)>' % fid, page, re.S)
    return plain(m.group(1)) if m else ""


def hidden_inputs(page):
    form = {}
    for m in re.finditer(r'<input type="hidden"[^>]*>', page):
        tag = m.group(0)
        n = re.search(r'name="([^"]+)"', tag)
        v = re.search(r'value="([^"]*)"', tag)
        if n:
            form.setdefault(n.group(1), []).append(html.unescape(v.group(1)) if v else "")
    return form


# ---------- search ----------

def parse_results(page):
    """Rows of a result page: job number, place, title, employer, pay, hours, type, publication scope, date."""
    rows = []
    for no in re.findall(r'name="listKjNo\d+" value="(\d{13})"', page):
        i = page.find(f"kJNo={no}")
        if i < 0:
            continue
        start = page.rfind("受付年月日", 0, i)
        block = page[start:i + 200]
        t = plain(block).replace("\n", " ")
        g = lambda rx: (re.search(rx, t).group(1).strip() if re.search(rx, t) else "")  # noqa: E731
        rows.append({
            "no": f"{no[:5]}-{no[5:]}",
            "received": g(r"受付年月日\s*：?\s*(\d{4}年\d{1,2}月\d{1,2}日)"),
            "place": g(r"就業場所\s+(\S+)"),
            "title": g(r"職種\s+(.*?)\s+職種解説"),
            "employer": g(r"事業所名\s+(.*?)\s+就業場所"),
            "pay": g(r"賃金\s*（手当等を含む）\s*(.*?)\s+就業時間"),
            "hours": g(r"就業時間\s+(.*?)\s+休日"),
            "type": g(r"(フル|パート)\s+富山県") or g(r"\s(フル|パート)\s"),
            "scope": g(r"公開範囲\s+(\S+)"),
        })
    return rows


def search(keyword):
    first = get(BASE + "?action=initDisp&screenId=GECA110010")
    form = {"screenId": "GECA110010", "action": "", "kjKbnRadioBtn": "1", "todohukenHidden": TOYAMA,
            "freeWordInput": keyword, "freeWordRadioBtn": "0", "searchBtn": " 検索する", "maba_vrbs": MABA,
            "kyujinkensu": "0", "summaryDisp": "false", "searchInitDisp": "0", "preCheckFlg": "false", "searchClear": "0"}
    del first
    page = get(BASE, form)
    total = re.search(r'name="kyujinkensu" value="(\d+)"', page)
    total = int(total.group(1)) if total else 0
    rows = parse_results(page)
    pages = 1
    while len(rows) < total and pages < 60:
        f = hidden_inputs(page)
        f.update({"fwListNaviBtnNext": "次へ＞", "fwListNaviSortTop": "1", "fwListNaviDispTop": "30",
                  "fwListNaviSortBtm": "1", "fwListNaviDispBtm": "30", "action": ""})
        page = get(BASE, f)
        more = [r for r in parse_results(page) if r["no"] not in {x["no"] for x in rows}]
        if not more:
            break
        rows += more
        pages += 1
    print(f"search {keyword}: {total} hits, {len(rows)} read", file=sys.stderr)
    return total, rows


# ---------- detail ----------

def clip(s, k):
    """Up to about 70 letters around position k, starting after a comma or space and marked with … where it is cut."""
    a = max(0, k - 30)
    if a:
        m = re.search(r"[、，, ]", s[a:k])
        a = a + m.end() if m else a
    b = min(len(s), k + 40)
    if b < len(s):
        m = list(re.finditer(r"[、，, ]", s[k + 10:b]))
        b = k + 10 + m[-1].start() if m else b
    return ("…" if a else "") + s[a:b] + ("…" if b < len(s) else "")


def foreign_basis(page):
    """The first sentence in the job's own text that says foreign nationals can apply. None if there is none."""
    for fid, label in TEXT_FIELDS.items():
        # Hello Work breaks lines after 30 letters, even inside a word: join those lines again
        txt = re.sub(r"(?m)^([^\r\n]{30})\r?\n(?=[^\s・＊※★●○◆■])", r"\1", field(page, fid))
        for sent in re.split(r"[。\n！!]", txt):
            if re.search(FOREIGN, sent) and re.search(POSITIVE, sent) and not re.search(NEGATIVE, sent):
                s = re.sub(r"\s+", " ", sent).strip(" ・※◎〇○●■□【】")
                if len(s) > 70:
                    s = clip(s, re.search(FOREIGN, s).start())
                return {"field": label, "text": s}
    return None


def jlpt_basis(page):
    """A JLPT level set as a condition of the job ("日本語能力試験N3相当以上が必要"). It is not a statement that foreign
    nationals are welcome, so it has its own kind and the site shows only the condition (owner, 2026-12-22)."""
    for fid, label in TEXT_FIELDS.items():
        if fid == "shigotoNy":  # duties may mention other people's test levels
            continue
        for sent in re.split(r"[。\n！!]", field(page, fid)):
            if re.search(JLPT_CONDITION, sent) and not re.search(NEGATIVE, sent):
                s = re.sub(r"\s+", " ", sent).strip(" ・※◎〇○●■□【】")
                return {"kind": "hw_jlpt", "field": label, "text": s[:70]}
    return None


def apply_info(page):
    """How to apply, from the posting's own fields (2027-01-02): online by oneself or through Hello Work, papers, steps.
    Names and phone numbers of the person in charge are never read."""
    online = field(page, "onlinJishuOboUktkKahi")
    if online not in ("可", "不可"):
        return {}  # not stated, or Hello Work changed its page: say nothing
    papers = field(page, "oboShoruitou")
    # "selectHoho" is used twice: first for a small label at the top ("書類選考なし"), then for the real field
    i = page.rfind('id="ID_selectHoho"')
    steps = unicodedata.normalize("NFKC", field(page[i - 1:], "selectHoho")) if i > 0 else ""
    n = re.search(r"面接\(予定(\d+)回\)", steps)
    return {
        "online": online == "可",
        "letter": "紹介状" in papers,
        "resume": "履歴書" in papers,
        "photo": "写真" in papers,
        "career": "職務経歴書" in papers,
        "interviews": int(n.group(1)) if n else (1 if "面接" in steps else 0),
        "screening": "書類選考" in steps,
        "test": "試験" in steps,
    }


def parse_detail(page):
    if "該当する情報は見つかりませんでした" in page or 'id="ID_kjNo"' not in page:
        return None
    lic = " ".join(field(page, f) for f in ("menkyoShikakuNy", "hynaMenkyoShikaku", "FutsuMenkyo", "menkyoShikaku", "hynaKiknt", "hynaKikntNoNy"))
    req = lic if "必須" in lic else ""
    quals = [k for k, rx in cj.QUALS if re.search(rx, req)]
    age = field(page, "nenreiSegn")
    age = "不問" if "不問" in age or "なし" in age else field(page, "nenreiSegnHanni")
    bonus = re.search(r"計\s*([\d.]+)\s*ヶ?か?月分", field(page, "shoyoMaeNendoKeisu") or field(page, "shoyoMaeNendoJisseki") or "")
    ins = field(page, "knyHoken")
    fb = foreign_basis(page)
    all_text = " ".join(field(page, f) for f in TEXT_FIELDS)
    jl = re.search(r"(?:日本語能力試験|JLPT|ＪＬＰＴ)[^NＮ]{0,12}([NＮ][1-5１-５])", all_text) or re.search(r"([NＮ][1-5１-５])以上", all_text)
    jlpt = jl.group(1).translate(str.maketrans("Ｎ１２３４５", "N12345")) if jl and re.search(FOREIGN + "|日本語", all_text) else ""
    hol = re.search(r"(\d+)", field(page, "nenkanKjsu"))
    ot = re.search(r"(\d+)", field(page, "thkinJkgiRodoJn"))
    emp = re.search(r"([\d,]+)", field(page, "jgisKigyoZentai"))
    founded = field(page, "setsuritsuNen")
    y = re.search(r"(\d{4})", founded)
    if not y:  # 平成7年 / 昭和50年 / 令和2年
        m = re.search(r"(明治|大正|昭和|平成|令和)\s*(\d+|元)", founded)
        if m:
            base = {"明治": 1867, "大正": 1911, "昭和": 1925, "平成": 1988, "令和": 2018}[m.group(1)]
            y = str(base + (1 if m.group(2) == "元" else int(m.group(2))))
        else:
            y = ""
    else:
        y = y.group(1)
    weekly = re.search(r"週休二日制[：:]\s*(\S+)", plain(page))
    return {
        "detail": {
            "quals": quals,
            "age": age[:20],
            "holidays": int(hol.group(1)) if hol else None,
            "weekly2": weekly.group(1) if weekly else "",
            "overtime": int(ot.group(1)) if ot and field(page, "jkgiRodoJn") == "あり" else 0,
            "bonus": float(bonus.group(1)) if bonus else None,
            "raise": field(page, "shokyuSd") == "あり",
            "commute": "あり" in field(page, "tsknTat") or "実費" in field(page, "tsknTat"),
            "housing": field(page, "nkj"),
            "social_ins": all(x in ins for x in ("健康保険", "厚生年金")),
            "foreign_text": bool(fb),
            "jlpt": jlpt,
            "employees": int(emp.group(1).replace(",", "")) if emp else None,
            "founded": y,
            "website": cj.norm_url(field(page, "hp")),
            "apply": apply_info(page),
        },
        "basis": fb or jlpt_basis(page),
        "employer": re.sub(r"\s+", " ", re.sub(r"画像あり|画像有", "", field(page, "jgshMei"))).strip(),
        "place": field(page, "shgBsJusho"),
        "postal": field(page, "shgBsYubinNo"),
        "place_kind": field(page, "shgBs"),
        "office_place": field(page, "szci"),
        "office_postal": field(page, "szciYbn"),
        "title": field(page, "sksu"),
        "pay": field(page, "chgn"),
        "hours": " ".join(field(page, f"shgJn{i}") for i in (1, 2, 3)),
        "kind": field(page, "kjKbn"),
        "employment": field(page, "koyoKeitai"),
        "received": field(page, "uktkYmd"),
        "office": field(page, "juriAtsh"),
        "deadline": field(page, "shkiKigenHi"),
    }


def ymd(s):
    m = re.search(r"(\d{4})年(\d{1,2})月(\d{1,2})日", s or "")
    return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}" if m else None


def postal_code(s):
    """Japanese postal code as 930-0161. Empty when Hello Work did not publish one."""
    trans = str.maketrans("０１２３４５６７８９－ー−", "0123456789---")
    m = re.search(r"(\d{3})-?(\d{4})", (s or "").translate(trans))
    return f"{m.group(1)}-{m.group(2)}" if m else ""


def workplace_line(s):
    """First line of the Hello Work workplace address. Facility names on later lines are not the street."""
    line = re.split(r"[\r\n]+", s or "")[0]
    return re.sub(r"\s+", " ", line).strip()


def workplace_from_detail(d):
    """Workplace address and postal code from the job form. Use the office address only when the form says they are the same."""
    place = workplace_line(d.get("place"))
    postal = postal_code(d.get("postal"))
    same = "事業所所在地と同じ" in (d.get("place_kind") or "")
    if same and not place:
        place = workplace_line(d.get("office_place"))
    if same and not postal:
        postal = postal_code(d.get("office_postal"))
    return place, postal


def apply_workplace(j, d):
    place, postal = workplace_from_detail(d)
    if place:
        j["place"] = place
    if postal:
        j["postal_code"] = postal
    deadline = ymd(d.get("deadline"))
    if deadline:
        j["valid_through"] = deadline
    return j


def schema_fields_missing(j):
    return not (j.get("place") and j.get("postal_code") and j.get("valid_through"))


def employment(kind, emp, title):
    s = f"{emp} {title}"
    if "派遣" in s:
        return "dispatch"
    if "パート" in kind or re.search(r"パート|アルバイト", title):
        return "part_time"
    if "正社員" in emp and "以外" not in emp:
        return "full_time"
    if "無期" in emp:
        return "full_time"
    return "contract"


def hours_text(s):
    s = re.sub(r"[（(]\d[）)]", " ", s)
    return cj.parse_hours(s.replace("時", "時").replace("〜", "〜"))


def job_from_detail(no, d, today):
    place, postal = workplace_from_detail(d)
    city = next((v for k, v in cj.CITIES.items() if k in (place or d.get("place") or "")), None)
    if not city or not (place or d.get("place") or "").startswith("富山県"):
        return None
    title = d["title"]
    cat = next((c for c, rx in cj.CATEGORY if re.search(rx, title)), "other")
    job = {
        "id": "hw-" + no,
        "status": "open",
        "title_ja": title[:80],
        "employer_ja": d["employer"][:80],
        "region": city,
        "category": cat,
        "employment": employment(d["kind"], d["employment"], title),
        "pay": cj.parse_pay(d["pay"]),
        "hours": hours_text(d["hours"]),
        "published": ymd(d["received"]),
        "hellowork_no": no,
        "hellowork_office": d["office"],
        "source_url": DETAIL_URL.format(no=no.replace("-", "")),
        "basis": {"kind": "hw_text", **d["basis"]},
        "checked": today,
        "valid_through": ymd(d["deadline"]),
        "official_url": "",
    }
    if place:
        job["place"] = place
    if postal:
        job["postal_code"] = postal
    return job


# ---------- main ----------

def load():
    if OUT.exists():
        return json.loads(OUT.read_text(encoding="utf-8"))
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    jobs = []
    for j in seed["jobs"]:
        if not j.get("hellowork_no"):
            continue
        j = dict(j)
        j["jobsgo_url"] = j["source_url"]
        j["source_url"] = DETAIL_URL.format(no=j["hellowork_no"].replace("-", ""))
        j["basis"] = {"kind": "jobsgo", "date": seed["collected"]}
        jobs.append(j)
    print(f"seeded {len(jobs)} listings from JobsGo (classified {seed['collected']})", file=sys.stderr)
    return {"source": "Hello Work Internet Service", "collected": seed["collected"], "jobs": jobs}


def main():
    today = today_jst()
    data = load()
    prev_jobs = [dict(j) for j in data["jobs"]]
    jobs = {j["hellowork_no"]: j for j in data["jobs"]}
    details = json.loads(cj.DETAILS.read_text(encoding="utf-8")) if cj.DETAILS.exists() else {}
    recheck_days = int(sys.argv[sys.argv.index("--recheck-days") + 1]) if "--recheck-days" in sys.argv else RECHECK_DAYS
    recheck_max = int(sys.argv[sys.argv.index("--recheck-max") + 1]) if "--recheck-max" in sys.argv else 900
    seen_in_search = set()
    added = closed = 0
    searched_ok = False
    fill_missing = "--fill-missing" in sys.argv

    if fill_missing:
        missing = [j for j in jobs.values() if schema_fields_missing(j)]
        print(f"listings missing workplace or deadline: {len(missing)}", file=sys.stderr)
        filled = gone = 0
        for i, j in enumerate(missing):
            no = j["hellowork_no"]
            try:
                d = parse_detail(get(DETAIL_URL.format(no=no.replace("-", ""))))
            except Exception as e:
                print(f"fill {no}: {e}", file=sys.stderr)
                continue
            if not d:
                del jobs[no]
                details.pop(j["id"], None)
                gone += 1
                continue
            apply_workplace(j, d)
            filled += 1
            if i % 100 == 0:
                print(f"  {i}/{len(missing)}", file=sys.stderr)
        print(f"filled {filled}, removed (no longer on Hello Work): {gone}", file=sys.stderr)
        out = sorted(jobs.values(), key=lambda j: (j.get("published") or "", j["id"]), reverse=True)
        if len(out) < 20:
            print("Too few listings; keeping the old file.", file=sys.stderr)
            sys.exit(1)
        if gone:
            cj.DETAILS.write_text(json.dumps(details, ensure_ascii=False, indent=0), encoding="utf-8")
        data = {"source": "Hello Work Internet Service (ハローワークインターネットサービス)",
                "collected": data.get("collected", today), "jobs": out}
        OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        archive.update_from_hellowork(prev_jobs, out, closed_on=today)
        print(f"saved {len(out)} listings to {OUT.relative_to(ROOT)}", file=sys.stderr)
        return

    if "--no-search" not in sys.argv:
        hits = {}
        for kw in KEYWORDS:
            try:
                _, rows = search(kw)
            except Exception as e:
                print(f"search {kw}: {e}", file=sys.stderr)
                continue
            searched_ok = True
            for r in rows:
                hits.setdefault(r["no"], r)
        for no, r in hits.items():
            if not r["place"].startswith("富山県") or (r["scope"] and not r["scope"].startswith("１")):
                continue
            seen_in_search.add(no)
            if no in jobs:
                j = jobs[no]
                if not schema_fields_missing(j):
                    if j.get("basis", {}).get("kind") == "jobsgo":
                        j["checked"] = today  # still listed on Hello Work today
                    continue
                try:
                    d = parse_detail(get(DETAIL_URL.format(no=no.replace("-", ""))))
                except Exception as e:
                    print(f"detail {no}: {e}", file=sys.stderr)
                    continue
                if d:
                    apply_workplace(j, d)
                    if j.get("basis", {}).get("kind") == "jobsgo":
                        j["checked"] = today
                continue
            try:
                d = parse_detail(get(DETAIL_URL.format(no=no.replace("-", ""))))
            except Exception as e:
                print(f"detail {no}: {e}", file=sys.stderr)
                continue
            if not d or not d["basis"] or not d["employer"]:
                continue
            j = job_from_detail(no, d, today)
            if not j:
                continue
            jobs[no] = j
            details[j["id"]] = d["detail"]
            added += 1
        print(f"new listings with a foreign-applicant statement: {added}", file=sys.stderr)

    # Re-check listings not confirmed recently (oldest first). Removed or changed listings are handled here.
    due = sorted((j for j in jobs.values() if j["hellowork_no"] not in seen_in_search
                  and (datetime.date.fromisoformat(today) - datetime.date.fromisoformat(j.get("checked", "2000-01-01"))).days >= recheck_days),
                 key=lambda j: j.get("checked", ""))[:recheck_max]
    if any(j.get("basis", {}).get("kind") in OWN_TEXT for j in jobs.values()):
        due += [j for j in jobs.values() if j.get("basis", {}).get("kind") in OWN_TEXT and j["hellowork_no"] in seen_in_search
                and j.get("checked") != today][:200]
    # A Hello Work listing ends on the last day of the second month after its month (October -> 31 December), so many
    # disappear at once on the 1st. Check those today too, even if they were confirmed only a day or two ago.
    picked = {j["hellowork_no"] for j in due}
    due += [j for j in jobs.values() if j["hellowork_no"] not in picked and j["hellowork_no"] not in seen_in_search
            and past_term(j.get("published"), today) and j.get("checked", "")[:7] < today[:7]]
    if "--fill-apply" in sys.argv:
        due = [j for j in jobs.values() if "apply" not in details.get(j["id"], {})]
    print(f"listings to re-check: {len(due)}", file=sys.stderr)
    for i, j in enumerate(due):
        no = j["hellowork_no"]
        try:
            d = parse_detail(get(DETAIL_URL.format(no=no.replace("-", ""))))
        except Exception as e:
            print(f"recheck {no}: {e}", file=sys.stderr)
            continue
        if not d:
            del jobs[no]
            details.pop(j["id"], None)
            closed += 1
            continue
        if j.get("basis", {}).get("kind") in OWN_TEXT:
            if not d["basis"]:
                del jobs[no]  # the statement about foreign applicants was removed
                details.pop(j["id"], None)
                closed += 1
                continue
            j["basis"] = {"kind": "hw_text", **d["basis"]}
        elif d["basis"] and d["basis"].get("kind") != "hw_jlpt":
            j["basis"] = {"kind": "hw_text", **d["basis"], "jobsgo_date": j.get("basis", {}).get("date", "")}
        j["checked"] = today
        apply_workplace(j, d)
        j["pay"] = cj.parse_pay(d["pay"]) or j.get("pay")
        j["hours"] = hours_text(d["hours"]) or j.get("hours", "")
        details[j["id"]] = {**details.get(j["id"], {}), **{k: v for k, v in d["detail"].items() if v not in (None, "", [])},
                            "foreign_text": d["detail"]["foreign_text"]}
        if i % 100 == 0:
            print(f"  {i}/{len(due)}", file=sys.stderr)
    print(f"removed (no longer on Hello Work): {closed}", file=sys.stderr)

    out = sorted(jobs.values(), key=lambda j: (j.get("published") or "", j["id"]), reverse=True)
    if len(out) < 20:
        print("Too few listings; keeping the old file.", file=sys.stderr)
        sys.exit(1)
    cj.DETAILS.write_text(json.dumps(details, ensure_ascii=False, indent=0), encoding="utf-8")
    if "--no-sites" not in sys.argv:
        cj.enrich(out, today)  # company websites and recruiting pages (every 30 days per company)
    data = {"source": "Hello Work Internet Service (ハローワークインターネットサービス)",
            "collected": today if (searched_ok or due) else data["collected"], "jobs": out}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    archive.update_from_hellowork(prev_jobs, out, closed_on=today)
    print(f"saved {len(out)} listings to {OUT.relative_to(ROOT)}", file=sys.stderr)


if __name__ == "__main__":
    main()
