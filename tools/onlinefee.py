"""Window and online fees for the guide online-residence-application ("[[online-fee]]" in its text). 2026-12-23

Source: Immigration Services Agency 11_00107.html (online) and 16-3.html (window). The online total
includes the payment fee (330 yen, or 550 yen from 3 years). Change the text of the guide too.
"""
MARK = "[[online-fee]]"
FEES = (  # window, online with the payment fee
    (10_000, 10_330), (18_000, 15_330), (25_000, 21_330), (33_000, 27_330), (48_000, 42_330), (64_000, 56_550), (75_000, 65_550),
)
PERIOD = {
    "en": ("3 months or less", "Over 3, up to 6 months", "Over 6 months, under 1 year", "1 year", "Over 1, under 3 years", "3 to under 5 years", "5 years or more"),
    "easy": ("3かげつ まで", "6かげつ まで", "1ねん より みじかい", "1ねん", "3ねん より みじかい", "5ねん より みじかい", "5ねん いじょう"),
    "ja": ("3月以下", "3月超6月以下", "6月超1年未満", "1年", "1年超3年未満", "3年以上5年未満", "5年以上"),
    "vi": ("Đến 3 tháng", "Trên 3 đến 6 tháng", "Trên 6 tháng, dưới 1 năm", "1 năm", "Trên 1, dưới 3 năm", "Từ 3 đến dưới 5 năm", "Từ 5 năm"),
    "id": ("Sampai 3 bulan", "Lebih dari 3 sampai 6 bulan", "Lebih dari 6 bulan, kurang dari 1 tahun", "1 tahun", "Lebih dari 1, kurang dari 3 tahun", "3 sampai kurang dari 5 tahun", "5 tahun atau lebih"),
}
HEAD = {
    "en": ("Period granted", "Office", "Online (total)", "Diff."),
    "easy": ("もらえる きかん", "まどぐち", "オンライン（ぜんぶで）", "ちがい"),
    "ja": ("許可される期間", "窓口", "オンライン（合計）", "差額"),
    "vi": ("Thời hạn được cấp", "Tại quầy", "Trực tuyến (tổng)", "Chênh lệch"),
    "id": ("Masa yang diizinkan", "Di loket", "Online (total)", "Selisih"),
}


def table(lang):
    rows = "".join(f'<tr><th scope="row">{p}</th><td>¥{w:,}</td><td><b>¥{o:,}</b></td><td>{"+" if o > w else "−"}¥{abs(o - w):,}</td></tr>'
                   for p, (w, o) in zip(PERIOD[lang], FEES))
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in HEAD[lang]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
