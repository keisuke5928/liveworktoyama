# 求人情報（content/jobs/）

1件1ファイル（`<YYYY-MM-DD>-<会社名の英字>-<職種>.json`）。`status` が `open` で、`checked` から14日以内のものだけがサイトに表示される（build.py が自動で隠す）。

```json
{
  "status": "open",                       // open / closed（募集終了は closed にする。ファイルは消さない）
  "employer_id": "greens",                // content/employers/ のファイル名
  "title": {"en": "...", "easy": "...", "ja": "...", "vi": "...", "id": "..."},
  "employer": {"en": "...", "ja": "株式会社〇〇"},
  "region": "toyama_city",                // ui.json の region_*（toyama_city, takaoka, uozu, namerikawa, kurobe ...）
  "category": "manufacturing",            // manufacturing / care / hotel / food / agriculture / construction / retail / logistics / office / other
  "employment": "full_time",              // full_time / contract / part_time / dispatch
  "pay": {"per": "month", "min": 220000, "max": 250000},   // per: month / hour / day / year。書かれていなければ省略
  "hours": {"en": "...", "ja": "..."},    // 任意
  "japanese": "n3",                       // not_required / basic / n4 / n3 / n2 / n1 / daily / unknown
  "housing": "dorm",                      // dorm / support / none / unknown
  "qualifications_not_required": true,    // 任意。元の求人票で免許・資格全般が不要と確認できた場合だけ true
  "driver_license_not_required": true,    // 任意。元の求人票で運転免許が不要と確認できた場合だけ true
  "qualification_source": "https://...", // 任意。上記の確認に別の求人票を使った場合、そのURL
  "visa": {"en": "...", "ja": "..."},     // 任意。求人に書かれている在留資格だけ
  "foreign_welcome": {"en": "...", "ja": "求人に「外国籍の方歓迎」と記載"},   // 根拠（どこにどう書かれていたか）
  "summary": {"en": "...", "easy": "...", "ja": "...", "vi": "...", "id": "..."},
  "students_ok": false,                   // 留学生歓迎と書かれている場合だけ true
  "source_url": "https://（企業の公式採用ページ、または公的機関のページ）",
  "source_name": {"en": "... official careers page", "ja": "〇〇 公式採用ページ"},
  "first_listed": "2026-11-26",
  "checked": "2026-11-26",
  "official_url": "https://（企業自身の採用サイトの、この職種のページ）",
  "pay_text": {"en": "...", "ja": "..."},   // 任意。拠点別・パートなど、採用ページに書かれた給与の説明
  "why": {"en": "...", "easy": "...", "ja": "...", "vi": "...", "id": "..."},  // 必須（掲載中のとき）。なぜ注目の求人にしたか。求人票・採用ページに書かれた事実だけで1〜2文（例：未経験可で指導あり、日本語の条件がはっきりしている、採用ページが詳しい）
  "points": {"en": "1. ...\n2. ...", "ja": "..."},   // 任意。採用ページから読んだ仕事の流れ・待遇など（番号付きリスト）
  "paid": false,          // 有料掲載（PR）のとき true。一覧の先頭に「PR・有料掲載」と表示される
  "paid_until": "2027-01-31"   // 任意。有料掲載の最終日。過ぎると自動で通常の表示に戻る
}
```

出典は企業の採用ページ、ハローワーク、求人サイト（2026-11-26 オーナー指示）。文章はコピーせず要約し、元の求人へのリンクを必ず付ける。
資格欄が未記載の場合や「未経験可」の求人では、不要のフラグを省略する。自動収集の詳細データでも同じフラグを使い、既存データで確認できない条件は求人検索で「未確認」と表示する。
求人を出している企業は `content/employers/<slug>.json` に企業紹介を作り、求人の `employer_id` にその slug を入れる（形式は既存のファイルを参照）。

有料掲載（2026-12-15 開始、1求人 月10,000円・税抜）：内容は他の注目の求人と同じ基準（企業の採用ページに書かれた事実だけ、why も事実だけ）で作り、広告主に合わせて変えない。応募は企業の採用ページで直接。取り次ぎ・紹介・成功報酬はしない（CLAUDE.md 6章・13章5）。
