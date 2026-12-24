#!/usr/bin/env python3
"""Service guide for companies (A4, 2 pages, PDF): what someone needs to discuss the plans inside the company (2026-12-23).

    python3 tools/make_service_guide.py      # writes static/cards/lwt-service-guide-ja.pdf

Prices and wording follow content/pages-ja/business.html. When a price changes there, change PLANS here and run this again;
tools/check.py fails when a price in this file is no longer on the business page.
"""
import base64
import html
import json
import pathlib
import subprocess
import tempfile

import segno

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "static/cards/lwt-service-guide-ja.pdf"
MADE = "2026年12月24日"
PLANS = [  # name, price, what it is, good for
    ("お試しプラン", "30,000円", "今の求人を、英語とやさしい日本語のページに作り直して掲載。ベトナム語・インドネシア語は1言語10,000円で追加", "まず1つの求人で試したい"),
    ("採用診断", "50,000円", "求人1件・採用ページ・面接・受け入れ準備を確認し、直す点を報告書に。打ち合わせ2回つき", "応募が来ない理由を知りたい"),
    ("採用コンサルティング", "月60,000円（3か月から）", "月2回の打ち合わせとメール相談。募集条件・求人・面接・受け入れの見直し", "進め方を相談したい"),
    ("求人の有料掲載（PR）", "1求人 月10,000円", "5言語でまとめ、求人一覧などの上部に「PR」と表示して掲載。1か月から", "目立たせたい"),
    ("採用スタートパック", "初期100,000円＋月30,000円", "多言語の求人ページ、SNS広告の設定と運用、月1回の報告", "続けて応募を集めたい"),
    ("留学生アルバイト採用プラン", "初期30,000円＋月15,000円", "魚津・黒部・滑川周辺の飲食店・小売・ホテル・食品工場向け", "留学生を採りたい"),
    ("受け入れ準備セット", "50,000円〜", "多言語の生活ガイド、就業規則・社内マニュアルの多言語版、職場の掲示物", "入社前に資料を整えたい"),
    ("通訳", "対面 10,000円／時間", "面接・入社時の説明。対面は2時間から。オンラインは5,000円／30分", "言葉だけ手伝ってほしい"),
]
FLOW = [("無料ヒアリング（30分）", "職種、人数、条件、受け入れ体制をうかがいます"), ("求人ページの制作", "多言語版を作り、条件の最終確認は貴社にお願いします"),
        ("発信・広告の配信", "国籍で対象を絞ることはしません"), ("応募は貴社へ直接", "受付、選考、合否の判断は貴社で行います"),
        ("月1回の報告", "表示数・クリック数・応募数をもとに見直します（採用スタートパック）")]
NOT = ["求職者の紹介、応募の取り次ぎ、合否の判断（職業紹介は行っていません）", "貴社に代わる候補者探し・応募の勧誘", "成功報酬の請求", "在留資格の個別の判断、申請書類の作成（行政書士をご案内します）", "特定技能の義務的支援の代行"]
CHECK = ["採りたい職種・人数・時期", "必要な日本語のレベルと、その理由（仕事のどの場面で使うか）", "給与・勤務時間・休日・寮や通勤の条件", "入社後に仕事と生活を教える担当者", "予算（制作費と、広告費を使う場合の月額）"]
e = html.escape


def doc():
    logo = base64.b64encode((ROOT / "static/img/brand/wordmark.png").read_bytes()).decode()
    qr = segno.make("https://liveworktoyama.com/business/?utm_source=service_guide&utm_medium=pdf", error="m").svg_inline(scale=3, dark="#00255f", border=1)
    plans = "".join(f"<tr><th>{e(n)}</th><td class=p>{e(p)}</td><td>{e(w)}</td><td>{e(g)}</td></tr>" for n, p, w, g in PLANS)
    flow = "".join(f"<li><b>{e(a)}</b><br>{e(b)}</li>" for a, b in FLOW)
    li = lambda xs: "".join(f"<li>{e(x)}</li>" for x in xs)
    return f"""<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>Live & Work Toyama 企業向けサービス資料</title>
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@500;700;900&display=block" rel="stylesheet">
<style>@page{{size:A4;margin:0}}*{{box-sizing:border-box;margin:0}}body{{font:500 9.6pt/1.65 'Zen Kaku Gothic New',sans-serif;color:#1c2430}}
.pg{{width:210mm;height:297mm;padding:0 16mm 12mm;overflow:hidden;display:flex;flex-direction:column;page-break-after:always}}.pg:last-child{{page-break-after:auto}}
.hd{{background:#00255f;color:#fff;margin:0 -16mm;padding:13mm 16mm 10mm}}.hd h1{{font-size:21pt;font-weight:900;line-height:1.35}}.hd p{{margin-top:3mm;font-size:10.5pt}}
.bar{{display:flex;justify-content:space-between;align-items:center;padding:6mm 0 3mm}}.bar img{{height:9mm}}.bar span{{color:#56606d;font-size:8.5pt}}
h2{{color:#00255f;font-size:13pt;font-weight:900;border-left:1.4mm solid #037a50;padding-left:3mm;margin:6mm 0 2.5mm;line-height:1.3}}
.v{{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4mm;margin-top:6mm}}.v div{{border:.3mm solid #cfd8e4;border-radius:2mm;padding:3.5mm}}.v b{{display:block;color:#037a50;font-size:11pt}}
table{{width:100%;border-collapse:collapse;font-size:8.8pt;line-height:1.5}}th,td{{border-bottom:.25mm solid #cfd8e4;padding:2mm 2mm 2mm 0;text-align:left;vertical-align:top}}thead th{{color:#56606d;font-size:8pt}}
tbody th{{width:36mm;color:#00255f}}td.p{{width:37mm;font-weight:700}}td:last-child{{width:34mm}}ol,ul{{padding-left:5.5mm}}li{{margin-bottom:1.2mm}}
.two{{display:grid;grid-template-columns:1fr 1fr;gap:9mm}}.n{{color:#56606d;font-size:8.2pt;margin-top:2mm}}
.ct{{margin-top:auto;background:#eef4f1;border-radius:2mm;padding:5mm;display:flex;gap:5mm;align-items:center}}.ct svg{{width:25mm;height:25mm;flex:none}}.ct b{{font-size:12pt;color:#00255f}}</style></head><body>
<section class="pg"><div class="hd"><h1>富山で、外国人スタッフの採用を<br>始めたい企業さまへ</h1><p>外国人に届く求人をつくり、応募は貴社に直接届きます。</p></div>
<div class="v"><div><b>成功報酬なし</b>定額（税抜）です。採用が決まっても追加の費用はありません</div><div><b>多言語で届く</b>英語・やさしい日本語・ベトナム語・インドネシア語のページを作ります</div><div><b>30,000円から</b>1つの求人、1名の採用からご相談いただけます</div></div>
<h2>プランと料金（すべて税抜）</h2><table><thead><tr><th>プラン</th><th>料金</th><th>内容</th><th>こんなときに</th></tr></thead><tbody>{plans}</tbody></table>
<p class="n">広告費は実費で、貴社から広告媒体へ直接お支払いいただきます。ご請求時に消費税を加算します。</p>
<h2>富山県の外国人住民</h2><p>25,714人（総人口の2.6％）で、前年から1,929人増えました。多い順に、ベトナム 5,836人、中国 4,339人、インドネシア 3,297人、フィリピン 2,983人です。</p>
<p class="n">2026年1月1日現在。出典：富山県「富山県内における外国人住民数について」</p></section>
<section class="pg"><div class="bar"><img src="data:image/png;base64,{logo}" alt=""><span>企業向けサービス資料（{MADE}作成）</span></div>
<h2>求人ページ・広告の流れ</h2><ol>{flow}</ol>
<div class="two"><div><h2>私たちが行わないこと</h2><ul>{li(NOT)}</ul></div><div><h2>社内で決めておくとよいこと</h2><ul>{li(CHECK)}</ul></div></div>
<h2>よくあるご質問</h2>
<p><b>応募は来ますか？</b><br>業種や条件によって変わり、応募や採用をお約束するものではありません。数字をもとに原稿と配信を見直します。</p>
<p style="margin-top:2.5mm"><b>人材紹介会社とは何が違いますか？</b><br>候補者の推薦はしません。求人を外国人に伝わる形にして発信するところまでを担当し、選考は貴社で行います。</p>
<p style="margin-top:2.5mm"><b>相談だけでも費用はかかりますか？</b><br>かかりません。お見積りを確認してから、お申し込みになります。</p>
<div class="ct">{qr}<div><b>無料ヒアリング（30分）のお申し込み</b><p>info@liveworktoyama.com<br>liveworktoyama.com/business/</p><p class="n">運営：Oiyo（おいよ）／ Live &amp; Work Toyama。民間の情報サイトです。最新の料金と内容はサイトをご覧ください。</p></div></div></section></body></html>"""


def main():
    f = pathlib.Path(tempfile.mkdtemp()) / "guide.html"
    f.write_text(doc(), encoding="utf-8")
    js = """const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage();const [h,o]=JSON.parse(process.argv[1]);
await p.goto('file://'+h,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);
if(await p.evaluate(()=>[...document.querySelectorAll('.pg')].some(x=>x.scrollHeight>x.clientHeight+1)))throw new Error('page too long');
await p.pdf({path:o,format:'A4',printBackground:true});await b.close();})();"""
    subprocess.run(["node", "-e", js, json.dumps([str(f), str(OUT)])], check=True)
    print(OUT.relative_to(ROOT), OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
