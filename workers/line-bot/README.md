# LINE公式アカウントの自動応答（Cloudflare Worker）

Live & Work Toyama の LINE 公式アカウントを自動で動かす仕組み。費用は LINE（コミュニケーションプラン）も Cloudflare Workers も無料の範囲。

## できること
1. 友だち追加：4言語のあいさつと、言語の選択ボタン（English / やさしい にほんご / Tiếng Việt / Bahasa Indonesia）
2. キーワード自動応答：「ごみ」「rác」「sampah」「snow」などに、選んだ言語のガイドのリンクで答える。病院・けがには 119 / 110 も添える。返信は LINE の無料メッセージ数を使わない
3. リッチメニュー（下のボタン6つ）：ガイド、しごと、ニュース、そうだん、119/110、ことば。押すと言語に合わせたリンクを返す。絵は static/img/line-richmenu.png（tools/make_line_richmenu.py で作り直せる）
4. 週1のまとめ配信（金曜10時）：サイトの feed.xml から1週間の新しい記事を3本まで、言語ごとに送る。最初は止めてある（wrangler.toml の DIGEST_ENABLED）。無料は月200通なので、超えそうな言語はその月は送らない

## 個人情報
保存するのは LINE のユーザーIDと選んだ言語だけ。ブロック（友だち解除）で消す。求人の配信はしない（メールや LINE で求人を届けると特定募集情報等提供事業の届出が必要になる可能性があるため、届出と労働局への確認が済むまで生活情報だけ）。

## 始める手順
本人がやること（アカウント・鍵はチャットに貼らない）
1. LINE公式アカウントを作る（無料プラン、名前 Live & Work Toyama）
2. LINE Official Account Manager の「設定 > Messaging API」で有効にする
3. 「応答設定」で、あいさつメッセージと応答メッセージをオフ、Webhook をオン
4. LINE Developers でチャネルシークレットと、チャネルアクセストークン（長期）を発行
5. Cloudflare で API トークン（Workers の編集）を作る
6. GitHub のリポジトリ「Settings > Secrets and variables > Actions」に入れる
   1. secrets：CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID、LINE_CHANNEL_SECRET、LINE_CHANNEL_ACCESS_TOKEN、LINE_ADMIN_KEY（長い英数字を自分で決める）
   2. variables：LINE_KV_ID、LINE_BOT_URL

Claude がやること（本人の「始めて」のあと）
1. KV（保存場所）を作り、その id を LINE_KV_ID に入れてもらう
2. Actions の「LINE bot」を deploy で実行してもらい、出てきた URL を LINE_BOT_URL に
3. LINE Developers の Webhook URL に「LINE_BOT_URL/webhook」を入れてもらう
4. richmenu を1回実行
5. サイトの content/site.json の social に "line": "友だち追加のURL" を入れる（フォロー欄とポスターに出る）
6. 友だちが集まったら DIGEST_ENABLED を "true" に（digest-preview で送る内容を先に確認）

## テスト
`python3 build.py && node --test workers/line-bot/test/*.test.mjs`（リポジトリの一番上で）
