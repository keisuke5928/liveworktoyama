// Texts and topics for the LINE bot. Languages follow the site: en, easy (easy Japanese), vi, id.
// Japanese-speaking friends get easy Japanese. Burmese has only one page on the site, so it is not offered here yet.

export const LANGS = ["en", "easy", "vi", "id"];

export const LANG_LABELS = {
  en: "English",
  easy: "やさしい にほんご",
  vi: "Tiếng Việt",
  id: "Bahasa Indonesia",
};

// Shown before a language is chosen, so it carries all four languages.
export const WELCOME =
  "Thank you for adding Live & Work Toyama! Free information about life and work in Toyama. Choose your language.\n" +
  "ともだち ついか ありがとう ございます。ことばを えらんで ください。\n" +
  "Cảm ơn bạn đã kết bạn! Hãy chọn ngôn ngữ.\n" +
  "Terima kasih sudah berteman! Silakan pilih bahasa.\n\n" +
  "We keep only your LINE ID and your language, to reply and to send one update a week. Block this account to stop.";

export const TEXT = {
  en: {
    langSet: "Language set to English. Type a word like snow, garbage, hospital, tax, visa or job, or use the menu below.",
    fallback: "Type a word like snow, garbage, hospital, tax, visa or job, and I will send the guide.",
    emergency: "Emergency: call 119 for fire or an ambulance, 110 for the police. Say your address slowly. This guide explains what to do when you are sick or hurt:",
    digestTitle: "New this week on Live & Work Toyama",
    site: "Website",
  },
  easy: {
    langSet: "やさしい にほんご に しました。「ゆき」「ごみ」「びょういん」「ぜいきん」「ビザ」「しごと」などの ことばを おくって ください。したの メニューも つかえます。",
    fallback: "「ゆき」「ごみ」「びょういん」「ぜいきん」「ビザ」「しごと」などの ことばを おくって ください。ガイドを おくります。",
    emergency: "きゅうきゅうしゃ・かじ は 119、けいさつ は 110 に でんわ します。じゅうしょを ゆっくり いいます。びょうき・けが の ときの ガイド：",
    digestTitle: "こんしゅうの あたらしい じょうほう",
    site: "ウェブサイト",
  },
  vi: {
    langSet: "Đã chọn tiếng Việt. Hãy gõ một từ như tuyết, rác, bệnh viện, thuế, visa hoặc việc làm, hoặc dùng menu bên dưới.",
    fallback: "Hãy gõ một từ như tuyết, rác, bệnh viện, thuế, visa hoặc việc làm, tôi sẽ gửi hướng dẫn.",
    emergency: "Khẩn cấp: gọi 119 khi cháy hoặc cần xe cứu thương, 110 để gọi cảnh sát. Hãy nói địa chỉ thật chậm. Hướng dẫn khi bị ốm hoặc bị thương:",
    digestTitle: "Tin mới tuần này trên Live & Work Toyama",
    site: "Trang web",
  },
  id: {
    langSet: "Bahasa diatur ke Bahasa Indonesia. Ketik kata seperti salju, sampah, rumah sakit, pajak, visa atau kerja, atau pakai menu di bawah.",
    fallback: "Ketik kata seperti salju, sampah, rumah sakit, pajak, visa atau kerja, dan saya kirim panduannya.",
    emergency: "Darurat: telepon 119 untuk kebakaran atau ambulans, 110 untuk polisi. Sebutkan alamat Anda dengan pelan. Panduan saat sakit atau terluka:",
    digestTitle: "Info baru minggu ini di Live & Work Toyama",
    site: "Situs web",
  },
};

// Order matters: the first topic whose keyword appears wins ("change job" before "job").
// path is relative to /<lang>/ on the site.
export const TOPICS = [
  {
    key: "changing-jobs", path: "guides/changing-jobs/",
    words: ["change job", "changing job", "quit", "転職", "てんしょく", "しごとをかえ", "仕事を変え", "đổi việc", "chuyển việc", "nghỉ việc", "pindah kerja", "ganti kerja", "berhenti kerja"],
    title: { en: "Changing jobs", easy: "しごとを かえる とき", vi: "Khi đổi việc", id: "Saat pindah kerja" },
  },
  {
    key: "snow", path: "guides/driving-in-snow/",
    words: ["snow", "winter", "tire", "tyre", "雪", "ゆき", "冬", "ふゆ", "tuyết", "mùa đông", "salju", "musim dingin"],
    title: { en: "Snow and winter driving", easy: "ゆきの みちの うんてん", vi: "Lái xe trên tuyết", id: "Menyetir di jalan bersalju" },
  },
  {
    key: "garbage", path: "guides/garbage-sorting/",
    words: ["garbage", "trash", "rubbish", "recycle", "recycling", "ごみ", "ゴミ", "rác", "sampah"],
    title: { en: "Garbage sorting", easy: "ごみの だしかた", vi: "Phân loại rác", id: "Cara memilah sampah" },
  },
  {
    key: "sick", path: "guides/sick-or-hurt/",
    words: ["hospital", "doctor", "clinic", "sick", "hurt", "病院", "びょういん", "びょうき", "けが", "bệnh viện", "bác sĩ", "bị ốm", "rumah sakit", "dokter", "sakit"],
    title: { en: "When you are sick or hurt", easy: "びょうき・けが の とき", vi: "Khi bị ốm hoặc bị thương", id: "Saat sakit atau terluka" },
  },
  {
    key: "tax", path: "guides/tax-return/",
    words: ["tax", "税", "ぜいきん", "かくていしんこく", "確定申告", "thuế", "pajak"],
    title: { en: "Tax return", easy: "かくていしんこく（ぜいきん）", vi: "Khai thuế", id: "Lapor pajak" },
  },
  {
    key: "visa", path: "guides/renewing-your-stay/",
    words: ["visa", "residence card", "status of residence", "ビザ", "在留", "ざいりゅう", "gia hạn", "thẻ cư trú", "izin tinggal", "kartu residen"],
    title: { en: "Renewing your period of stay", easy: "ビザ（ざいりゅう）の こうしん", vi: "Gia hạn thời gian lưu trú", id: "Memperpanjang izin tinggal" },
  },
  {
    key: "earthquake", path: "guides/earthquakes-and-heavy-snow/",
    words: ["earthquake", "地震", "じしん", "động đất", "gempa"],
    title: { en: "Earthquakes and heavy snow", easy: "じしん と おおゆき", vi: "Động đất và tuyết lớn", id: "Gempa dan salju lebat" },
  },
  {
    key: "help", path: "guides/help-in-your-language/",
    words: ["help", "consult", "相談", "そうだん", "tư vấn", "giúp", "bantuan", "konsultasi"],
    title: { en: "Help in your language", easy: "じぶんの ことばで そうだん", vi: "Tư vấn bằng tiếng mẹ đẻ", id: "Konsultasi dalam bahasa Anda" },
  },
  {
    key: "first-steps", path: "guides/first-steps-in-toyama/",
    words: ["new in toyama", "just arrived", "first step", "はじめて", "mới đến", "baru datang", "baru tiba"],
    title: { en: "First steps in Toyama", easy: "とやまで さいしょに すること", vi: "Những việc đầu tiên ở Toyama", id: "Langkah pertama di Toyama" },
  },
  {
    key: "jobs", path: "jobs/",
    words: ["job", "work", "仕事", "しごと", "việc làm", "công việc", "lowongan", "kerja"],
    title: { en: "Jobs open to foreigners", easy: "がいこくじんの しごと", vi: "Việc làm cho người nước ngoài", id: "Lowongan untuk orang asing" },
  },
];

// Rich menu buttons send these postbacks (m=...). Some map to a topic, others to a page.
export const MENU = {
  guides: { path: "guides/", title: { en: "Life guides", easy: "くらしの ガイド", vi: "Hướng dẫn cuộc sống", id: "Panduan hidup" } },
  jobs: { topic: "jobs" },
  news: { path: "news/", title: { en: "News", easy: "ニュース", vi: "Tin tức", id: "Berita" } },
  help: { topic: "help" },
};
