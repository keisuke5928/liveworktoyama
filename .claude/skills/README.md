# Claude skills（このリポジトリで使うスキル）

2026-11-30 オーナー指示で GitHub から追加。中身を確認してから入れた（外部への通信やシェル実行をする処理はなし。motionsites の shoot.py はローカルでスクリーンショットを撮るだけ）。

| スキル | 出典 | 版 | ライセンス |
|---|---|---|---|
| ui-ux-pro-max | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill （.claude/skills/ui-ux-pro-max） | 968fb31（v2.15.0） | MIT |
| motion-dev-animations | https://github.com/199-biotechnologies/motion-dev-animations-skill | 3feedfb（v3.0.0） | MIT |
| motionsites-web-builder | https://github.com/Motionsites-AI/claude-skill （plugins/motionsites-web-builder） | a57e6d2 | MIT（説明・参考・スクリプト部分のみ） |

## 入れていないもの
1. ui-ux-pro-max のテスト（scripts/tests）
2. motionsites-web-builder の examples/ と media/：MotionSites の著作物で、プロンプト・素材集としての再配布が禁止されているため（このリポジトリは公開）。必要なときは https://motionsites.ai の元ページを見る

## 使うときの決まり
1. CLAUDE.md が優先。ロゴ・配色（CSS の色の変数の値）・フォントは変えない（12章4）。スキルの提案する色やフォントは使わない
2. このサイトは React ではなく静的 HTML と少しの JavaScript。motion-dev / motionsites の React 向けコードはそのまま使わず、考え方（動きの量、prefers-reduced-motion、表示速度）だけを参考にする
3. 共通テンプレート・CSS・JS は Codex の担当。Claude が使うときは記事・SNS の見せ方の検討や、Codex への改善提案に使う
4. 公開前は `python3 build.py && python3 tools/check.py && node tools/ui_check.mjs` を必ず通す
