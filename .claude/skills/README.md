# Claude skills（このリポジトリで使うスキル）

2026-11-30 オーナー指示で GitHub から追加。中身を確認してから入れた（HyperFrames 以外は、外部への通信やシェル実行をする処理はなし。motionsites の shoot.py はローカルでスクリーンショットを撮るだけ）。

| スキル | 出典 | 版 | ライセンス |
|---|---|---|---|
| ui-ux-pro-max | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill （.claude/skills/ui-ux-pro-max） | 9e49c6c（v2.15.0、2026-12-23 更新） | MIT |
| motion-dev-animations | https://github.com/199-biotechnologies/motion-dev-animations-skill | 3feedfb（v3.0.0） | MIT |
| motionsites-web-builder | https://github.com/Motionsites-AI/claude-skill （plugins/motionsites-web-builder） | a57e6d2 | MIT（説明・参考・スクリプト部分のみ） |
| hyperframes, hyperframes-cli, hyperframes-registry, media-use | https://github.com/heygen-com/hyperframes （skills/） | v0.10.60 | Apache-2.0（hyperframes/LICENSE） |
| web-quality-audit, performance, core-web-vitals, accessibility | https://github.com/addyosmani/web-quality-skills （skills/） | afa8da9 | MIT |
| seo-audit, ai-seo, cro | https://github.com/coreyhaines31/marketingskills （skills/、evals は除く） | 52e78c7 | MIT |

表示速度・SEO・導線の7つは 2026-12-22 オーナー指示「サイトの運営改善のためにあるとよいスキルやプラグインはどんどん採用して」で追加。週次の見直し（CLAUDE.md 12章）で使う。
1. 題名の見直しは seo-audit/references/title-tags.md、多言語は references/international-seo.md、AI検索は ai-seo、企業ページの導線は cro、速度と読みやすさは web-quality-audit を見る
2. 提案をそのまま実行しない。求人の法律のルール（6章）、広告の表示（13章7）、事実は公式だけ（5章）が優先。口コミ・数字・推薦文を作らない
3. スキルに書かれた数字（CTR が何％上がるなど）は一般の調査。自分たちの数字（docs/metrics/）で確かめる

HyperFrames の4つは 2026-12-22 オーナー指示「公式スキルを入れる」で追加。図で動く動画（tools/motion_reel.mjs）を直すときに使う。
1. 必ず環境変数 `DO_NOT_TRACK=1 HYPERFRAMES_NO_TELEMETRY=1` を付けて動かす。スキルに書かれている利用状況の送信（`hyperframes events`、`feedback`）はしない。`usage` と `memory` も使わない
2. HeyGen のアカウント・有料の機能・外部へのアップロードは使わない（お金がかかるものはオーナーの許可を取る）
3. CLI は `_reels/.hf/node_modules/.bin/hyperframes`（動画を1本作ると自動で入る）。版は motion_reel.mjs と同じ 0.10.60 にそろえる。更新するときは両方を変え、`node tools/make_guide_reel.mjs` で確かめる
4. 新しい動画の企画でも、毎回の確認・プレビューの承認は待たない（CLAUDE.md 8章が優先）

## 入れていないもの
0. HyperFrames の効果音（media-use/audio/assets/sfx/*.mp3）：Pixabay の素材で、動画の中で使うのはよいが、音のファイルだけの再配布はできないため。動画を作るときに npm の HyperFrames から取り出す。テスト（*.test.mjs）と、おまけの2つ（reverse-any-video、style-sampling）も入れていない
1. ui-ux-pro-max のテスト（scripts/tests）
2. motionsites-web-builder の examples/ と media/：MotionSites の著作物で、プロンプト・素材集としての再配布が禁止されているため（このリポジトリは公開）。必要なときは https://motionsites.ai の元ページを見る

## 使うときの決まり
1. CLAUDE.md が優先。ロゴ・配色（CSS の色の変数の値）・フォントは変えない（12章4）。スキルの提案する色やフォントは使わない
2. このサイトは React ではなく静的 HTML と少しの JavaScript。motion-dev / motionsites の React 向けコードはそのまま使わず、考え方（動きの量、prefers-reduced-motion、表示速度）だけを参考にする
3. 共通テンプレート・CSS・JS は Codex の担当。Claude が使うときは記事・SNS の見せ方の検討や、Codex への改善提案に使う
4. 公開前は `python3 build.py && python3 tools/check.py && node tools/ui_check.mjs` を必ず通す
