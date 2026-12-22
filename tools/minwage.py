"""Minimum wage table for the guide minimum-wage-in-japan ("[[minwage]]" in its text). 2026-12-22

Data: content/minwage.json, from the ministry's list of all 47 prefectures (updated once a year, October to December).
Month and take-home are our estimates: 168 hours (8 hours x 21 days), same calculation as the take-home calculator.
"""
import json
from pathlib import Path

import paycalc

D = json.loads((Path(__file__).resolve().parent.parent / "content/minwage.json").read_text(encoding="utf-8"))
HOURS = 168
MARK = "[[minwage]]"
HEAD = {
    "en": ("Prefecture", "Per hour", "Month (168 h)", "Take-home", "from {d}"),
    "easy": ("けん", "1じかん", "1かげつ（168じかん）", "てどり", "{d}から"),
    "ja": ("都道府県", "時給", "月168時間", "手取り目安", "{d}から"),
    "vi": ("Tỉnh", "Một giờ", "Tháng (168 giờ)", "Thực nhận", "từ {d}"),
    "id": ("Prefektur", "Per jam", "Sebulan (168 jam)", "Gaji bersih", "mulai {d}"),
}


def table(lang, short_date):
    h = HEAD[lang]
    rows = ""
    for k, (yen, start) in sorted(D["rates"].items(), key=lambda x: -x[1][0]):
        name = paycalc.D["pref_names"][k][1 if lang in ("ja", "easy") else 0]
        month = yen * HOURS
        net = round(paycalc.compute(month, pref=k)["net"], -3)
        late = f' <small>({h[4].format(d=short_date(start, lang))})</small>' if start != D["from"] else ""
        rows += (f'<tr{" class=on" if k == "toyama" else ""}><th scope="row">{name}{late}</th><td><b>¥{yen:,}</b></td>'
                 f"<td>¥{month:,}</td><td>¥{net:,}</td></tr>")
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in h[:4]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
