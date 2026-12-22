"""Pay in Toyama, counted from our own open Hello Work listings, for the guide pay-in-toyama. 2026-12-23

Rebuilt with every build, so the numbers follow the morning job update. {words} in the guide text are filled by fill().
"middle" = median: half of the listings are higher, half are lower.
"""
import statistics as st

import paycalc

HEAD = {
    "en": ("Job", "Listings", "Pay from", "Pay up to"),
    "easy": ("しごと", "かず", "ひくい ほう", "たかい ほう"),
    "ja": ("職種", "求人数", "下限のまん中", "上限のまん中"),
    "vi": ("Công việc", "Số tin", "Từ", "Đến"),
    "id": ("Pekerjaan", "Lowongan", "Mulai", "Sampai"),
}
MIN_N = 15  # fewer listings than this do not show a typical amount


def _rows(jobs, per):
    g = {}
    for j in jobs:
        p = j.get("pay") or {}
        if p.get("per") == per and p.get("min"):
            g.setdefault(j.get("category", "other"), []).append((p["min"], p.get("max") or p["min"]))
    return g


def _mid(v):
    return int(round(st.median(v)))


def fill(jobs, details):
    """Replace {name} words in the guide text."""
    month, hour = _rows(jobs, "month"), _rows(jobs, "hour")
    m = [x[0] for v in month.values() for x in v]
    h = [x[0] for v in hour.values() for x in v]
    d = [details[j["id"]] for j in jobs if j["id"] in details]
    bonus = [x["bonus"] for x in d if x.get("bonus")]
    hol = [x["holidays"] for x in d if x.get("holidays")]
    f = lambda n: f"{n:,}"
    mid = _mid(m)
    words = {"n": f(len(jobs)), "month_n": f(len(m)), "hour_n": f(len(h)), "month_mid": f(mid), "hour_mid": f(_mid(h)),
             "net": f(round(paycalc.compute(mid)["net"], -3)), "housing_n": f(sum("あり" in (x.get("housing") or "") for x in d)),
             "bonus_n": f(len(bonus)), "bonus_mid": f"{st.median(bonus):g}", "holidays_mid": f(_mid(hol))}

    def one(s):
        for k, v in words.items():
            s = s.replace("{" + k + "}", v)
        return s
    return one


def table(jobs, per, lang, name):
    h = HEAD[lang]
    rows = ""
    for cat, v in sorted(_rows(jobs, per).items(), key=lambda x: -len(x[1])):
        if len(v) < MIN_N or cat == "other":
            continue
        rows += (f'<tr><th scope="row"><a href="/{lang}/jobs/search/?cat={cat}">{name(cat)}</a></th><td>{len(v):,}</td>'
                 f"<td><b>¥{_mid([x[0] for x in v]):,}</b></td><td>¥{_mid([x[1] for x in v]):,}</td></tr>")
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in h) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
