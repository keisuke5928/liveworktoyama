"""Construction jobs table for the guide working-in-construction ("[[construction-jobs]]" in its text). 2026-12-25

Source: MLIT, tables 6-2 to 6-4 of the Specified Skilled Worker (construction) guidelines
(https://www.mlit.go.jp/tochi_fudousan_kensetsugyo/content/001499402.pdf). C = civil engineering,
B = building, L = lifelines and equipment. If the ministry changes the list, change the number 19 in the guide too.
"""
MARK = "[[construction-jobs]]"
JOBS = (  # Japanese, reading, romaji, categories, meaning
    ("とび", "", "tobi", "CB", {"en": "Scaffolding and steel frames, high up", "easy": "あしばを つくる。たかい ところの しごと", "ja": "足場の組立て、高い所での鉄骨の作業", "vi": "Lắp giàn giáo, khung thép trên cao", "id": "Memasang perancah dan rangka baja di tempat tinggi"}),
    ("型枠施工", "かたわくせこう", "katawaku sekō", "CB", {"en": "Making molds for concrete", "easy": "コンクリートを いれる かたを つくる", "ja": "コンクリートを流し込む型を作る", "vi": "Làm cốp pha (khuôn) đổ bê tông", "id": "Membuat bekisting (cetakan beton)"}),
    ("鉄筋施工", "てっきんせこう", "tekkin sekō", "CB", {"en": "Cutting and tying steel bars", "easy": "てつの ぼうを きって、くむ", "ja": "鉄筋を切って曲げ、組み立てる", "vi": "Cắt, uốn và buộc cốt thép", "id": "Memotong dan merakit besi tulangan"}),
    ("土工", "どこう", "dokō", "CB", {"en": "Digging, filling and leveling the ground", "easy": "つちを ほる、うめる、たいらに する", "ja": "土を掘る、埋める、ならす", "vi": "Đào, lấp và san đất", "id": "Menggali, menimbun, dan meratakan tanah"}),
    ("コンクリート圧送", "コンクリートあっそう", "konkurīto assō", "CB", {"en": "Sending concrete by pump", "easy": "ポンプで コンクリートを おくる", "ja": "ポンプ車でコンクリートを送る", "vi": "Bơm bê tông", "id": "Memompa beton"}),
    ("建設機械施工", "けんせつきかいせこう", "kensetsu kikai sekō", "C", {"en": "Operating heavy machines such as excavators", "easy": "ショベルカーなどの おおきい きかいを うごかす", "ja": "ショベルカーなどの重機を動かす", "vi": "Lái máy xây dựng như máy xúc", "id": "Mengoperasikan alat berat seperti ekskavator"}),
    ("トンネル推進工", "トンネルすいしんこう", "tonneru suishinkō", "C", {"en": "Pushing pipes through the ground to make tunnels", "easy": "つちの なかに くだを いれて トンネルを つくる", "ja": "地中に管を押し込んでトンネルを作る", "vi": "Đẩy ống trong lòng đất để làm đường hầm", "id": "Mendorong pipa di dalam tanah untuk membuat terowongan"}),
    ("海洋土木工", "かいようどぼくこう", "kaiyō dobokukō", "C", {"en": "Building at sea and in ports", "easy": "うみや みなとの こうじ", "ja": "海や港の工事", "vi": "Thi công ở biển và cảng", "id": "Konstruksi di laut dan pelabuhan"}),
    ("建築大工", "けんちくだいく", "kenchiku daiku", "B", {"en": "Carpentry for houses", "easy": "きで いえを つくる", "ja": "木造の家などを建てる大工", "vi": "Thợ mộc xây nhà", "id": "Tukang kayu bangunan"}),
    ("左官", "さかん", "sakan", "B", {"en": "Plastering walls and floors", "easy": "かべや ゆかを ぬる", "ja": "壁や床を塗って仕上げる", "vi": "Trát tường và sàn", "id": "Memplester dinding dan lantai"}),
    ("内装仕上げ", "ないそうしあげ", "naisō shiage", "B", {"en": "Interior: ceilings, walls, floors", "easy": "へやの なかの てんじょう、かべ、ゆか", "ja": "天井、壁、床など室内の仕上げ", "vi": "Nội thất: trần, tường, sàn", "id": "Interior: plafon, dinding, lantai"}),
    ("表装", "ひょうそう", "hyōsō", "B", {"en": "Putting up wallpaper", "easy": "かべに かみを はる", "ja": "壁紙などを張る", "vi": "Dán giấy dán tường", "id": "Memasang wallpaper"}),
    ("屋根ふき", "やねふき", "yanefuki", "B", {"en": "Covering roofs, for example with tiles", "easy": "いえの やねを つくる", "ja": "瓦などで屋根をふく", "vi": "Lợp mái nhà", "id": "Memasang atap, misalnya genteng"}),
    ("鉄筋継手", "てっきんつぎて", "tekkin tsugite", "B", {"en": "Joining steel bars", "easy": "てつの ぼうを つなぐ", "ja": "鉄筋どうしをつなぐ", "vi": "Nối cốt thép", "id": "Menyambung besi tulangan"}),
    ("吹付ウレタン断熱", "ふきつけウレタンだんねつ", "fukitsuke uretan dannetsu", "B", {"en": "Spraying foam insulation", "easy": "さむさ・あつさを ふせぐ ざいりょうを ふきつける", "ja": "断熱材を吹き付ける", "vi": "Phun xốp cách nhiệt", "id": "Menyemprot busa insulasi"}),
    ("建築板金", "けんちくばんきん", "kenchiku bankin", "BL", {"en": "Sheet metal for roofs, walls and ducts", "easy": "うすい てつの いたで やねや かべを つくる", "ja": "金属の板で屋根、壁、ダクトを作る", "vi": "Tấm kim loại cho mái, tường, ống gió", "id": "Pelat logam untuk atap, dinding, saluran udara"}),
    ("配管", "はいかん", "haikan", "L", {"en": "Water, gas and air conditioning pipes", "easy": "みずや ガスの くだを つける", "ja": "水道、ガス、空調の管の取付け", "vi": "Lắp ống nước, gas, điều hòa", "id": "Memasang pipa air, gas, dan AC"}),
    ("電気通信", "でんきつうしん", "denki tsūshin", "L", {"en": "Telephone and internet lines", "easy": "でんわや インターネットの せん", "ja": "電話やインターネットの回線の工事", "vi": "Đường dây điện thoại, internet", "id": "Jaringan telepon dan internet"}),
    ("保温保冷", "ほおんほれい", "hoon horei", "L", {"en": "Insulating pipes and equipment", "easy": "くだに ざいりょうを まいて おんどを まもる", "ja": "配管や設備に保温材を巻く", "vi": "Bọc cách nhiệt đường ống, thiết bị", "id": "Membungkus pipa dan peralatan dengan insulasi"}),
)
CAT = {
    "en": {"C": "Civil", "B": "Building", "L": "Equipment"},
    "easy": {"C": "どぼく", "B": "けんちく", "L": "せつび"},
    "ja": {"C": "土木", "B": "建築", "L": "設備"},
    "vi": {"C": "Dân dụng", "B": "Kiến trúc", "L": "Thiết bị"},
    "id": {"C": "Sipil", "B": "Bangunan", "L": "Peralatan"},
}
HEAD = {
    "en": ("Japanese name", "Work", "Category"),
    "easy": ("なまえ", "しごと", "グループ"),
    "ja": ("職種", "仕事の内容", "区分"),
    "vi": ("Tên tiếng Nhật", "Công việc", "Hạng mục"),
    "id": ("Nama Jepang", "Pekerjaan", "Kategori"),
}


def table(lang):
    def name(kanji, kana, romaji):
        second = romaji if lang in ("en", "vi", "id") else kana
        return f'<span lang="ja">{kanji}</span>' + (f'<br><small>{second}</small>' if second else "")
    rows = "".join(f'<tr><th scope="row">{name(k, r, ro)}</th><td>{m[lang]}</td><td>{"<br>".join(CAT[lang][c] for c in cats)}</td></tr>'
                   for k, r, ro, cats, m in JOBS)
    return ('<div class="tscroll"><table class="paytable words"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in HEAD[lang]) + f"</tr></thead><tbody>{rows}</tbody></table></div>")
