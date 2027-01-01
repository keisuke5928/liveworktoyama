"""Companies in Toyama that want to hire foreign students: a table on /<lang>/students/#companies, and short addresses for our videos. 2027-01-02

Source: Toyama Prefecture's list (PDF, September 2026). A new list comes out about every September: change ROWS and SEEN.
The links are the companies' own sites (found on the prefecture's job site, opened on 2027-01-02); "" = no site found.
We do not pass on applications. No names or phone numbers of the people in charge.
"""
PDF = "https://www.pref.toyama.jp/documents/57078/2026toyamakenryuugakuseisekkyokusaiyoukigyou.pdf"
SEEN = "2027-01-02"
LANGS = ("en", "easy", "ja", "vi", "id")
SHORT = {  # what people type after a video: liveworktoyama.com/<word>/ opens the page in their language
    "list": ("students/", "companies"),
    "pay": ("guides/pay-in-toyama/", ""),
    "calc": ("take-home-pay/", ""),
}
CITY = {"toyama": ("Toyama City", "とやまし", "富山市", "TP. Toyama", "Kota Toyama"), "takaoka": ("Takaoka", "たかおかし", "高岡市", "Takaoka", "Takaoka"),
        "imizu": ("Imizu", "いみずし", "射水市", "Imizu", "Imizu"), "namerikawa": ("Namerikawa", "なめりかわし", "滑川市", "Namerikawa", "Namerikawa"),
        "kurobe": ("Kurobe", "くろべし", "黒部市", "Kurobe", "Kurobe"), "nyuzen": ("Nyuzen", "にゅうぜんまち", "入善町", "Nyuzen", "Nyuzen"),
        "nanto": ("Nanto", "なんとし", "南砺市", "Nanto", "Nanto"), "oyabe": ("Oyabe", "おやべし", "小矢部市", "Oyabe", "Oyabe")}
JOB = {
    "it": ("IT engineer", "ITエンジニア", "システム・ITエンジニア", "Kỹ sư IT", "Insinyur IT"),
    "car": ("Car mechanic", "くるまの せいび", "自動車整備", "Sửa chữa ô tô", "Mekanik mobil"),
    "care": ("Care worker", "かいご", "介護", "Chăm sóc người cao tuổi", "Perawat lansia (kaigo)"),
    "phone": ("Phone shop staff", "けいたいショップ", "携帯ショップの接客・販売", "Nhân viên cửa hàng điện thoại", "Staf toko ponsel"),
    "site": ("Construction site manager", "こうじの かんり", "建設の施工管理", "Quản lý công trường", "Pengawas konstruksi"),
    "many": ("Engineers, sales, office", "ぎじゅつ、えいぎょう、じむ", "技術・営業・事務など", "Kỹ thuật, kinh doanh, văn phòng", "Teknik, penjualan, kantor"),
    "machine": ("Machining, assembly", "きかいの かこう・くみたて", "機械加工・組立", "Gia công, lắp ráp máy", "Permesinan, perakitan"),
    "plastic": ("Development, quality", "かいはつ、ひんしつ", "開発・品質保証", "Phát triển, chất lượng", "Pengembangan, mutu"),
    "design": ("Design, quality", "せっけい、ひんしつ", "設計・品質保証", "Thiết kế, chất lượng", "Desain, mutu"),
    "sales": ("Technical sales", "ぎじゅつの えいぎょう", "技術営業", "Kinh doanh kỹ thuật", "Penjualan teknis"),
    "lab": ("Chemical analysis", "かがくの ぶんせき", "化学分析", "Phân tích hóa học", "Analisis kimia"),
    "rd": ("Research (medicine)", "くすりの けんきゅう", "研究開発（医薬品）", "Nghiên cứu (dược phẩm)", "Riset (obat)"),
    "food": ("Restaurants (career job)", "レストラン（しゃいん）", "飲食店の総合職", "Nhà hàng (nhân viên chính thức)", "Restoran (karyawan tetap)"),
    "hotel": ("Hotel staff", "ホテル", "ホテル職", "Nhân viên khách sạn", "Staf hotel"),
    "shop": ("Clothes shop staff", "ふくの みせ", "衣料品の販売", "Bán hàng thời trang", "Staf toko pakaian"),
    "garden": ("Gardener", "にわの しごと", "造園", "Làm vườn cảnh quan", "Tukang taman"),
    "stone": ("Stone work", "いしの しごと", "石材の加工・取付", "Gia công đá", "Pengerjaan batu"),
    "weld": ("Welder", "ようせつ", "溶接", "Thợ hàn", "Tukang las"),
    "electric": ("Electrician", "でんきの こうじ", "電気設備", "Thợ điện", "Teknisi listrik"),
    "interp": ("Factory office, interpreter (Indonesian)", "こうじょうの じむ、つうやく（インドネシアご）", "生産庶務・通訳（インドネシア語）", "Văn phòng nhà máy, phiên dịch (tiếng Indonesia)", "Kantor pabrik, penerjemah (bahasa Indonesia)"),
    "teach": ("English teacher", "えいごの せんせい", "英会話講師", "Giáo viên tiếng Anh", "Guru bahasa Inggris"),
}
TALK = ("Daily conversation", "にちじょうかいわ", "日常会話", "Giao tiếp hằng ngày", "Percakapan sehari-hari")
ROWS = (  # English name, Japanese name, city, job, Japanese (talk = daily conversation), hired before, site
    ("AWS Co., Ltd.", "AWS株式会社", "toyama", "it", "talk", 1, "https://awsnet.co.jp/"),
    ("Netz Toyota Toyama", "ネッツトヨタ富山株式会社", "toyama", "car", "talk", 1, "https://www.netz-toyama.co.jp/"),
    ("Umemoto Kensetsu Kogyo", "梅本建設工業株式会社", "nanto", "site", "talk", 0, "https://uken.jp/"),
    ("Oura Denki Doboku", "大浦電気土木株式会社", "namerikawa", "electric", "talk", 0, "https://ooura-dd.jp/"),
    ("Tateyama Noen", "株式会社立山農園", "toyama", "garden", "talk", 0, ""),
    ("Fujita Sekiso", "藤田石装株式会社", "toyama", "stone", "talk", 0, "https://www.fujita-stone.co.jp/"),
    ("Pia", "株式会社ピア", "toyama", "car", "N4", 0, "https://www.pureg.jp/"),
    ("Hokuriku Mazda", "株式会社北陸マツダ", "toyama", "car", "N4+", 0, "https://hokuriku.mazda.co.jp/"),
    ("Nissan Toyama", "日産富山株式会社", "toyama", "car", "N3", 1, "https://ns-toyama.nissan-dealer.jp/top.html"),
    ("Shikinokai", "医療法人社団志貴野会", "takaoka", "care", "N3+", 1, "https://www.sunvery-group.com/"),
    ("Joytel", "株式会社ジョイテル", "takaoka", "phone", "N3+", 1, "https://www.joy-tel.co.jp/"),
    ("Shinko Motors", "新光モータース株式会社", "toyama", "car", "N2–N3", 0, "https://www.shinkoo-m.co.jp/"),
    ("Choju Medical", "長寿メディカル株式会社", "nyuzen", "care", "N2", 1, ""),
    ("Kyoritsu Maintenance", "株式会社共立メンテナンス", "toyama", "hotel", "N2", 1, "https://www.kyoritsugroup.co.jp/"),
    ("Joyfull", "株式会社ジョイフル", "toyama", "food", "N2", 1, "https://www.joyfull.co.jp/"),
    ("Nihonkai Kankyo Service", "日本海環境サービス株式会社", "toyama", "lab", "N2", 1, "https://www.nes-env.co.jp/"),
    ("Sugino Machine", "株式会社スギノマシン", "namerikawa", "many", "N2+", 1, "https://www.sugino.com/"),
    ("Tsune Seiki", "津根精機株式会社", "toyama", "machine", "N2+", 1, "https://www.tsune.co.jp/"),
    ("Kuroda Chemical", "黒田化学株式会社", "oyabe", "plastic", "N2+", 1, "https://www.kuroda-kagaku.co.jp/"),
    ("Ohtaka Kensetsu", "大高建設株式会社", "kurobe", "site", "N2+", 1, "https://o-taka.co.jp/"),
    ("Newlong Industrial", "ニューロング工業株式会社", "toyama", "sales", "N2+", 1, "https://nlwww.com/"),
    ("A.T.WORKS", "株式会社エーティーワークス", "toyama", "it", "N2", 0, "https://www.atworks.co.jp/"),
    ("Juzen Chemical", "十全化学株式会社", "toyama", "rd", "N2", 0, "https://www.juzen-chem.co.jp/"),
    ("Matsumura Seikei", "株式会社松村精型", "takaoka", "design", "N2", 0, "https://www.matsump.co.jp/"),
    ("Morigumi", "株式会社森組", "nanto", "site", "N2", 0, "https://www.kk-morigumi.co.jp/"),
    ("Shirouma Science", "シロウマサイエンス株式会社", "nyuzen", "interp", "N2+", 0, "https://www.shirouma.co.jp/"),
    ("Nippon Koshuha Steel", "日本高周波鋼業株式会社", "imizu", "many", "N1", 1, "https://www.koshuha.co.jp/"),
    ("Roki Techno", "株式会社ロキテクノ", "namerikawa", "many", "N1+", 1, "https://www.rokitechno.com/"),
    ("NDP", "株式会社NDP", "toyama", "phone", "N1", 1, "https://www.nextdreamproject.co.jp/"),
    ("Sanyo Shokai", "株式会社三陽商会", "toyama", "shop", "N1", 0, "https://www.sanyo-shokai.co.jp/"),
    ("Toyama Ikuei Center", "株式会社富山育英センター", "toyama", "teach", "N1", 0, "https://www.toyama-ikuei.com/"),
    ("Yamada Kogyo", "山田工業株式会社", "toyama", "weld", "N1", 0, ""),
)
assert len(ROWS) == 32 and sum(r[5] for r in ROWS) == 17
TEXT = {
    "en": {"h": "Which companies in Toyama hire foreign students?", "who": "Who this is for: students who want to work in Toyama after school. First: find a company with your Japanese level, then open its website.",
           "lead": "Toyama Prefecture's list (September 2026) has 32 companies that want to hire foreign students. 17 of them have done it before (✓). The order is by Japanese level, not a ranking.",
           "head": ("Company", "Japanese", "Hired before"), "yes": "Yes", "notes": ("Check with the company first: jobs can close.", "Apply to the company yourself. We do not pass on applications.", "Your visa must match the job. Ask the immigration office or an administrative scrivener.", "Netz Toyota Toyama: you need a level 2 car mechanic license."),
           "help": "Young Job Toyama helps students for free", "src": "Source: Toyama Prefecture's list (PDF, Japanese)", "seen": "Checked", "job": "changing-jobs", "jobt": "Can I do this job with my visa?"},
    "easy": {"h": "りゅうがくせいを やといたい かいしゃは？", "who": "だれ：がっこうの あと、とやまで はたらきたい りゅうがくせい。まず：じぶんの にほんごの レベルに あう かいしゃを みつけて、ホームページを みて ください。",
             "lead": "とやまけんの リスト（2026ねん 9がつ）に 32の かいしゃが あります。✓の 17しゃは、まえに りゅうがくせいを やとった ことが あります。にほんごの レベルの じゅんばんです。ランキングでは ありません。",
             "head": ("かいしゃ", "にほんご", "やとった こと"), "yes": "ある", "notes": ("もう おわった しごとも あります。さきに かいしゃに きいて ください。", "おうぼは じぶんで かいしゃに して ください。", "ざいりゅうしかくに あう しごとか、にゅうかんに きいて ください。", "ネッツトヨタとやまは、2きゅうの せいびしの しかくが いります。"),
             "help": "ヤングジョブとやま（そうだんは むりょう）", "src": "とやまけんの リスト（PDF）", "seen": "たしかめた ひ", "job": "changing-jobs", "jobt": "この しごとを しても いい？"},
    "ja": {"h": "留学生を採用したい富山の会社は？", "who": "対象：卒業後に富山で働きたい留学生。まず：自分の日本語レベルに合う会社を見つけ、会社のホームページを見てください。",
           "lead": "富山県の一覧（2026年9月）には、留学生を採用したい会社が32社あります。✓の17社には採用実績があります。日本語レベルの順で、順位ではありません。",
           "head": ("会社", "日本語", "採用実績"), "yes": "ある", "notes": ("募集が終わっていることもあります。先に会社に確認してください。", "応募は自分で会社にしてください。このサイトは応募の取り次ぎをしません。", "在留資格に合う仕事か、入管か行政書士に確認してください。", "ネッツトヨタ富山は、2級整備士の資格が必要です。"),
           "help": "ヤングジョブとやま（相談は無料）", "src": "出典：富山県 留学生積極採用企業（PDF）", "seen": "確認日", "job": "changing-jobs", "jobt": "この仕事をしてもいい？（在留資格）"},
    "vi": {"h": "Công ty nào ở Toyama tuyển du học sinh?", "who": "Dành cho: du học sinh muốn làm việc ở Toyama sau khi tốt nghiệp. Việc làm trước: tìm công ty hợp với trình độ tiếng Nhật của bạn rồi mở trang web của công ty.",
           "lead": "Danh sách của tỉnh Toyama (tháng 9/2026) có 32 công ty muốn tuyển du học sinh. 17 công ty đã từng tuyển (✓). Sắp xếp theo trình độ tiếng Nhật, không phải xếp hạng.",
           "head": ("Công ty", "Tiếng Nhật", "Đã từng tuyển"), "yes": "Có", "notes": ("Có thể đã hết tuyển. Hãy hỏi công ty trước.", "Bạn tự ứng tuyển với công ty. Chúng tôi không chuyển hồ sơ.", "Công việc phải phù hợp với tư cách lưu trú. Hãy hỏi Cục Xuất nhập cảnh hoặc luật sư hành chính.", "Netz Toyota Toyama: cần chứng chỉ thợ sửa ô tô cấp 2."),
           "help": "Young Job Toyama: tư vấn miễn phí (tiếng Nhật)", "src": "Nguồn: danh sách của tỉnh Toyama (PDF, tiếng Nhật)", "seen": "Ngày kiểm tra", "job": "changing-jobs", "jobt": "Visa của tôi có làm được việc này không?"},
    "id": {"h": "Perusahaan mana di Toyama yang merekrut mahasiswa asing?", "who": "Untuk siapa: mahasiswa yang ingin bekerja di Toyama setelah lulus. Langkah pertama: cari perusahaan yang cocok dengan level bahasa Jepang Anda, lalu buka situsnya.",
           "lead": "Daftar Prefektur Toyama (September 2026) memuat 32 perusahaan yang ingin merekrut mahasiswa asing. 17 di antaranya pernah merekrut (✓). Urutannya menurut level bahasa Jepang, bukan peringkat.",
           "head": ("Perusahaan", "Bahasa Jepang", "Pernah merekrut"), "yes": "Ya", "notes": ("Lowongan bisa sudah tutup. Tanyakan dulu ke perusahaan.", "Lamar sendiri ke perusahaan. Kami tidak meneruskan lamaran.", "Pekerjaan harus cocok dengan status tinggal Anda. Tanyakan ke Imigrasi atau gyoseishoshi.", "Netz Toyota Toyama: perlu lisensi mekanik mobil level 2."),
           "help": "Young Job Toyama: konsultasi gratis (bahasa Jepang)", "src": "Sumber: daftar Prefektur Toyama (PDF, bahasa Jepang)", "seen": "Diperiksa", "job": "changing-jobs", "jobt": "Bolehkah saya bekerja di sini dengan visa saya?"},
}


def section(b, lang):
    esc, i, x = b["esc"], LANGS.index(lang), TEXT[lang]
    rows = ""
    for en, ja, city, job, need, old, url in ROWS:
        name = ja if lang == "ja" else en
        name = f'<a href="{esc(url)}" rel="noopener" target="_blank" data-cta="hire_site">{esc(name)}</a>' if url else esc(name)
        also = "" if lang == "ja" else f"{esc(ja)}<br>"
        rows += (f'<tr><th scope="row">{name}<br><small>{also}{esc(CITY[city][i])} · {esc(JOB[job][i])}</small></th>'
                 f'<td>{esc(TALK[i]) if need == "talk" else f"<b>{need}</b>"}</td><td>{"✓ " + esc(x["yes"]) if old else "–"}</td></tr>')
    notes = "".join(f"<li>{esc(n)}</li>" for n in x["notes"])
    return (f'<h2 class="sh" id="companies">{esc(x["h"])}</h2><p>{esc(x["who"])}</p><p>{esc(x["lead"])}</p>'
            '<div class="tscroll"><table class="paytable minwage"><thead><tr>' + "".join(f'<th scope="col">{esc(h)}</th>' for h in x["head"])
            + f'</tr></thead><tbody>{rows}</tbody></table></div><ol>{notes}</ol>'
            f'<div class="btns"><a class="btn" href="/{lang}/guides/{x["job"]}/">{esc(x["jobt"])}</a>'
            f'<a class="btn ghost" href="https://www.youngjob-tym.jp/international-student" rel="noopener" target="_blank">{esc(x["help"])}</a></div>'
            f'<p class="note"><a href="{PDF}" rel="noopener" target="_blank">{esc(x["src"])}</a> · {esc(x["seen"])}: <time datetime="{SEEN}">{b["fmt_date"](SEEN, lang)}</time></p>')
