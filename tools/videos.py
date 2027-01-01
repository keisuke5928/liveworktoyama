"""Answers from our videos: /<lang>/videos/ and a short strip on the home page (2027-01-01). Texts: content/videos.json.

Reels are watched a thousand times or more, but the link in the Instagram profile opened a home page that said nothing about them.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
D = json.loads((ROOT / "content/videos.json").read_text(encoding="utf-8"))


def cover(v):
    return f'<img src="/img/videos/{v["id"]}.webp" width="360" height="640" alt="" loading="lazy" decoding="async">'


def strip(b, lang):
    """Home page: four videos. static/assets/site.js moves it up for people who come from Instagram."""
    esc, x = b["esc"], D["text"][lang]
    cards = "".join(f'<li><a href="/{lang}/videos/#{v["id"]}" data-cta="home_video">{cover(v)}<b>{esc(v["q"][lang])}</b></a></li>' for v in D["items"][:4])
    return (f'<div class="shead"><h2 class="sh">{esc(x["home"])}</h2><a href="/{lang}/videos/">{esc(x["all"])} →</a></div>'
            f'<ul class="vstrip" role="list">{cards}</ul>')


def build(b, lang):
    esc, t = b["esc"], b["t"]
    x = D["text"][lang]
    path = f"/{lang}/videos/"
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (x["h1"], path)]
    cards = ""
    for v in D["items"]:
        label = x["calc"] if v["link"] == "take-home-pay" else x["list"] if v.get("hash") else x["guide"]
        cards += (f'<article class="card vcard" id="{v["id"]}">{cover(v)}<div><h2>{esc(v["q"][lang])}</h2><p>{esc(v["a"][lang])}</p>'
                  f'<div class="btns"><a class="btn sm" href="/{lang}/{v["link"]}/{"#" + v["hash"] if v.get("hash") else ""}" data-cta="video_guide">{esc(label)}</a>'
                  f'<a class="btn sm ghost" href="{esc(v["ig"])}" rel="noopener" target="_blank" data-cta="video_watch">{esc(x["watch"])}</a></div>'
                  f'<p class="note"><time datetime="{v["date"]}">{b["fmt_date"](v["date"], lang)}</time></p></div></article>')
    body = b["band"](b["crumbs_html"](crumbs, lang) + f'<h1>{esc(x["h1"])}</h1><p class="lead">{esc(x["lead"])}</p>')
    body += "\n" + b["band"](f'<div class="vlist">{cards}</div><p class="note">{esc(x["ai"])}</p>' + b["share_block"](lang, path, x["h1"], kind="page"))
    ld = [b["crumbs_ld"](crumbs), {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": b["UI"][lang]["hreflang"], "mainEntity": [
        {"@type": "Question", "name": v["q"][lang], "acceptedAnswer": {"@type": "Answer", "text": v["a"][lang]}} for v in D["items"]]}]
    b["page"](lang, path, x["h1"], x["desc"], body, section="videos", slim=False, alternates=b["alts"](lambda l: f"/{l}/videos/"), jsonld=ld,
              lastmod=D.get("updated", "2027-01-01"))
