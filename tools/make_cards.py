#!/usr/bin/env python3
"""Contact cards (A6 PDF) to print or keep on the phone: emergency numbers, the One-Stop Consultation Center and a QR code
to the site (2026-12-18 owner brief). One card per language + a Japanese/English card companies can give their staff.

    pip install segno          # QR codes (only needed for this tool)
    python3 tools/make_cards.py

Writes static/cards/lwt-card-<lang>.pdf and static/cards/lwt-card-business-ja.pdf. Numbers come from content/help/phones.json
(the same checked data as the help pages), so re-run this after a number changes.
"""
import html
import json
import pathlib
import subprocess
import tempfile

import segno

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI = json.loads((ROOT / "content/ui.json").read_text(encoding="utf-8"))
PH = json.loads((ROOT / "content/help/phones.json").read_text(encoding="utf-8"))
SITE = json.loads((ROOT / "content/site.json").read_text(encoding="utf-8"))
OUT = ROOT / "static/cards"
BASE = "https://liveworktoyama.com"
HOT = {"en": "hot_en", "easy": "hot_ja", "ja": "hot_ja", "vi": "hot_vi", "id": "hot_id"}
FILL = {  # blank lines to write on by hand (nothing is collected)
    "en": ["My address", "My workplace / phone"], "easy": ["じぶんの じゅうしょ", "かいしゃ・でんわ"],
    "ja": ["自分の住所", "勤務先・電話"], "vi": ["Địa chỉ của tôi", "Nơi làm việc / điện thoại"],
    "id": ["Alamat saya", "Tempat kerja / telepon"],
}
TITLE = {"en": "Help numbers in Toyama", "easy": "こまったときの でんわ（とやま）", "ja": "困ったときの連絡先（富山県）",
         "vi": "Số điện thoại khi gặp khó khăn ở Toyama", "id": "Nomor bantuan di Toyama"}
SCAN = {"en": "More help in your language", "easy": "くわしくは ここから", "ja": "くわしくはサイトへ",
        "vi": "Xem thêm bằng tiếng Việt", "id": "Info lebih lanjut dalam bahasa Indonesia"}
e = html.escape


def qr(url):
    return segno.make(url, error="m").svg_inline(scale=3, dark="#00255f", border=1)


def rows(keys, lang, sub=None):
    out = []
    for k in keys:
        p = PH[k]
        extra = f'<small>{e(p["label"][sub])}</small>' if sub and sub != lang else ""
        out.append(f'<tr class="{"red" if p.get("red") else ""}"><th>{e(p["num"])}</th><td>{e(p["label"][lang])}{extra}</td></tr>')
    return "".join(out)


def card(lang, title, keys, url, scan, foot, sub=None, fill=None):
    logo = (ROOT / "static/img/brand/wordmark.png").read_bytes()
    import base64
    logo64 = base64.b64encode(logo).decode()
    fills = "".join(f'<p class="fill">{e(f)}:</p>' for f in (fill or []))
    return f"""<!doctype html><html lang="{UI[lang]['html_lang']}"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@500;700;900&family=Noto+Sans:wght@500;700&display=block" rel="stylesheet">
<style>@page{{size:105mm 148mm;margin:0}}*{{box-sizing:border-box;margin:0}}
body{{width:105mm;height:148mm;overflow:hidden;padding:5mm 6mm 4mm;font-family:{"'Noto Sans'," if lang == "vi" else ""}'Zen Kaku Gothic New',sans-serif;color:#1a1a1a;font-size:7.3pt;line-height:1.3;display:flex;flex-direction:column;border-top:3mm solid #00255f}}
.top{{display:flex;justify-content:space-between;align-items:center}}.top img{{height:7mm}}
h1{{font-size:11.5pt;color:#00255f;margin:3mm 0 2mm;line-height:1.25}}
table{{width:100%;border-collapse:collapse}}th{{text-align:left;font-size:10pt;white-space:nowrap;padding:.8mm 2mm .8mm 0;color:#00255f;vertical-align:top}}
td{{padding:.8mm 0;border-bottom:.2mm solid #d5dbe3;vertical-align:top}}td small{{display:block;color:#555;font-size:6.2pt}}
tr.red th{{color:#c9372e}}.fill{{border-bottom:.2mm solid #888;padding-top:2.6mm;font-size:6.8pt;color:#555}}
.bottom{{margin-top:auto;display:flex;gap:3mm;align-items:center;border-top:.6mm solid #e07a2e;padding-top:2.5mm}}
.bottom svg{{width:18mm;height:18mm;flex:none}}.bottom b{{color:#00255f;font-size:9pt}}.bottom p{{font-size:7.4pt}}</style></head><body>
<div class="top"><img src="data:image/png;base64,{logo64}" alt="Live &amp; Work Toyama"></div>
<h1>{e(title)}</h1><table>{rows(keys, lang, sub)}</table>{fills}
<div class="bottom">{qr(url)}<div><b>{e(scan)}</b><p>{e(url.split("?")[0].replace("https://", ""))}</p><p>{foot}</p></div></div>
</body></html>"""


def render(pairs):
    js = """const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage();
for(const [h,o] of JSON.parse(process.argv[1])){await p.goto('file://'+h,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);
if(await p.evaluate(()=>document.body.scrollHeight>document.body.clientHeight+1))throw new Error('card too long: '+h);
await p.pdf({path:o,width:'105mm',height:'148mm',printBackground:true});}await b.close();})();"""
    subprocess.run(["node", "-e", js, json.dumps(pairs)], check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = pathlib.Path(tempfile.mkdtemp())
    pairs = []
    for lang in SITE["langs"]:
        keys = ["119", "110", "7119", "8000", "tic", HOT[lang], "immig_info"]
        url = f"{BASE}/{lang}/help/?utm_source=card&utm_medium=print&utm_campaign=contact_card"
        h = card(lang, TITLE[lang], keys, url, SCAN[lang], e(UI[lang]["help_no_tap"]), fill=FILL[lang])
        f = tmp / f"{lang}.html"
        f.write_text(h, encoding="utf-8")
        pairs.append([str(f), str(OUT / f"lwt-card-{lang}.pdf")])
    # for companies: Japanese with English under each line, QR to the multilingual help pages
    keys = ["119", "110", "7119", "8000", "tic", "hot_en", "hot_vi", "hot_id"]
    url = f"{BASE}/en/help/?utm_source=card&utm_medium=print&utm_campaign=contact_card_business"
    foot = "社員に配布できます（無料・印刷自由）。企業向け: liveworktoyama.com/business/"
    h = card("ja", "外国人社員のための連絡先カード / Help numbers in Toyama", keys, url,
             "5言語の案内 / Help in 5 languages", e(foot), sub="en", fill=["勤務先・電話 / Workplace & phone"])
    f = tmp / "business.html"
    f.write_text(h, encoding="utf-8")
    pairs.append([str(f), str(OUT / "lwt-card-business-ja.pdf")])
    render(pairs)
    print(f"cards: {len(pairs)} PDFs in {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
