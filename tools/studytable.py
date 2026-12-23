"""Japanese language school table for the guide study-in-toyama ("[[study-schools]]" in its text). 2026-12-23

Fees are the totals each school shows on its own page or PDF (checked 2026-12-23). Look again every
February and September, when the schools publish new outlines.
"""
MARK = "[[study-schools]]"
SCHOOLS = (  # name per script, city, 1.5-year course (October), 2-year course (April), application fee
    ({"ja": "富山国際学院", "easy": "とやま こくさい がくいん", "en": "Toyama International Academy"}, "toyama", 1_167_300, 1_516_000, 22_000),
    ({"ja": "富山情報ビジネス専門学校 日本語学科", "easy": "とやま じょうほうビジネス せんもんがっこう", "en": "Toyama College of Business and Information Technology (Bit)"}, "imizu", 1_140_000, 1_430_000, 20_000),
    ({"ja": "ICA国際会話学院 魚津校（2027年4月開校予定）", "easy": "ICA うおづこう（2027ねん 4がつ から）", "en": "ICA Uozu (opens April 2027)", "vi": "ICA Uozu (mở tháng 4/2027)", "id": "ICA Uozu (buka April 2027)"}, "uozu", 1_205_500, 1_570_000, 20_000),
)
CITY = {"toyama": ("Toyama City", "とやまし", "富山市", "TP. Toyama", "Kota Toyama"), "imizu": ("Imizu", "いみずし", "射水市", "Imizu", "Imizu"),
        "uozu": ("Uozu", "うおづし", "魚津市", "Uozu", "Uozu")}
LANGS = ("en", "easy", "ja", "vi", "id")
HEAD = {
    "en": ("School", "1.5 years (October start)", "2 years (April start)", "Application fee"),
    "easy": ("がっこう", "1ねんはん（10がつ から）", "2ねん（4がつ から）", "もうしこみの おかね"),
    "ja": ("学校", "1年6か月（10月入学）", "2年（4月入学）", "選考料"),
    "vi": ("Trường", "1,5 năm (nhập học tháng 10)", "2 năm (nhập học tháng 4)", "Phí xét hồ sơ"),
    "id": ("Sekolah", "1,5 tahun (mulai Oktober)", "2 tahun (mulai April)", "Biaya pendaftaran"),
}


def table(lang):
    i = LANGS.index(lang)
    rows = "".join(f'<tr><th scope="row">{n.get(lang, n["en"])}<br><small>{CITY[c][i]}</small></th><td><b>¥{a:,}</b></td><td><b>¥{b:,}</b></td><td>¥{f:,}</td></tr>'
                   for n, c, a, b, f in SCHOOLS)
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in HEAD[lang]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
