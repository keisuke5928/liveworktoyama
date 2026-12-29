# サイト用のイメージ写真（AIで作成）

2026-12-23 オーナー指示「ホームページにするために必要な画像を用意してください」。fal.ai（google/nano-banana-3、1枚約0.05ドル）で作成。

1. 置き場所：static/img/ai/<名前>-360.webp・-720.webp・-720.jpg（3:2）。企業ページの先頭は biz-hero-720.webp・-1280.webp・-1280.jpg（16:9）
2. 名前：job-<職種>（求人の職種の札）、topic-<テーマ>（content/guide-topics.json の id）、biz-<プラン>（企業向けページ）。ファイルがなければ写真なしで表示される
3. 作り方の決まり：顔が分かる人・文字・ロゴ・看板・実在の場所を入れない。手元か後ろ姿。紺と緑を少し入れた自然な光。作ったら必ず目で見て、日本の職場・暮らしに見えないものは作り直す
4. 指示文の型：「Photorealistic editorial photograph. <場面（日本の…）>. No faces in frame. Soft daylight, navy and soft green accents, natural look, 35mm. No text, no logos, no signs.」
5. 使う場所には必ず ai_note()（「写真の一部はAIで作成したイメージです」）を出す。実在の会社の求人・企業ページ、ニュース記事のページには使わない（本物の写真と間違えられるため）。SNSの動画の要点の場面だけは、一般的な場面の画像を「AI-generated image」と書いて使う（2026-12-29）
6. トップの先頭の写真は、オーナーが撮った本物の富山の写真のまま
7. biz-phone の画面は、企業向けページにある架空の求人の見本を合成したもの
