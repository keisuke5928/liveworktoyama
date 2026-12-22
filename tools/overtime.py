"""Overtime pay table for the guide overtime-pay-in-japan ("[[overtime]]" in its text). 2026-12-23

Legal minimum rates (MHLW): overtime +25%, over 60 hours a month +50%, legal day off +35%, 22:00-5:00 +25%.
"""
MARK = "[[overtime]]"
WAGES = (1119, 1200, 1300, 1400, 1500, 1800, 2000)
HEAD = {
    "en": ("Normal hour", "Overtime", "Overtime at night", "Day off", "20 h overtime"),
    "easy": ("ふつう", "ざんぎょう", "よるの ざんぎょう", "やすみの ひ", "ざんぎょう 20じかん"),
    "ja": ("ふつうの1時間", "残業", "深夜の残業", "法定休日", "残業20時間"),
    "vi": ("Giờ thường", "Tăng ca", "Tăng ca đêm", "Ngày nghỉ", "20 giờ tăng ca"),
    "id": ("Jam biasa", "Lembur", "Lembur malam", "Hari libur", "Lembur 20 jam"),
}


def table(lang):
    yen = lambda w, pct: f"¥{(w * pct + 50) // 100:,}"
    rows = "".join(f'<tr{" class=on" if w == 1119 else ""}><th scope="row">¥{w:,}</th><td><b>{yen(w, 125)}</b></td><td>{yen(w, 150)}</td>'
                   f"<td>{yen(w, 135)}</td><td>{yen(w * 20, 125)}</td></tr>" for w in WAGES)
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in HEAD[lang]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
