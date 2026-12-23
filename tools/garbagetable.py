"""Garbage bag table of the 15 municipalities for the guide garbage-sorting ("[[garbage-towns]]" in its text). 2026-12-23

Each row comes from the municipality's own page (the link in the row), read on 2026-12-23. An empty time means
the page does not show one time for the whole municipality. Toyama City starts paid bags in October 2027: look again
in July and September 2027 (docs/運用ノート.md).
"""
MARK = "[[garbage-towns]]"
LANGS = ("en", "easy", "ja", "vi", "id")
# names (en/vi/id, easy, ja), bag kind, latest time, languages of the official guide, official page
TOWNS = (
    ("Toyama City", "とやまし", "富山市", "toyama", "8:00", "en zh ko pt ru vi id", "https://www.city.toyama.lg.jp/kurashi/gomi/1010228/1010230/1005542.html"),
    ("Takaoka", "たかおかし", "高岡市", "shared", "8:30", "en zh pt vi", "https://www.city.takaoka.toyama.jp/soshiki/kankyoseisakuka/2/1/4/2/4976.html"),
    ("Imizu", "いみずし", "射水市", "own", "8:00", "en zh pt ru ur vi", "https://www.city.imizu.toyama.jp/guide/svGuideDtl.aspx?servno=37229"),
    ("Himi", "ひみし", "氷見市", "shared", "", "", "https://www.city.himi.toyama.jp/gyosei/benri_service/gomi_kensaku/4773.html"),
    ("Tonami", "となみし", "砺波市", "own", "", "en zh pt vi", "https://www.city.tonami.lg.jp/info/56833p/"),
    ("Oyabe", "おやべし", "小矢部市", "shared", "", "en zh pt vi", "https://www.city.oyabe.toyama.jp/kurashi/1002145/1002146/1002153/1002158.html"),
    ("Nanto", "なんとし", "南砺市", "own", "", "en", "https://www.city.nanto.toyama.jp/kurashi-tetsuzuki/gomi-kankyo-pets/5/2810.html"),
    ("Uozu", "うおづし", "魚津市", "own", "8:00", "en zh vi", "https://www.city.uozu.toyama.jp/guide/svGuideDtl.aspx?servno=12686"),
    ("Namerikawa", "なめりかわし", "滑川市", "clear", "8:00", "en zh vi", "https://www.city.namerikawa.toyama.jp/kurashi/2/1/2068.html"),
    ("Kurobe", "くろべし", "黒部市", "own", "8:00", "", "https://www.city.kurobe.toyama.jp/category/page.aspx?servno=692"),
    ("Nyuzen", "にゅうぜんまち", "入善町", "own", "8:30", "", "https://www.town.nyuzen.toyama.jp/gyosei/kurashi_tetsuzuki/gomi_kankyo_petto/kateigomi/2703.html"),
    ("Asahi", "あさひまち", "朝日町", "own", "", "", "https://www.town.asahi.toyama.jp/soshiki/jumin_kodomo/kankyo/3286.html"),
    ("Kamiichi", "かみいちまち", "上市町", "free", "", "", "https://www.town.kamiichi.toyama.jp/page/7056.html"),
    ("Tateyama", "たてやままち", "立山町", "clear", "8:00", "", "https://www.town.tateyama.toyama.jp/benrinaservice/gomi_recycle/2748.html"),
    ("Funahashi", "ふなはしむら", "舟橋村", "free", "", "", "https://www.vill.funahashi.toyama.jp/living_guide_new/05.html"),
)
HEAD = {
    "en": ("Where", "Bag for burnable garbage", "Official guide in"),
    "easy": ("まち", "もやせる ごみの ふくろ", "ガイドの ことば"),
    "ja": ("市町村", "燃やせるごみの袋", "公式の外国語資料"),
    "vi": ("Nơi", "Túi cho rác cháy được", "Hướng dẫn chính thức bằng"),
    "id": ("Tempat", "Kantong sampah bakar", "Panduan resmi dalam"),
}
BY = {"en": "by {t}", "easy": "あさ {t}まで", "ja": "朝{t}まで", "vi": "trước {t} sáng", "id": "sebelum {t} pagi"}
BAGS = {
    "toyama": ("Clear or semi-clear bag. <b>Paid bag from October 2027</b>", "とうめい・はんとうめいの ふくろ。<b>2027ねん 10がつから おかねが いる ふくろ</b>",
               "透明・半透明の袋。<b>2027年10月から有料の指定袋</b>", "Túi trong hoặc bán trong. <b>Từ tháng 10/2027: túi trả phí</b>",
               "Kantong bening atau semi-bening. <b>Mulai Oktober 2027: kantong berbayar</b>"),
    "shared": ("<b>Paid bag</b> (same bag in Takaoka, Himi and Oyabe). 45 L: ¥300 for 10", "<b>おかねが いる ふくろ</b>（たかおか・ひみ・おやべは おなじ）。45L 10まい 300えん",
               "<b>有料の指定袋</b>（高岡・氷見・小矢部は共通）。45L 10枚300円", "<b>Túi trả phí</b> (Takaoka, Himi, Oyabe dùng chung). 45 L: 300 yên/10 túi",
               "<b>Kantong berbayar</b> (sama di Takaoka, Himi, Oyabe). 45 L: ¥300 per 10"),
    "own": ("<b>Paid bag</b> chosen by the city or town", "<b>おかねが いる ふくろ</b>（まちの きまった ふくろ）", "<b>有料の指定袋</b>",
            "<b>Túi trả phí</b> do địa phương quy định", "<b>Kantong berbayar</b> yang ditentukan kota"),
    "clear": ("No paid bag. A bag you can see into is OK", "おかねが いる ふくろは ない。なかが みえる ふくろ", "有料の袋はなし。中身の見える袋でよい",
              "Không có túi trả phí. Dùng túi nhìn thấy bên trong", "Tidak ada kantong berbayar. Pakai kantong yang isinya terlihat"),
    "free": ("No paid bag. See the official page", "おかねが いる ふくろは ない。まちの ページを みてください", "有料の袋はなし。出し方は公式ページで",
             "Không có túi trả phí. Xem trang chính thức", "Tidak ada kantong berbayar. Lihat halaman resmi"),
}
WORDS = {
    "en": ("English", "えいご", "英語", "tiếng Anh", "Inggris"), "zh": ("Chinese", "ちゅうごくご", "中国語", "Trung", "Tionghoa"),
    "ko": ("Korean", "かんこくご", "韓国語", "Hàn", "Korea"), "pt": ("Portuguese", "ポルトガルご", "ポルトガル語", "Bồ Đào Nha", "Portugis"),
    "ru": ("Russian", "ロシアご", "ロシア語", "Nga", "Rusia"), "vi": ("Vietnamese", "ベトナムご", "ベトナム語", "Việt", "Vietnam"),
    "id": ("Indonesian", "インドネシアご", "インドネシア語", "Indonesia", "Indonesia"), "ur": ("Urdu", "ウルドゥーご", "ウルドゥー語", "Urdu", "Urdu"),
}
NONE = ("Japanese page", "にほんごの ページ", "日本語のページ", "Trang tiếng Nhật", "Halaman bahasa Jepang")


def table(lang):
    i = LANGS.index(lang)
    sep = "、" if lang in ("easy", "ja") else ", "
    rows = ""
    for en, easy, ja, bag, time, langs, url in TOWNS:
        name = {"easy": easy, "ja": ja}.get(lang, {"vi": "TP. Toyama", "id": "Kota Toyama"}.get(lang, en) if en == "Toyama City" else en)
        by = f"<small>{BY[lang].format(t=time)}</small>" if time else ""
        words = sep.join(WORDS[x][i] for x in langs.split()) or NONE[i]
        rows += (f'<tr><th scope="row">{name}{by}</th><td>{BAGS[bag][i]}</td>'
                 f'<td><a class="cellink" href="{url}" target="_blank" rel="noopener" aria-label="{name}: {words}">{words}</a></td></tr>')
    return ('<div class="tscroll"><table class="paytable minwage towns"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in HEAD[lang]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
