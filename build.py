#!/usr/bin/env python3
"""Live & Work Toyama: build the static site from content/ into _site/.

Usage: python3 build.py
No external packages are needed (Python 3.9+).

Content layout
  content/site.json                 site settings (domain, GA4 ID, Search Console token)
  content/ui.json                   interface text for each language
  content/news/<id>/meta.json       date, category, region, image, sources, related guides
  content/news/<id>/<lang>.md       title, description, +++ short / +++ body / +++ meaning
  content/guides/<slug>/meta.json   order, last checked, pillar
  content/guides/<slug>/<lang>.md   title, description, body, +++ links
  content/pages-ja/<name>.html      Japanese-only pages (business, partners, about)
"""
import datetime
import functools
import hashlib
import html
import json
import math
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import quote, urlsplit
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent / "tools"))
import readable  # noqa: E402  article text -> easy-to-scan blocks
import paycalc  # noqa: E402  take-home pay calculator
import hirelist  # noqa: E402  companies that want foreign students, and short addresses for our videos
import videos  # noqa: E402  answers from our reels
import paidleave  # noqa: E402  paid leave calculator
import minwage  # noqa: E402  minimum wage table
import garbagetable  # noqa: E402  garbage bags by municipality
import onlinefee  # noqa: E402  window and online immigration fees
import kenjobs  # noqa: E402  construction jobs of the Specified Skilled Worker
import overtime  # noqa: E402  overtime pay table
import paystats  # noqa: E402  pay counted from the job listings
import studytable  # noqa: E402  Japanese language school table

ROOT = Path(__file__).resolve().parent
C = ROOT / "content"
OUT = ROOT / "_site"
SITE = json.loads((C / "site.json").read_text(encoding="utf-8"))
UI = json.loads((C / "ui.json").read_text(encoding="utf-8"))
LANGS = SITE["langs"]
BASE = SITE["base_url"].rstrip("/")
TODAY_JST = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).date()
CHAIN = {"en": ["en"], "easy": ["easy", "ja", "en"], "ja": ["ja", "en"], "vi": ["vi", "en"], "id": ["id", "en"]}
SCENE = (C / "scene.svg").read_text(encoding="utf-8")
esc = lambda s: html.escape(str(s), quote=True)


def web_url(value):
    """Return an absolute HTTP(S) URL suitable for a published link."""
    if not isinstance(value, str) or not re.match(r"https?://[^/]", value, re.I):
        return ""
    if re.search(r"[\x00-\x20\x7f\\]", value):
        return ""
    try:
        parts = urlsplit(value)
        if (not parts.hostname or parts.username is not None or
                re.search(r'[%<>"^|`{}]', parts.netloc) or
                (parts.port is not None and not 0 <= parts.port <= 65535)):
            return ""
    except ValueError:
        return ""
    return value


def web_link(url, label, attrs=' target="_blank" rel="noopener"'):
    """Render a link when its destination passes validation. label is escaped HTML."""
    url = web_url(url)
    return f'<a href="{esc(url)}"{attrs}>{label}</a>' if url else label


def t(lang, key, **kw):
    for l in CHAIN.get(lang, [lang, "en"]):
        if key in UI.get(l, {}):
            s = UI[l][key]
            return s.format(**kw) if kw else s
    raise KeyError(f"ui.json: missing '{key}'")


def pick(value, lang):
    """A value can be a plain string or {lang: string}."""
    if isinstance(value, dict):
        for l in CHAIN.get(lang, [lang, "en"]):
            if value.get(l):
                return value[l]
        return next(iter(value.values()))
    return value


# ---------------------------------------------------------------- markdown
def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)

    def link(m):
        text = m.group(1)
        url = html.unescape(m.group(2))
        if web_url(url):
            return web_link(url, text)
        if not re.search(r"[\x00-\x20\x7f\\]", url) and (
            url.startswith("#") or (url.startswith("/") and not url.startswith("//"))
            or re.fullmatch(r"(?:mailto|tel):[^:]+", url, re.I)
        ):
            return f'<a href="{esc(url)}">{text}</a>'
        return text

    return tel_links(re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, s))


# A phone number in the text: one tap calls it, and it never breaks over two lines (2027-01-02). Short numbers such as 119 and 110
# never match, so they are never links. Numbers inside links and fax numbers stay as they are.
TEL_RE = re.compile(r"(<a\b.*?</a>|<[^>]+>|(?:FAX|Fax|fax|ファクス|ファックス)[^<\d]{0,8}[\d-]+)|(?<![\d-])(0\d{1,3}-\d{2,4}-\d{3,4})(?![\d-])", re.S)


def tel_links(s):
    return TEL_RE.sub(lambda m: m.group(1) or f'<a class="teln" href="tel:{m.group(2).replace("-", "")}" data-cta="tel_text">{m.group(2)}</a>', s)


def parse_blocks(text):
    """Very small Markdown subset: ## / ### headings, 1. lists, - lists, paragraphs."""
    blocks, para, lst = [], [], None

    def flush():
        nonlocal para, lst
        if para:
            blocks.append(("p", " ".join(para)))
            para = []
        if lst:
            blocks.append(lst)
            lst = None

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            flush()
            continue
        m_ol, m_ul = re.match(r"^\d+\.\s+(.*)", line), re.match(r"^[-*]\s+(.*)", line)
        if line.startswith("### "):
            flush(); blocks.append(("h3", line[4:]))
        elif line.startswith("## "):
            flush(); blocks.append(("h2", line[3:]))
        elif m_ol or m_ul:
            kind = "ol" if m_ol else "ul"
            if para:
                blocks.append(("p", " ".join(para))); para = []
            if not lst or lst[0] != kind:
                if lst:
                    blocks.append(lst)
                lst = (kind, [])
            lst[1].append((m_ol or m_ul).group(1))
        else:
            if lst:
                blocks.append(lst); lst = None
            para.append(line)
    flush()
    return blocks


def render_blocks(blocks, h2_ids=False):
    out = []
    for i, (kind, val) in enumerate(blocks):
        if kind in ("ol", "ul"):
            out.append(f"<{kind}>" + "".join(f"<li>{inline(x)}</li>" for x in val) + f"</{kind}>")
        elif kind == "h2" and h2_ids:
            out.append(f'<h2 id="q{i}" tabindex="-1">{inline(val)}</h2>')
        else:
            out.append(f"<{kind}>{inline(val)}</{kind}>")
    return "\n".join(out)


def article_blocks(text, lang):
    return readable.blocks(parse_blocks(text), lang)


def contents_html(topics, lang, open_max=0):
    """The page's own table of contents. Open from the start when it is short enough (open_max)."""
    if len(topics) < 3:
        return ""
    links = "".join(f'<li><a href="#{target}">{esc(label)}</a></li>' for target, label in topics)
    return (f'<details class="guide-contents"{" open" if len(topics) <= open_max else ""}>'
            f'<summary>{esc(t(lang, "guide_contents"))}</summary><ol>{links}</ol></details>')


def md(text):
    return render_blocks(parse_blocks(text))


def plain(s):
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    return s.replace("**", "")


def faq_from_blocks(blocks):
    """Question headings (##) and the text under them, for FAQPage data."""
    faq, cur = [], None
    for kind, val in blocks:
        if kind == "h2":
            cur = {"q": plain(val), "a": []}
            faq.append(cur)
        elif cur is not None:
            cur["a"].extend(plain(x) for x in (val if kind in ("ol", "ul") else [val]))
    return [f for f in faq if f["a"] and f["q"].rstrip().endswith(("?", "？", "か"))]


def read_doc(path):
    """Front matter (key: value lines until ---), then sections split by '+++ name'."""
    text = path.read_text(encoding="utf-8")
    head, _, body = text.partition("\n---\n")
    meta = {}
    for line in head.splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()
    sections, name, buf = {}, "body", []
    for line in body.splitlines():
        m = re.match(r"^\+\+\+\s*(\w+)\s*$", line)
        if m:
            sections[name] = "\n".join(buf).strip()
            name, buf = m.group(1), []
        else:
            buf.append(line)
    sections[name] = "\n".join(buf).strip()
    return meta, sections


def reading_minutes(text, lang):
    text = re.sub(r"<[^>]+>", "", text)
    if lang in ("ja", "easy"):
        n = len(re.sub(r"\s", "", text)) / 450
    else:
        n = len(text.split()) / 200
    return max(1, math.ceil(n))


def short_date(iso, lang):
    y, m, d = [int(x) for x in iso.split("-")]
    ms = t(lang, "months_short")[m - 1] if lang in ("en", "id") else ""
    return t(lang, "date_short", m=m, d=d, month_s=ms)


def fmt_date(iso, lang):
    y, m, *rest = [int(x) for x in iso.split("-")]
    d = rest[0] if rest else None
    month = t(lang, "months")[m - 1]
    key = "date_format" if d else "month_format"
    return t(lang, key, y=y, m=m, d=d, month=month)


# ---------------------------------------------------------------- content
def load_guides():
    guides = []
    for d in sorted((C / "guides").iterdir()):
        if not d.is_dir():
            continue
        meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
        g = {"slug": d.name, **meta, "lang": {}}
        for lang in LANGS:
            f = d / f"{lang}.md"
            if f.exists():
                fm, sec = read_doc(f)
                g["lang"][lang] = {**fm, **sec}
        guides.append(g)
    return sorted(guides, key=lambda g: g.get("order", 99))


def load_news():
    news = []
    for d in sorted((C / "news").iterdir()):
        if not d.is_dir():
            continue
        meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
        n = {"slug": d.name, **meta, "lang": {}}
        for lang in LANGS:
            f = d / f"{lang}.md"
            if f.exists():
                fm, sec = read_doc(f)
                n["lang"][lang] = {**fm, **sec}
        news.append(n)
    return sorted(news, key=lambda n: (n["date"], n["slug"]), reverse=True)


PHOTOS = json.loads((C / "photos.json").read_text(encoding="utf-8")) if (C / "photos.json").exists() else {}
GUIDES = load_guides()
NEWS = load_news()


def news_views():
    """Page views per article (all languages together) in the last 28 days, from docs/metrics/latest.json."""
    f = ROOT / "docs" / "metrics" / "latest.json"
    try:
        m = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    views = m.get("news_views_28d")
    if isinstance(views, dict):
        return {k: int(v) for k, v in views.items()}
    views = {}  # older files only have the top pages
    for p in (m.get("last28d") or {}).get("pages") or []:
        hit = re.match(r"^/[a-z]+/news/([^/]+)/?$", p.get("pagePath", ""))
        if hit:
            views[hit.group(1)] = views.get(hit.group(1), 0) + int(p.get("screenPageViews", 0))
    return views


NEWS_VIEWS = news_views()
NEW_DAYS = 3  # articles this new have no reading data yet, so they stay on top


def news_by_reads():
    """News list order: articles from the last NEW_DAYS days first (newest first), then the most read in the last 28 days."""
    def is_new(n):
        return (TODAY_JST - datetime.date.fromisoformat(n["date"])).days < NEW_DAYS
    fresh = [n for n in NEWS if is_new(n)]
    rest = sorted((n for n in NEWS if not is_new(n)), key=lambda n: (NEWS_VIEWS.get(n["slug"], 0), n["date"]), reverse=True)
    return fresh + rest
for _n in NEWS:  # a free photo (content/photos.json) replaces the template image on the page and in cards; OGP keeps the template card
    _n["card_img"] = PHOTOS[_n["photo"]]["src"] if _n.get("photo") in PHOTOS else _n["image"]
GUIDE_BY_SLUG = {g["slug"]: g for g in GUIDES}


def make_thumbnails():
    try:
        from PIL import Image, ImageOps
    except ImportError:
        print("Pillow unavailable; news cards use original images.")
        return
    directory = OUT / "img/thumbs"
    directory.mkdir(parents=True, exist_ok=True)
    home_slugs = {n["slug"] for n in NEWS[:3]}
    for n in NEWS:
        with Image.open(ROOT / "static" / n["card_img"].lstrip("/")) as source:
            image = source.convert("RGB")
            variants = [(360, 189), (720, 378)]
            if n["slug"] in home_slugs:
                variants += [(120, 120), (240, 240)]
            for width, height in variants:
                # Match the existing homepage's 80% horizontal crop on phones.
                crop = (0.8, 0.5) if width == height else (0.5, 0.5)
                thumb = ImageOps.fit(image, (width, height), Image.Resampling.LANCZOS, centering=crop)
                thumb.save(directory / f'{n["slug"]}-{width}.webp', "WEBP", quality=78, method=6)


def news_card_image(n, home=False):
    css_class = "" if home else ' class="thumb"'
    original = (f'<img{css_class} src="{n["card_img"]}" width="1200" height="630"'
                ' alt="" loading="lazy" decoding="async">')
    slug = n["slug"]
    if not (OUT / "img/thumbs" / f"{slug}-720.webp").is_file():
        return original
    stem = f"/img/thumbs/{slug}"
    mobile = (f'<source type="image/webp" media="(max-width:700px)" sizes="112px" width="240" height="240"'
              f' srcset="{stem}-120.webp 120w, {stem}-240.webp 240w">') if home else ""
    sizes = "auto, (max-width:972px) 45vw, 380px" if home else "auto, (max-width:600px) calc(90vw - 42px), 220px"
    return (f'<picture>{mobile}<source type="image/webp" width="720" height="378" sizes="{sizes}"'
            f' srcset="{stem}-360.webp 360w, {stem}-720.webp 720w">{original}</picture>')


# ---------------------------------------------------------------- layout
GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>'
CSS_V = hashlib.md5((ROOT / "static/assets/style.css").read_bytes()).hexdigest()[:8]
JS_V = hashlib.md5((ROOT / "static/assets/site.js").read_bytes() + (ROOT / "static/assets/jobsearch.js").read_bytes()).hexdigest()[:8]
LEAVE_V = hashlib.md5((ROOT / "static/assets/paidleave.js").read_bytes()).hexdigest()[:8]
PAY_V = hashlib.md5((ROOT / "static/assets/paycalc.js").read_bytes()).hexdigest()[:8]
CONTENT_SEARCH_V = hashlib.md5((ROOT / "static/assets/contentsearch.js").read_bytes()).hexdigest()[:8]
SEARCH_ALIASES = json.loads((C / "search-aliases.json").read_text(encoding="utf-8"))
HELP_FIRST_STEPS = json.loads((C / "help-first-steps.json").read_text(encoding="utf-8"))
PAGES = []  # collected for the sitemap
HIDDEN = []  # automatic pages with noindex: sitemap-hidden.xml asks Google to read them again and drop them
# Google had 6,931 pages of ours on 21 Dec and every section vanished from search the next day. noindex (26 Dec) only works once
# Google reads the page again, and on 28 Dec it still had nearly all of them. The list is no longer written after HIDDEN_UNTIL.
HIDDEN_SINCE, HIDDEN_UNTIL = "2026-12-30", "2027-03-01"
AUTO_PAGE = re.compile(r"^/[a-z]+/(jobs/.|employers/.)")


def org_ld():
    return {
        "@type": "Organization",
        "@id": BASE + "/#org",
        "name": "Oiyo",
        "alternateName": "おいよ",
        "url": BASE + "/",
        "logo": {"@type": "ImageObject", "url": BASE + "/img/logo.png", "width": 512, "height": 512},
        "address": {"@type": "PostalAddress", "addressRegion": "Toyama", "addressCountry": "JP"},
        "brand": {"@type": "Brand", "name": SITE["name"]},
        "email": "info@liveworktoyama.com",
        "sameAs": [u for u in SITE.get("social", {}).values() if web_url(u)],
        "contactPoint": {"@type": "ContactPoint", "contactType": "customer support", "email": "info@liveworktoyama.com", "availableLanguage": ["ja", "en"]},
    }


def collection_ld(name, path, lang, parts):
    return {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": name,
        "url": BASE + path,
        "inLanguage": UI[lang]["hreflang"],
        "hasPart": parts,
    }


def guide_tiles(lang, slugs):
    tiles = []
    for slug in slugs:
        g = GUIDE_BY_SLUG.get(slug)
        if not g or lang not in g["lang"]:
            continue
        d = g["lang"][lang]
        tiles.append(
            f'<a class="card gtile" href="/{lang}/guides/{slug}/" data-cta="hub_guide">'
            f'<b>{esc(d["title"])}</b><span class="note">{esc(d.get("description", ""))}</span></a>'
        )
    return "".join(tiles)


def crumbs_ld(items):
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": BASE + path}
            for i, (name, path) in enumerate(items)
        ],
    }


def crumbs_html(items, lang):
    lis = []
    for i, (name, path) in enumerate(items):
        if i == len(items) - 1:
            lis.append(f'<li aria-current="page">{esc(name)}</li>')
        else:
            lis.append(f'<li><a href="{path}">{esc(name)}</a></li>')
    return f'<nav class="crumbs" aria-label="{esc(t(lang, "breadcrumb"))}"><ol>{"".join(lis)}</ol></nav>'


def lang_switch(lang, alternates, ja_only=False):
    cur = "ja" if ja_only else lang
    items = []
    for l in LANGS:
        href = alternates.get(l) or f"/{l}/"
        current = ' aria-current="true"' if (l == cur and not ja_only) or (ja_only and l == "ja" and alternates.get("ja")) else ""
        items.append(
            f'<li><a href="{href}" lang="{UI[l]["html_lang"]}" hreflang="{UI[l]["hreflang"]}" data-lang="{l}" data-cta="lang_menu_{l}"{current}>{esc(UI[l]["lang_name"])}</a></li>'
        )
    items.append('<li><a href="/my/" lang="my" hreflang="my" data-cta="lang_my_menu">မြန်မာ</a></li>')
    note = f'<li><p class="only">{esc(t("ja", "ja_only_note"))}</p></li>' if ja_only else ""
    label = UI[cur]["lang_name"]
    return (
        f'<details class="lang" name="header-disclosure"><summary aria-label="{esc(UI[cur]["lang_short"])} – {esc(t(cur, "language"))}: {esc(label)}">{GLOBE}<span class="full">{esc(label)}</span><span class="short">{esc(UI[cur]["lang_short"])}</span></summary>'
        f'<ul>{note}{"".join(items)}</ul></details>'
    )


def tagline_html(lang):
    """The line under the logo. On phones "· by Oiyo" is hidden and the rest may wrap, so it is never cut off (2026-12-18)."""
    main, sep, by = t(lang, "tagline").rpartition(" · ")
    if lang == "ja":  # break only between phrases (外国籍の方のための / 富山の仕事と暮らし), never inside one
        main = "".join(f'<span class="ph">{esc(w)}</span>' for w in main.split(" "))
    else:
        main = esc(main)
    return f'{main}<span class="by"> · {esc(by)}</span>' if sep else esc(by)


def header(lang, section, alternates, ja_only=False):
    nl = "ja" if ja_only else lang
    links = [
        # 2026-12-18: the two pillars first; "Home" is the logo (it was listed twice)
        ("jobs", f"/{nl}/jobs/", t(nl, "nav_jobs")),
        ("help", f"/{nl}/help/", t(nl, "nav_help")),
        ("guides", f"/{nl}/guides/", t(nl, "nav_guides")),
        ("news", f"/{nl}/news/", t(nl, "nav_news")),
        ("students", f"/{nl}/students/", t(nl, "nav_students")),
    ]
    cur_attr = ' aria-current="page"'
    nav = "".join(
        f'<a href="{href}"{cur_attr if key == section else ""}>{esc(label)}</a>' for key, href, label in links
    )
    biz_cur = ' aria-current="page"' if section == "business" else ""
    if nl == "ja":  # job seekers' menus stay simple; businesses find their page in the footer
        nav += f'<a href="/business/" class="biz" lang="ja"{biz_cur}>企業のみなさまへ</a>'
    return (
        f'<a class="skip" href="#main">{esc(t(nl, "skip"))}</a>\n<header>\n  <div class="bar">\n'
        f'    <a class="logo" href="/{nl}/"><picture><source srcset="/img/brand/wordmark-dark.webp" media="(prefers-color-scheme: dark)">'
        f'<img src="/img/brand/wordmark.webp" width="800" height="143" alt="Live &amp; Work Toyama"></picture><small lang="{UI[nl]["html_lang"]}">{tagline_html(nl)}</small></a>\n'
        f'    <nav class="desktop-nav" aria-label="{esc(t(nl, "nav_label"))}">{nav}</nav>\n'
        f'    {lang_switch(lang, alternates, ja_only)}\n'
        f'    <details class="mobile-nav" name="header-disclosure"><summary>{esc(t(nl, "mobile_menu"))}</summary>'
        f'<nav aria-label="{esc(t(nl, "nav_label"))}">{nav}</nav></details>\n  </div>\n</header>\n'
    )


def scene(lang, slim=False):
    s = SCENE.replace(
        'aria-label="Winter in Toyama: the Tateyama mountains over Toyama Bay and a snowy town"',
        f'aria-label="{esc(t(lang, "scene_alt"))}"',
    )
    return s.replace('class="scene"', 'class="scene slim"') if slim else s


def share_block(lang, path, title, kind="article"):
    """Share buttons (2026-12-18 brief: Facebook, Messenger, WhatsApp, LINE, Zalo, Viber, copy link).
    Messenger and Viber open their apps, so they show on phones only (site.js). Zalo has no share link without a
    registered app, so phones get the system share menu, which lists Zalo when it is installed.
    kind is article, guide or page: the heading and lead match the page the reader just finished."""
    url = BASE + path
    u = quote(url, safe="")
    share_text = quote(f"{title} {url}")
    heading = {"guide": "share_guide", "page": "share_page"}.get(kind, "share")
    lead = {"guide": "share_guide_lead", "page": "share_lead"}.get(kind, "share_lead")
    url_label = {"guide": "guide_url", "page": "page_url"}.get(kind, "article_url")
    heading_text = "このページを共有する" if kind == "biz" else t(lang, heading)
    lead_text = "社内の採用担当や現場の方にも送ってください。登録は不要です。" if kind == "biz" else t(lang, lead)
    url_label_text = "ページのリンク" if kind == "biz" else t(lang, url_label)
    copy_lang = "ja" if kind == "biz" else lang
    a = lambda net, href, label, mobile=False: (
        f'<a class="btn sm" href="{href}" target="_blank" rel="noopener" data-share-net="{net}" data-cta="share_{net}"'
        f'{" data-mobile hidden" if mobile else ""}>{label}</a>'
    )
    return (
        f'<section class="sect share" aria-labelledby="h-share"><h2 id="h-share">{esc(heading_text)}</h2>'
        f'<p class="share-lead">{esc(lead_text)}</p><div class="btns">'
        + f'<button class="btn sm" type="button" data-share data-cta="share_native" data-title="{esc(title)}" data-url="{esc(url)}" hidden>{esc(t(copy_lang, "share_native"))}</button>'
        f'<button class="btn sm" type="button" data-copy data-cta="share_copy" data-done="{esc(t(copy_lang, "copied"))}" '
        f'data-manual="{esc(t(copy_lang, "copy_manual"))}" hidden>{esc(t(copy_lang, "copy_link"))}</button>'
        + a("facebook", f"https://www.facebook.com/sharer/sharer.php?u={u}", "Facebook")
        + a("messenger", f"fb-messenger://share/?link={u}", "Messenger", True)
        + a("whatsapp", f"https://wa.me/?text={share_text}", "WhatsApp")
        + a("line", f"https://social-plugins.line.me/lineit/share?url={u}", "LINE")
        + a("viber", f"viber://forward?text={share_text}", "Viber", True)
        + "</div>"
        f'<p class="note" data-copy-status role="status"></p>'
        f'<div class="share-url" data-copy-field><label for="article-url">{esc(url_label_text)}</label>'
        f'<input id="article-url" type="url" value="{esc(url)}" readonly></div>'
        + (follow_links_biz() if kind == "biz" else follow_links(lang)) + '</section>'
    )


def next_help_block(lang, cta):
    """After a news article or life guide: send readers who still need help to the help hub."""
    return (
        f'<section class="sect next-help" aria-labelledby="h-next-help">'
        f'<h2 id="h-next-help">{esc(t(lang, "next_help_h"))}</h2>'
        f'<p>{esc(t(lang, "next_help_lead"))}</p>'
        f'<div class="btns"><a class="btn" href="/{lang}/help/" data-cta="{esc(cta)}">{esc(t(lang, "next_help_cta"))}</a></div>'
        f'</section>'
    )


SOCIAL_LABELS = {"facebook": "Facebook", "instagram": "Instagram", "line": "LINE", "whatsapp": "WhatsApp", "tiktok": "TikTok"}
FOLLOW_KEYS = ("facebook", "line", "whatsapp", "instagram")  # channels that reach readers again (2026-12-18: LINE / WhatsApp channel show up once their URL is in site.json)


def social_label(k):
    return SOCIAL_LABELS.get(k, k.capitalize())


def follow_links(lang):
    """Follow buttons for our channels (2026-12-13: Facebook and Instagram had 0 followers; readers come mostly from Facebook)."""
    social = [(k, u) for k, u in SITE.get("social", {}).items() if web_url(u) and k in FOLLOW_KEYS]
    if not social:
        return ""
    btns = "".join(f'<a class="btn sm ghost" href="{esc(u)}" target="_blank" rel="noopener" data-cta="follow_{k}">{esc(social_label(k))}</a>' for k, u in social)
    return f'<p class="follow-lead">{esc(t(lang, "follow_lead"))}</p><div class="btns">{btns}</div>'


def follow_links_biz():
    """Follow buttons for Japanese employer pages, with copy that fits company readers."""
    social = [(k, u) for k, u in SITE.get("social", {}).items() if web_url(u) and k in FOLLOW_KEYS]
    if not social:
        return ""
    btns = "".join(f'<a class="btn sm ghost" href="{esc(u)}" target="_blank" rel="noopener" data-cta="follow_{k}">{esc(social_label(k))}</a>' for k, u in social)
    return '<p class="follow-lead">企業向けのコラムやお知らせも Facebook などで案内します。フォローはこちら：</p><div class="btns">' + btns + "</div>"


def follow_links_my():
    """Same follow buttons as the other languages, with Burmese copy for /my/."""
    social = [(k, u) for k, u in SITE.get("social", {}).items() if web_url(u) and k in FOLLOW_KEYS]
    if not social:
        return ""
    btns = "".join(
        f'<a class="btn sm ghost" href="{esc(u)}" target="_blank" rel="noopener" data-cta="follow_{k}">{esc(social_label(k))}</a>'
        for k, u in social
    )
    return (
        '<div class="box short" id="follow">'
        "<h2>အသစ်အချက်အလက်များကို ဘယ်မှာ ကြည့်နိုင်သလဲ။</h2>"
        "<p>တိုယာမ၏ နေထိုင်မှုနှင့် အလုပ်အကိုင် အချက်အလက်အသစ်များကို နေ့စဉ် တင်ပါသည်။ "
        "အောက်ပါ ခလုတ်များမှ လိုက်နာကြည့်ရှုနိုင်ပါသည်။ မှတ်ပုံတင်ရန် သို့မဟုတ် ကိုယ်ရေးအချက်အလက် ပေးရန် မလိုပါ။</p>"
        f'<div class="btns">{btns}</div>'
        '<p class="note" lang="en">New life and work updates every day. Follow us. '
        "No sign-up. We do not collect your personal information.</p>"
        "</div>"
    )


def share_block_my():
    """Share buttons for /my/, with Burmese labels. Same tracking as the other languages."""
    path = "/my/"
    title = "မြန်မာဘာသာ အရေးကြီးအချက်များ"
    url = BASE + path
    u = quote(url, safe="")
    share_text = quote(f"{title} {url}")
    a = lambda net, href, label, mobile=False: (
        f'<a class="btn sm" href="{href}" target="_blank" rel="noopener" data-share-net="{net}" data-cta="share_{net}"'
        f'{" data-mobile hidden" if mobile else ""}>{label}</a>'
    )
    return (
        '<section class="sect share" aria-labelledby="h-share"><h2 id="h-share">ဤစာမျက်နှာကို မျှဝေရန်</h2>'
        '<p class="share-lead">အသုံးဝင်ပါက တိုယာမရှိ သူငယ်ချင်းထံ ပို့ပါ။ မှတ်ပုံတင်ရန် မလိုပါ။</p><div class="btns">'
        f'<button class="btn sm" type="button" data-share data-cta="share_native" data-title="{esc(title)}" data-url="{esc(url)}" hidden>မျှဝေရန်</button>'
        f'<button class="btn sm" type="button" data-copy data-cta="share_copy" data-done="ကူးယူပြီးပါပြီ" '
        f'data-manual="အလိုအလျောက် ကူးယူ၍ မရပါ။ ရွေးထားသော လင့်ခ်ကို ကိုယ်တိုင် ကူးယူပါ။" hidden>လင့်ခ်ကို ကူးယူရန်</button>'
        + a("facebook", f"https://www.facebook.com/sharer/sharer.php?u={u}", "Facebook")
        + a("messenger", f"fb-messenger://share/?link={u}", "Messenger", True)
        + a("whatsapp", f"https://wa.me/?text={share_text}", "WhatsApp")
        + a("line", f"https://social-plugins.line.me/lineit/share?url={u}", "LINE")
        + a("viber", f"viber://forward?text={share_text}", "Viber", True)
        + "</div>"
        '<p class="note" data-copy-status role="status"></p>'
        '<div class="share-url" data-copy-field><label for="article-url">စာမျက်နှာ လင့်ခ်</label>'
        f'<input id="article-url" type="url" value="{esc(url)}" readonly></div>'
        '<p class="note" lang="en">Share this page with a friend in Toyama. No sign-up. We do not collect your personal information.</p>'
        "</section>"
    )


def footer(lang):
    nl = lang if lang in LANGS else "en"
    if lang == "my":
        help_link = '<a href="#phone" lang="my">မြန်မာဘာသာဖြင့် တိုင်ပင်ရန်</a>'
    else:
        help_link = f'<a href="/{nl}/guides/help-in-your-language/">{esc(t(nl, "home_help_link"))}</a>'
    return (
        '<footer class="band"><div class="wrap">\n'
        f'  <span>© Live &amp; Work Toyama by Oiyo · Toyama, Japan</span>\n'
        f'  <nav aria-label="Footer">{help_link}<a href="/{nl}/perks/">{esc(t(nl, "nav_perks"))}</a><a href="/about/" lang="ja">About / 掲載方針</a><a href="/business/" lang="ja">企業のみなさまへ</a>'
        f'<a href="/partners/" lang="ja">学校・自治体のみなさまへ</a>'
        '<a href="/my/" lang="my">မြန်မာ</a>'
        + "".join(f'<a href="{esc(u)}" rel="noopener" target="_blank">{esc(social_label(k))}</a>' for k, u in SITE.get("social", {}).items() if web_url(u))
        + '</nav>\n'
        + (f'  <p class="femerg" style="flex-basis:100%"><a href="/{nl}/help/">{esc(t(nl, "nav_help"))}</a>: '
           + " · ".join(f'<b>{esc(PHONES[k]["num"])}</b> {esc(pick(PHONES[k]["short"], nl))}' for k in ("119", "110", "tic") if k in PHONES)
           + '</p>\n' if PHONES else "")
        + f'  <p class="note" style="margin:0;flex-basis:100%">{esc(t(nl, "disclaimer"))} {esc(t(nl, "footer_note2"))}</p>\n'
        "</div></footer>\n"
    )


SHARE_TITLE_MAX = 110
SHARE_DESC_MAX = 200


def strip_site_suffix(title):
    suffix = " | " + SITE["name"]
    text = str(title or "").strip()
    return text[: -len(suffix)].strip() if text.endswith(suffix) else text


def share_clip(text, limit):
    """Keep SNS titles and descriptions readable. Prefer a full sentence, then a word boundary."""
    s = " ".join(str(text or "").split())
    if len(s) <= limit:
        return s
    window = s[:limit]
    for sep in ("。", ". ", "? ", "？", "! ", "！"):
        i = window.rfind(sep)
        if i >= max(24, int(limit * 0.45)):
            piece = window[: i + len(sep)].strip()
            if piece:
                return piece
    i = window.rfind(" ")
    if i >= max(24, int(limit * 0.45)):
        return window[:i].rstrip(" ,;:・、") + "…"
    return window.rstrip(" ,;:・、") + "…"


def share_copy(title, desc, og_title=None, og_desc=None):
    return (
        share_clip(og_title or strip_site_suffix(title), SHARE_TITLE_MAX),
        share_clip(og_desc or desc, SHARE_DESC_MAX),
    )


def head(lang, title, desc, path, alternates, og_image=None, og_type="website", jsonld=(), xdefault=None, extra="", analytics=True, og_title=None, og_desc=None):
    html_lang = UI[lang]["html_lang"]
    url = BASE + path
    share_title, share_desc = share_copy(title, desc, og_title, og_desc)
    lines = [
        "<!DOCTYPE html>",
        f'<html lang="{html_lang}"{" class=\"easy\"" if lang == "easy" else ""}>',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="robots" content="max-image-preview:large">',
        f"<title>{esc(title)}</title>",
        f'<meta name="description" content="{esc(desc)}">',
        f'<link rel="canonical" href="{url}">',
    ]
    if lang in LANGS:
        lines.append(f'<link rel="alternate" type="application/rss+xml" title="{esc(SITE["name"])} RSS" href="/{lang}/feed.xml">')
    if len(alternates) > 1:
        for l in LANGS:
            if l in alternates:
                lines.append(f'<link rel="alternate" hreflang="{UI[l]["hreflang"]}" href="{BASE + alternates[l]}">')
        if "my" in alternates:  # the Burmese entry page (/my/) pairs with the home pages
            lines.append(f'<link rel="alternate" hreflang="my" href="{BASE + alternates["my"]}">')
        lines.append(f'<link rel="alternate" hreflang="x-default" href="{BASE + (xdefault or alternates.get("en", path))}">')
    img = BASE + (og_image or "/img/og-default.png")
    lines += [
        f'<meta property="og:site_name" content="{esc(SITE["name"])}">',
        f'<meta property="og:type" content="{og_type}">',
        f'<meta property="og:title" content="{esc(share_title)}">',
        f'<meta property="og:description" content="{esc(share_desc)}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{img}">',
        f'<meta property="og:image:alt" content="{esc(share_title)}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        f'<meta property="og:locale" content="{UI[lang]["og_locale"]}">',
    ]
    for l in (x for x in alternates if x in UI):
        if l != lang and UI[l]["og_locale"] != UI[lang]["og_locale"]:
            lines.append(f'<meta property="og:locale:alternate" content="{UI[l]["og_locale"]}">')
    lines += [
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{esc(share_title)}">',
        f'<meta name="twitter:description" content="{esc(share_desc)}">',
        f'<meta name="twitter:image" content="{img}">',
        '<meta name="theme-color" content="#00255f">',
        '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="/img/logo.png">',
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        # web fonts load without blocking the first paint (2026-12-18, Lighthouse mobile)
        '<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;700;900&display=swap" rel="stylesheet" media="print" onload="this.media=\'all\'"><noscript><link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;700;900&display=swap" rel="stylesheet"></noscript>',
    ]
    if lang == "vi":
        lines.append('<link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700;900&subset=vietnamese&display=swap" rel="stylesheet" media="print" onload="this.media=\'all\'"><noscript><link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700;900&subset=vietnamese&display=swap" rel="stylesheet"></noscript>')
    # The မြန်မာ link uses the phone's own font (the web font is 155 KB, and a letters-only copy breaks the script); /my/ loads the font itself
    lines.append(f'<link rel="stylesheet" href="/assets/style.css?v={CSS_V}">')
    if SITE.get("gsc_verification"):
        lines.append(f'<meta name="google-site-verification" content="{esc(SITE["gsc_verification"])}">')
    if SITE.get("ga4_id") and analytics:
        gid = esc(SITE["ga4_id"])
        # Google tag as given by GA4 (GTM-... container id or G-... measurement id).
        # The language picker at "/" sends no hit and redirects at once; it leaves the visitor's original
        # referrer in sessionStorage ('lwt-ref') so the first page after the redirect keeps the traffic source.
        loader = "gtm.js" if gid.startswith("GTM-") else "gtag/js"
        config = "" if gid.startswith("GTM-") else (
            "(function(){var o={};try{var r=JSON.parse(sessionStorage.getItem('lwt-ref')||'null');sessionStorage.removeItem('lwt-ref');"
            "if(r&&r.r&&Date.now()-r.t<30000)o.page_referrer=r.r}catch(e){}"
            # Send the first hit only once the page is really shown: Facebook/Instagram in-app browsers and
            # browsers' prerender load pages in the background, which counted as 0-second visits (2026-12-02).
            # Skip automated browsers and Meta's link checkers: visits from m.facebook.com on a desktop browser were
            # all 0-second visits from the US (2026-12-06). Real Facebook-app readers come with a mobile user agent.
            "var ua=navigator.userAgent||'',ref=document.referrer||'';"
            "if(navigator.webdriver||(/m\\.facebook\\.com/.test(ref)&&!/Mobi|Android|iPhone|iPad|FBAN|FBAV|Instagram/.test(ua)))return;"
            # Bot filter (2026-12-17 owner: "ボット対策もしておいて"): from 12/11 most new visits were US desktop
            # "direct" visits to employer pages that left after 0 seconds. Skip known bot/headless user agents and
            # browsers with no languages, and send the first hit only after a sign of a person: a tap, click, key,
            # scroll or mouse move, or the page staying visible for 5 seconds.
            "if(/bot|crawl|spider|slurp|headless|lighthouse|phantom|puppeteer|playwright|python|curl|wget|scrapy/i.test(ua)"
            "||!(navigator.languages&&navigator.languages.length))return;"
            f"var sent=0,t,ev=['pointerdown','keydown','scroll','touchstart','wheel','mousemove'],"
            f"go=function(){{if(sent)return;sent=1;clearTimeout(t);ev.forEach(function(e){{removeEventListener(e,go,true)}});"
            f"document.removeEventListener('visibilitychange',v);gtag('config','{gid}',o);var hv=document.querySelector('meta[name=lwt-help]');if(hv)gtag('event','help_view',{{topic:hv.content}});"
            f"var sc=document.createElement('script');sc.async=true;sc.src='https://www.googletagmanager.com/{loader}?id={gid}';"
            "document.head.appendChild(sc)},"
            "arm=function(){clearTimeout(t);if(document.visibilityState==='visible')t=setTimeout(go,5000)},"
            "v=function(){arm()};"
            "ev.forEach(function(e){addEventListener(e,go,{capture:true,passive:true})});"
            "document.addEventListener('visibilitychange',v);arm()})();")
        lines.append(
            # gtag.js sends a page_view as soon as it loads, even with no 'config' call (seen 2026-12-17), so it is
            # loaded only after the bot checks pass (see go() above). For a GTM- container it loads at once.
            (f'<script async src="https://www.googletagmanager.com/{loader}?id={gid}"></script>\n' if gid.startswith("GTM-") else "")
            + f"<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}gtag('js',new Date());{config}</script>"
        )
    for ld in jsonld:
        data = json.dumps(ld, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        lines.append(f'<script type="application/ld+json">{data}</script>')
    if extra:
        lines.append(extra)
    lines.append("</head>")
    return "\n".join(lines) + "\n"


def write(path, content):
    f = OUT / path.lstrip("/")
    if path.endswith("/"):
        f = f / "index.html"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(content, encoding="utf-8")


def page(lang, path, title, desc, body, *, section=None, alternates=None, og_image=None, og_type="website",
         jsonld=(), slim=True, ja_only=False, xdefault=None, lastmod=None, sitemap=True, banner=None, extra="",
         og_title=None, og_desc=None, noindex=False, hreflang=None):
    alternates = alternates or {lang: path}
    hreflang = hreflang or alternates  # what search engines see; the language menu always uses alternates
    full_title = title if title.endswith(SITE["name"]) else f"{title} | {SITE['name']}"
    doc = head(lang, full_title, desc, path, hreflang, og_image or default_og_image(lang, path), og_type, jsonld, xdefault, extra=extra,
               og_title=og_title or title, og_desc=og_desc)
    if noindex:
        doc = doc.replace('content="max-image-preview:large"', 'content="noindex, follow"', 1)
    body_tag = '<body class="home-page">' if section == "home" else ('<body class="biz-page">' if path == "/business/" else "<body>")
    doc += body_tag + "\n" + header(lang, section, alternates, ja_only)
    if not slim:  # section top pages: the same navy head as the home page instead of a tall drawing (2026-12-22)
        body = body.replace('<div class="band', '<div class="phead band', 1)
    doc += (banner or "") + "\n"
    doc += f'<main id="main" tabindex="-1">\n{body}\n</main>\n\n' + footer(lang)
    doc += f'<script src="/assets/site.js?v={JS_V}" defer></script>\n</body>\n</html>\n'
    write(path, doc)
    if AUTO_PAGE.match(path) and (noindex or 'content="noindex"' in extra):
        HIDDEN.append({"path": path, "alternates": {}, "lastmod": HIDDEN_SINCE})
    if sitemap and not noindex:
        PAGES.append({"path": path, "alternates": hreflang if len(hreflang) > 1 else {}, "lastmod": lastmod or SITE["updated"],
                      "xdefault": xdefault})


def band(inner, cls="", narrow=False, top0=False):
    style = ' style="padding-top:0"' if top0 else ""
    c = f"band {cls}".strip()
    return f'<div class="{c}"{style}><div class="wrap{" narrow" if narrow else ""}">\n{inner}\n</div></div>'


def alts(fn):
    return {l: fn(l) for l in LANGS}


# Japanese guides that a company's own staff also read -> the column for them (ends of the file names in content/business-column)
COLUMN_BY_GUIDE = {
    "ikusei-shuro": "ikusei-shuro-company-preparation",
    "driving-license": "tokutei-ginou-truck-driver", "driving-in-snow": "tokutei-ginou-truck-driver", "owning-a-car": "tokutei-ginou-truck-driver",
    "working-in-logistics": "tokutei-ginou-logistics-warehouse",
    "working-in-factories": "easy-japanese-safety-instructions", "working-in-care": "easy-japanese-safety-instructions",
    "working-in-construction": "workers-comp-disaster-preparedness-toyama", "earthquakes-and-heavy-snow": "workers-comp-disaster-preparedness-toyama",
    "working-in-restaurants": "hiring-international-students-part-time", "working-in-hotels": "hiring-international-students-part-time",
    "working-in-retail": "hiring-international-students-part-time", "study-in-toyama": "hiring-international-students-part-time",
    "toyama-immigration-office": "residence-renewal-change-company-docs", "renewing-your-stay": "residence-renewal-change-company-docs",
    "online-residence-application": "residence-renewal-change-company-docs", "unpaid-tax-and-visa": "residence-renewal-change-company-docs",
    "changing-jobs": "foreign-staff-exit-checklist-toyama", "leaving-a-job": "foreign-staff-exit-checklist-toyama",
    "leaving-japan": "foreign-staff-exit-checklist-toyama", "pension-lump-sum": "foreign-staff-exit-checklist-toyama",
    "tax-return": "year-end-tax-dependents-social-insurance-toyama", "resident-tax": "year-end-tax-dependents-social-insurance-toyama",
    "pay-slip": "year-end-tax-dependents-social-insurance-toyama", "national-health-insurance": "year-end-tax-dependents-social-insurance-toyama",
    "overtime-pay-in-japan": "tokutei-ginou-overtime", "rights-at-work": "tokutei-ginou-overtime",
    "applying-for-a-job": "hello-work-posting-foreign-applicants",
    "minimum-wage-in-japan": "job-posting-for-foreign-workers", "pay-in-toyama": "job-posting-for-foreign-workers",
    "renting-an-apartment": "company-housing-rental-management-toyama", "public-housing": "company-housing-rental-management-toyama",
    "moving-out": "company-housing-rental-management-toyama", "starting-utilities": "company-housing-rental-management-toyama",
    "first-steps-in-toyama": "onboarding-life-checklist-toyama", "garbage-sorting": "onboarding-life-checklist-toyama",
    "moving-procedures": "onboarding-life-checklist-toyama", "bank-account": "onboarding-life-checklist-toyama",
    "learning-japanese": "first-month-retention-multilingual-rules", "specified-skilled-worker-2": "tokutei-ginou-overtime",
}


def guide_column(slug):
    """One quiet line at the end of a Japanese guide for the reader who hires: the column on the same subject (2026-12-28)."""
    name = COLUMN_BY_GUIDE.get(slug)
    f = name and next((C / "business-column").glob(f"*-{name}.html"), None)
    if not f:
        return ""
    title = re.search(r"^title:\s*(.+)$", f.read_text(encoding="utf-8"), re.M)[1]
    return (f'<aside class="bizcol" lang="ja"><p><b>会社のご担当者さまへ</b><a data-cta="guide_column" href="/business/column/{f.stem}/">{esc(title)}</a></p></aside>')


def bizlink(lang):
    return f'<p class="bizlink"><a href="/business/" lang="ja">{esc(t(lang, "bizlink"))}</a></p>'


# ---------------------------------------------------------------- ads and partner perks (2026-12-21, CLAUDE.md 13章7)
SPONSORS = json.loads((C / "sponsors.json").read_text(encoding="utf-8")) if (C / "sponsors.json").exists() else {}
PERK_CATS = ("phone", "money", "insurance", "housing", "shop", "other")


def sponsor_active(x):
    today = TODAY_JST.isoformat()
    return not x.get("draft") and (not x.get("start") or x["start"] <= today) and (not x.get("end") or today <= x["end"])


def cta_id(prefix, value):
    return prefix + re.sub(r"[^a-z0-9_]+", "_", str(value).lower()).strip("_")[:40]


def sponsor_slot(lang, places):
    """The ad slot under a guide or a news article (two ads at most, so readers can compare). A paid ad always says 広告/Ad (or PR) and who paid for it
    (景品表示法のステルスマーケティング規制). With no ad for this page, a small notice from LWT itself is shown."""
    wanted = {"all", *places}
    ads = [a for a in SPONSORS.get("ads", []) if sponsor_active(a) and wanted & set(a.get("places", []))
           and web_url(a.get("url"))][:2]
    about = f'<a href="/about/#ads">{esc(t(lang, "spon_about"))}</a>'
    out = ""
    for ad in ads:
        label = t(lang, "spon_label_pr" if ad.get("label") == "pr" else "spon_label_ad")
        link = web_link(ad["url"], esc(t(lang, "spon_more")),
                        f' target="_blank" rel="sponsored noopener" data-cta="{cta_id("ad_", ad["id"])}"')
        fee = f'<p class="note">{esc(t(lang, "spon_fee"))}</p>' if ad.get("fee") else ""
        out += (f'<aside class="spon" data-ad="{esc(ad["id"])}" aria-label="{esc(label)}">'
                f'<p class="spon-head"><span class="spon-label">{esc(label)}</span> {esc(t(lang, "spon_by", name=ad["sponsor"]))}</p>'
                f'<p class="spon-title">{esc(pick(ad["title"], lang))}</p><p>{esc(pick(ad["text"], lang))}</p>{fee}'
                f'<p class="spon-links">{link} · {about}</p></aside>')
    if out:
        return out
    return (f'<aside class="spon house" aria-label="{esc(t(lang, "house_label"))}">'
            f'<p class="spon-head"><span class="spon-label">{esc(t(lang, "house_label"))}</span></p>'
            f'<p class="spon-title">{esc(t(lang, "house_title"))}</p><p>{esc(t(lang, "house_text"))}</p>'
            f'<p class="spon-links"><a href="/{lang}/perks/#for-business" data-cta="house_perks">{esc(t(lang, "house_link"))}</a></p></aside>')


def perk_card(x, lang):
    rows = "".join(
        f'<div><dt>{esc(t(lang, key))}</dt><dd>{esc(pick(x[f], lang))}</dd></div>'
        for f, key in (("how", "perks_use"), ("conditions", "perks_cond")) if x.get(f)
    )
    if x.get("end"):
        rows += f'<div><dt>{esc(t(lang, "perks_until"))}</dt><dd>{fmt_date(x["end"], lang)}</dd></div>'
    if x.get("checked"):
        rows += f'<div><dt>{esc(t(lang, "perks_checked"))}</dt><dd>{fmt_date(x["checked"], lang)}</dd></div>'
    link = web_link(x["url"], esc(t(lang, "perks_go")),
                    f' class="btn sm" target="_blank" rel="sponsored noopener" data-cta="{cta_id("perk_", x["id"])}"')
    return (f'<li class="card perk" id="perk-{esc(x["id"])}"><p class="spon-head"><span class="spon-label">{esc(t(lang, "spon_label_pr"))}</span> '
            f'{esc(x["partner"])}</p><h3>{esc(pick(x["offer"], lang))}</h3><dl>{rows}</dl><p>{link}</p></li>')


def build_perks(lang):
    """/<lang>/perks/: discounts and perks from partners for people living in Toyama. Everything here is PR."""
    path = f"/{lang}/perks/"
    perks = [x for x in SPONSORS.get("perks", []) if sponsor_active(x) and web_url(x.get("url"))]
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_perks"), path)]
    how = "".join(f"<li>{esc(x)}</li>" for x in t(lang, "perks_how"))
    parts = [
        crumbs_html(crumbs, lang),
        f'<h1>{esc(t(lang, "perks_h1"))}</h1>',
        f'<p class="lead">{esc(t(lang, "perks_lead"))}</p>',
        f'<section class="box short" aria-labelledby="h-how"><h2 id="h-how">{esc(t(lang, "perks_how_h"))}</h2><ol>{how}</ol>'
        f'<p class="note"><a href="/about/#ads">{esc(t(lang, "spon_about"))}</a></p></section>',
    ]
    if perks:
        for cat in PERK_CATS:
            items = [x for x in perks if (x.get("category") if x.get("category") in PERK_CATS else "other") == cat]
            if items:
                parts.append(f'<section class="sect" aria-labelledby="h-perk-{cat}"><h2 id="h-perk-{cat}">{esc(t(lang, "perk_cat_" + cat))}</h2>'
                             f'<ul class="grid perks" role="list">{"".join(perk_card(x, lang) for x in items)}</ul></section>')
    else:
        parts.append(f'<p class="card">{esc(t(lang, "perks_empty"))}</p>')
    subject = quote("【Live & Work Toyama】広告・特典の掲載について / Perk listing", safe="")
    who = "".join(f"<li>{esc(x)}</li>" for x in t(lang, "perks_biz_who"))
    how_biz = "".join(f"<li>{esc(x)}</li>" for x in t(lang, "perks_biz_how"))
    card_pdf = f"/cards/lwt-card-{lang}.pdf"
    guides = (
        ("phone-and-sim", "perks_guide_phone"),
        ("bank-account", "perks_guide_bank"),
        ("sick-or-hurt", "perks_guide_sick"),
        ("driving-license", "perks_guide_drive"),
        ("learning-japanese", "perks_guide_learn"),
        ("first-steps-in-toyama", "perks_guide_first"),
    )
    guide_links = "".join(
        f'<li><a href="/{lang}/guides/{slug}/">{esc(t(lang, key))}</a></li>' for slug, key in guides
    )
    note = "" if lang == "ja" else f'<p class="note">{esc(t(lang, "perks_biz_note"))}</p>'
    parts.insert(3, f'<p class="perk-jump"><a href="#for-business" data-cta="perks_jump_biz">{esc(t(lang, "perks_jump_biz"))}</a></p>')
    parts.append(
        f'<section class="card" id="for-business" aria-labelledby="h-for-business" style="margin-top:28px">'
        f'<h2 id="h-for-business">{esc(t(lang, "perks_biz_h"))}</h2><p>{esc(t(lang, "perks_biz_text"))}</p>'
        f'<h3>{esc(t(lang, "perks_biz_who_h"))}</h3><ul>{who}</ul>'
        f'<h3>{esc(t(lang, "perks_biz_no_h"))}</h3><p>{esc(t(lang, "perks_biz_no"))}</p>'
        f'<h3>{esc(t(lang, "perks_biz_how_h"))}</h3><ol>{how_biz}</ol>{note}'
        f'<div class="btns"><a class="btn sm" data-cta="perks_biz_contact" href="/business/?contact=ads#contact-biz">'
        f'{esc(t(lang, "perks_biz_contact"))}</a>'
        f'<a class="btn sm ghost" data-cta="perks_biz_mail" href="mailto:info@liveworktoyama.com?subject={subject}">'
        f'{esc(t(lang, "perks_biz_mail"))}</a>'
        f'<a class="btn sm ghost" data-cta="perks_biz_ads" href="/business/#ads-perks">{esc(t(lang, "perks_biz_ads"))}</a></div>'
        f'<h3>{esc(t(lang, "perks_intro_h"))}</h3><p>{esc(t(lang, "perks_intro_text"))}</p>'
        f'<div class="btns"><a class="btn sm" data-cta="perks_intro_poster" href="/poster/">{esc(t(lang, "perks_intro_poster"))}</a>'
        f'<a class="btn sm ghost" data-cta="perks_intro_card" href="{card_pdf}" download data-dl="card_{lang}">'
        f'{esc(t(lang, "perks_intro_card"))}</a>'
        f'<a class="btn sm ghost" data-cta="perks_intro_partners" href="/partners/">{esc(t(lang, "perks_intro_partners"))}</a></div>'
        f'<h3>{esc(t(lang, "perks_guides_h"))}</h3><ul class="links">{guide_links}</ul></section>'
    )
    parts.append(share_block(lang, path, t(lang, "perks_h1"), kind="page"))
    body = band("\n".join(parts), narrow=True)
    # While there are no offers the page stays out of search results and the sitemap (a thin page).
    page(lang, path, t(lang, "perks_h1"), t(lang, "perks_desc"), body, section="perks",
         alternates=alts(lambda l: f"/{l}/perks/"), jsonld=[crumbs_ld(crumbs)], sitemap=bool(perks),
         extra="" if perks else '<meta name="robots" content="noindex">',
         og_image=og_for(lang, "perks"))


# ---------------------------------------------------------------- pages
def news_title(n, lang):
    return pick({l: n["lang"][l]["title"] for l in n["lang"]}, lang)


EMPLOYMENT_TYPES = ("full_time", "contract", "part_time", "dispatch")


def home_banner(lang):
    """A real photo of daily life in Toyama at the top of the home page (owner's photo, no text on it)."""
    src = "/img/photos/home-hero-uchikawa"
    return (f'<figure class="hphoto"><picture>'
            f'<source type="image/webp" srcset="{src}-720.webp 720w, {src}-1080.webp 1080w" sizes="100vw">'
            f'<img src="{src}-1080.jpg" srcset="{src}-720.jpg 720w, {src}-1080.jpg 1080w" sizes="100vw" width="1080" height="500" '
            f'alt="{esc(t(lang, "home_photo_alt"))}" fetchpriority="high" decoding="async"></picture>'
            f'<figcaption>{esc(t(lang, "photo_credit"))}: Live &amp; Work Toyama</figcaption></figure>')


def hero_photo(lang):
    """Hero photo slot (2026-12-18). Put home.jpg (and optional home.webp), about 1600x900, in static/img/hero/ to replace it.
    Use only your own photos or images with a clear license. Without it, the owner's Uchikawa photo is used."""
    custom = ROOT / "static/img/hero/home.jpg"
    if custom.exists():
        webp = '<source type="image/webp" srcset="/img/hero/home.webp">' if (ROOT / "static/img/hero/home.webp").exists() else ""
        img = '<img src="/img/hero/home.jpg" width="1600" height="900"'
        pic = f'<picture>{webp}{img} alt="{esc(t(lang, "home_photo_alt"))}" fetchpriority="high" decoding="async"></picture>'
    else:
        # 2026-12-20: tall crop of the owner's Uchikawa photo (sky, Tateyama, canal). It fills the hero on phones
        # and the right side on wider screens, with the text on top of a navy fade.
        # 2026-12-21 (owner: "on PC the Tateyama mountains are cut off"): wider screens get a landscape crop of the same
        # photo, from just above the mountains down to the canal, so the ridge stays in view at any width.
        src = "/img/photos/home-hero-uchikawa-tall"
        wide = "/img/photos/home-hero-uchikawa-wide"
        sizes = "(min-width:821px) 58vw, 100vw"
        pic = (f'<picture><source media="(min-width:821px)" type="image/webp" srcset="{wide}-720.webp 720w, {wide}-1080.webp 1080w" sizes="58vw" width="1080" height="680">'
               f'<source media="(min-width:821px)" srcset="{wide}-720.jpg 720w, {wide}-1080.jpg 1080w" sizes="58vw" width="1080" height="680">'
               f'<source type="image/webp" srcset="{src}-720.webp 720w, {src}-1080.webp 1080w" sizes="{sizes}">'
               f'<img src="{src}-1080.jpg" srcset="{src}-720.jpg 720w, {src}-1080.jpg 1080w" sizes="{sizes}" width="1080" height="1560" '
               f'alt="{esc(t(lang, "home_photo_alt"))}" fetchpriority="high" decoding="async"></picture>')
    return f'<figure class="hero-photo">{pic}<figcaption>{esc(t(lang, "photo_credit"))}: Live &amp; Work Toyama</figcaption></figure>'


def ai_photo(name, alt="", cls="ph"):
    """Picture made with AI (static/img/ai/, 2026-12-23): mood pictures for job types, guide topics and plans.
    Never a real company, person or place, so every block that uses them shows ai_note()."""
    if not (ROOT / f"static/img/ai/{name}-720.jpg").exists():
        return ""
    src = f"/img/ai/{name}"
    return (f'<picture class="{cls}"><source type="image/webp" srcset="{src}-360.webp 360w, {src}-720.webp 720w" sizes="(min-width:821px) 360px, 50vw">'
            f'<img src="{src}-720.jpg" width="720" height="480" alt="{esc(alt)}" loading="lazy" decoding="async"></picture>')


def ai_note(lang):
    return f'<p class="note ai-note">{esc(t(lang, "ai_note"))}</p>'


def job_type_tiles(lang):
    """Job types as photo tiles with the number of open jobs, most jobs first."""
    n = {c: sum(1 for j in JOBS + AUTO_JOBS if j.get("category") == c) for c in JOB_CATS}
    order = sorted((c for c in JOB_CATS if n[c] and ai_photo("job-" + c)), key=lambda c: -n[c])
    rest = [c for c in JOB_CATS if n[c] and c not in order]
    tiles = "".join(f'<li><a class="ptile" href="/{lang}/jobs/search/?cat={c}" data-cta="job_type_tile">{ai_photo("job-" + c)}'
                    f'<b>{esc(t(lang, "job_cat_" + c))} <span>{n[c]:,}</span></b></a></li>' for c in order)
    chips = "".join(f'<a class="chip" href="/{lang}/jobs/search/?cat={c}">{esc(t(lang, "job_cat_" + c))} <span>{n[c]}</span></a>' for c in rest)
    return f'<ul class="ptiles">{tiles}</ul>' + (f'<div class="chips">{chips}</div>' if chips else "") + ai_note(lang)


def topic_photo(x):
    return ai_photo("job-manufacturing" if x["id"] == "industry" else "topic-" + x["id"])


def card_pdf(lang):
    return f"/cards/lwt-card-{lang}.pdf" if (ROOT / "static" / "cards" / f"lwt-card-{lang}.pdf").exists() else None


NOW_LABEL = {
    "heavy-snow-trains-buses-roads": "now_heavy_snow",
    "tet-2027-in-toyama": "now_tet",
    "passport-renewal-loss": "now_passport",
    "moving-out": "now_moving_out",
    "pension-lump-sum": "now_pension",
    "driving-in-snow": "now_driving_snow",
    "moving-procedures": "now_moving_in",
    "tax-return": "now_tax",
    "garbage-sorting": "now_garbage",
    "first-steps-in-toyama": "now_first_steps",
    "sick-or-hurt": "now_sick",
    "winter-clothes-and-heating": "now_winter_clothes",
}


def now_guide_slugs():
    """Guides first-time SNS/QR visitors often need this month. Facts stay on the guide pages."""
    month = TODAY_JST.month
    if month in (12, 1, 2):
        slugs = ["heavy-snow-trains-buses-roads", "driving-in-snow", "tet-2027-in-toyama",
                 "passport-renewal-loss", "moving-out", "pension-lump-sum"]
    elif month in (3, 4):
        slugs = ["moving-out", "moving-procedures", "pension-lump-sum", "tax-return",
                 "passport-renewal-loss", "garbage-sorting"]
    elif month in (10, 11):
        slugs = ["winter-clothes-and-heating", "driving-in-snow", "heavy-snow-trains-buses-roads",
                 "garbage-sorting", "sick-or-hurt", "first-steps-in-toyama"]
    else:
        slugs = list(SITE.get("featured_guides") or []) + ["first-steps-in-toyama", "sick-or-hurt", "passport-renewal-loss"]
    out = []
    for slug in slugs:
        if slug in GUIDE_BY_SLUG and slug not in out:
            out.append(slug)
    return out[:6]


def now_guide_chips(lang, cta_prefix):
    chips = []
    for slug in now_guide_slugs():
        key = NOW_LABEL.get(slug)
        label = t(lang, key) if key else (GUIDE_BY_SLUG[slug]["lang"].get(lang) or GUIDE_BY_SLUG[slug]["lang"]["en"])["title"]
        chips.append(
            f'<a class="chip" href="/{lang}/guides/{slug}/" data-cta="{cta_prefix}{slug.replace("-", "_")}">{esc(label)}</a>'
        )
    x = paycalc.D["text"][lang]
    chips.append(f'<a class="chip" href="/{lang}/take-home-pay/" data-cta="{cta_prefix}take_home_pay">{esc(x["crumb"])}</a>')
    chips.append(f'<a class="chip" href="/{lang}/paid-leave/" data-cta="{cta_prefix}paid_leave">{esc(paidleave.D["text"][lang]["crumb"])}</a>')
    if "public-holidays-in-japan" in GUIDE_BY_SLUG:
        chips.append(f'<a class="chip" href="/{lang}/guides/public-holidays-in-japan/" data-cta="{cta_prefix}public_holidays">{esc(x["hol_chip"])}</a>')
    if not chips:
        return ""
    return (f'<div class="now-guides"><p class="now-lead"><b>{esc(t(lang, "now_h"))}</b> {esc(t(lang, "now_lead"))}</p>'
            f'<div class="chips">{"".join(chips)}</div></div>')


def lang_chips(lang, href_for, cta_prefix):
    items = [f'<span class="hl-label">{esc(t(lang, "home_langs"))}</span>']
    for other in LANGS:
        current = ' aria-current="true"' if other == lang else ""
        items.append(
            f'<a href="{href_for(other)}" lang="{UI[other]["html_lang"]}" hreflang="{UI[other]["hreflang"]}" '
            f'data-lang="{other}" data-cta="{cta_prefix}{other}"{current}>{esc(UI[other]["lang_name"])}</a>'
        )
    items.append(f'<a href="/my/" lang="my" hreflang="my" data-cta="{cta_prefix}my">မြန်မာ</a>')
    return f'<nav class="hlangs hlangs-top" aria-label="{esc(t(lang, "language"))}">{"".join(items)}</nav>'


def job_find_form(lang, total_link=True):
    """The job search box of the home page and the jobs page; opens /jobs/search/ with the chosen conditions."""
    n = len(JOBS) + len(AUTO_JOBS)
    city_opts = "".join(f'<option value="{r}">{esc(t(lang, "region_" + r))}</option>' for r in REGION_ORDER if all_jobs_in(r))
    cat_opts = "".join(f'<option value="{c}">{esc(t(lang, "job_cat_" + c))}</option>' for c in JOB_CATS)
    more = (f'<a href="/{lang}/jobs/">{esc(t(lang, "jobs_total", n=f"{n:,}"))}</a>' if total_link
            else f'<a href="/{lang}/jobs/search/?housing=1">{esc(t(lang, "opt_housing"))}</a><a href="/{lang}/jobs/search/?saved=1">{esc(t(lang, "saved_jobs_link"))}</a>')
    return (f'<form class="hfind" action="/{lang}/jobs/search/" method="get" role="search" aria-labelledby="home-search-title">'
            f'<h2 id="home-search-title" tabindex="-1">{esc(t(lang, "home_find_h"))}</h2><div class="hrow">'
            f'<label class="hwide">{esc(t(lang, "f_keyword"))}<input type="search" name="kw" placeholder="{esc(t(lang, "f_keyword_ph"))}" enterkeyhint="search"></label>'
            f'<label>{esc(t(lang, "f_cat"))}<select name="cat"><option value="">{esc(t(lang, "any"))}</option>{cat_opts}</select></label>'
            f'<label>{esc(t(lang, "f_city"))}<select name="city"><option value="">{esc(t(lang, "f_any_city"))}</option>{city_opts}</select></label>'
            f'<button class="btn hwide" type="submit">{esc(t(lang, "home_find_btn"))}</button></div>'
            f'<div class="hfind-links"><a href="/{lang}/jobs/search/?new=1">{esc(t(lang, "opt_new"))}</a>'
            f'<a href="/{lang}/jobs/search/?emp=part_time">{esc(t(lang, "home_parttime"))}</a>{more}</div></form>')


JOB_CATS = ("care", "manufacturing", "food", "retail", "construction", "logistics", "hotel", "office", "agriculture", "other")


HOLIDAY_BOXES = json.loads((C / "holiday-hours.json").read_text(encoding="utf-8"))["boxes"]


def holiday_box(lang):
    """What is open and closed over a long holiday. Shown only between its two dates (2026-12-27)."""
    box = next((b for b in HOLIDAY_BOXES if b["from"] <= TODAY_JST.isoformat() <= b["until"]), None)
    if not box:
        return ""
    groups = ""
    for is_open in (False, True):
        rows = ""
        for r in (r for r in box["rows"] if r["open"] == is_open):
            tel = f' <a class="hol-tel" href="tel:{r["tel"].replace("-", "")}">{esc(r["tel"])}</a>' if r.get("tel") else ""
            rows += (f'<li><a class="hol-name" href="/{lang}/news/{r["news"]}/" data-cta="home_holiday">{esc(r["name"][lang])}</a>'
                     f'<span>{esc(r["when"][lang])}</span>{tel}</li>')
        groups += f'<div class="hol-{"open" if is_open else "closed"}"><h3>{esc(t(lang, "hol_open" if is_open else "hol_closed"))}</h3><ul>{rows}</ul></div>'
    n = box.get("notice")
    notice = (f'<p class="hol-notice"><a href="/{lang}/news/{n["news"]}/" data-cta="home_holiday">{icon("snow")}{esc(n["text"][lang])}</a></p>'
              if n and TODAY_JST.isoformat() <= n["until"] else "")
    return (f'<section class="holiday" aria-labelledby="h-holiday"><h2 class="sh" id="h-holiday">{esc(box["title"][lang])}</h2>{notice}'
            f'<div class="hol-groups">{groups}</div><p class="note">{esc(t(lang, "last_checked"))}: {fmt_date(box["checked"], lang)}</p></section>')


def build_home(lang):
    """Top page (2026-12-18 owner brief): two pillars first (jobs, help), then one thing per section."""
    path = f"/{lang}/"
    allj = JOBS + AUTO_JOBS
    heading = esc(t(lang, "home_h1"))
    if lang == "ja":
        heading = heading.replace("、", "、<wbr>", 1)
    # 1. Hero: photo, one line, two buttons only
    body = band(
        f'<div class="hero3"><div class="hero-text"><p class="kicker">{esc(t(lang, "home_kicker"))}</p><h1>{heading}</h1>'
        f'<p class="lead">{esc(t(lang, "home_lead"))}</p><div class="btns hero-btns">'
        f'<a class="btn big" href="/{lang}/jobs/search/" data-cta="home_jobs">{icon("work")}{esc(t(lang, "home_btn_jobs"))}</a>'
        f'<a class="btn big warm" href="/{lang}/help/" data-cta="home_help">{icon("alert")}{esc(t(lang, "nav_help"))}</a></div>'
        f'<p class="hero-facts"><a href="/{lang}/jobs/" data-cta="home_jobs_list">{esc(t(lang, "jobs_total", n=f"{len(allj):,}"))}</a>'
        f'<a href="/{lang}/guides/" data-cta="home_guides_list">{esc(t(lang, "home_guides_n", n=len(GUIDES)))}</a></p></div>'
        f'{hero_photo(lang)}</div>', cls="home-hero")
    # First visit from SNS or a poster QR: language and this season's guides, without covering the two hero buttons
    body += "\n" + band(lang_chips(lang, lambda l: f"/{l}/", "home_lang_") + now_guide_chips(lang, "home_now_"), cls="first-visit")
    hol = holiday_box(lang)
    if hol:
        body += "\n" + band(hol)
    # 2. Help by problem
    body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "home_help_h"))}</h2><a href="/{lang}/help/">{esc(t(lang, "help_all"))} →</a></div>{help_nav(lang)}')
    # 3. Job search + 3 featured jobs
    find = job_find_form(lang)
    feat = ""
    for x in JOBS[:3]:
        pay = pick(x["pay_text"], lang) if x.get("pay_text") else ""
        why = [s.strip() for s in re.split(r"(?<=[。.!?！？])\s*", pick(x["why"], lang)) if s.strip()] if x.get("why") else []
        feat += (f'<a class="card jmini" href="/{lang}/jobs/#{esc(x["id"])}"><span class="tag">{esc(t(lang, "job_cat_" + x.get("category", "other")))}</span>'
                 + (f'<span class="sample">{esc(t(lang, "job_paid"))}</span>' if x.get("paid") else "")
                 + f'<b>{esc(pick(x["title"], lang))}</b><span class="note">{esc(pick(x["employer"], lang))} · {esc(t(lang, "region_" + x["region"]))}</span>'
                 + (f'<span class="note">{esc(pay)}</span>' if pay else "")
                 + (f'<span class="why"><b>{esc(t(lang, "job_why"))}</b><ul>' + "".join(f"<li>{esc(w)}</li>" for w in why[:3]) + '</ul></span>' if why else "") + '</a>')
    jobs = (f'<div class="shead"><h2 class="sh">{esc(t(lang, "nav_jobs"))}</h2><a href="/{lang}/jobs/">{esc(t(lang, "jobs_total", n=f"{len(allj):,}"))} →</a></div>'
            f'<div class="jobs2">{find}<div>' + (f'<h3>{esc(t(lang, "home_featured"))}</h3><div class="feat3">{feat}</div>' if feat else "") + '</div></div>'
            f'<p class="note noref">{esc(t(lang, "job_no_referral"))}</p>'
            f'<h3 class="ptiles-h">{esc(t(lang, "f_cat"))}</h3>{job_type_tiles(lang)}')
    body += "\n" + band(jobs, cls="tint")
    # 4. Town map: job counts by town are shown on the map only
    if TOWN_MAP:
        body += "\n" + band(f'<h2 class="sh">{esc(t(lang, "home_town_h"))}</h2><p class="note">{esc(t(lang, "home_map_lead"))} {esc(t(lang, "map_jobs_note"))}</p>'
                             f'<div class="hero-map">{town_map(lang)}</div>')
    # 5. Season + latest news
    mon = TODAY_JST.month
    season = {12: ("winter", ["driving-in-snow", "winter-clothes-and-heating"]), 1: ("winter", ["driving-in-snow", "winter-clothes-and-heating"]),
              2: ("winter", ["driving-in-snow", "winter-clothes-and-heating"]), 3: ("spring", ["moving-procedures", "garbage-sorting"]),
              4: ("spring", ["moving-procedures", "garbage-sorting"]), 6: ("rain", ["earthquakes-and-heavy-snow"]),
              7: ("rain", ["earthquakes-and-heavy-snow"]), 8: ("rain", ["earthquakes-and-heavy-snow"]), 9: ("rain", ["earthquakes-and-heavy-snow"]),
              10: ("autumn", ["winter-clothes-and-heating", "driving-in-snow"]), 11: ("autumn", ["driving-in-snow", "winter-clothes-and-heating"])}.get(mon)
    sea = ""
    if season:
        feature = (f'<a class="btn sm warm" href="/{lang}/help/snow-disaster/" data-cta="season_feature">{icon("snow")}{esc(t(lang, "season_feature"))}</a>'
                   if season[0] in ("winter", "rain") and any(h["slug"] == "snow-disaster" for h in HELP) else "")
        gl = "".join(f'<a class="btn sm ghost" href="/{lang}/guides/{g}/" data-cta="season_guide">{esc((GUIDE_BY_SLUG[g]["lang"].get(lang) or GUIDE_BY_SLUG[g]["lang"]["en"])["title"])}</a>'
                     for g in season[1] if g in GUIDE_BY_SLUG)
        sea = f'<div class="season"><p><span class="tag">{esc(t(lang, "season_label"))}</span> <b>{esc(t(lang, "season_" + season[0]))}</b></p><div class="btns">{feature}{gl}</div></div>'
    cards = ""
    for n in NEWS[:3]:
        url = f"/{lang}/news/{n['slug']}/"
        cards += (f'<article class="card ncard"><a href="{url}" tabindex="-1" aria-hidden="true">{news_card_image(n, home=True)}</a>'
                  f'<p class="nmeta"><time datetime="{n["date"]}">{esc(short_date(n["date"], lang))}</time> · {esc(t(lang, "cat_" + n["category"]))}</p>'
                  f'<h3><a href="{url}">{esc(news_title(n, lang))}</a></h3></article>')
    body += "\n" + band(f'{sea}<div class="shead"><h2 class="sh">{esc(t(lang, "home_news"))}</h2><a href="/{lang}/news/">{esc(t(lang, "all_news"))} →</a></div><div class="ngrid">{cards}</div>', cls="tint")
    # 5b. Our videos: the answers (moved up under the hero for visitors from Instagram, site.js)
    body += "\n" + band(videos.strip(globals(), lang), cls="home-videos")
    # 6. Life guides
    tiles = "".join(f'<li><a class="ptile" href="/{lang}/guides/#topic-{x["id"]}" data-cta="home_guide_topic">{topic_photo(x)}<b>{esc(x["title"][lang])}</b></a></li>' for x in GUIDE_TOPICS)
    first = "".join(f'<a class="chip" href="/{lang}/guides/{g["slug"]}/" data-cta="home_guide">{esc((g["lang"].get(lang) or g["lang"]["en"])["title"])}</a>' for g in home_guides(lang))
    every = "".join(f'<li><b>{esc(x["title"][lang])}</b><ul>' + "".join(
        f'<li><a href="/{lang}/guides/{g["slug"]}/" data-cta="home_guide_all">{esc(g["lang"][lang]["title"])}</a></li>'
        for g in GUIDES if lang in g["lang"] and guide_topic(g) is x) + "</ul></li>" for x in GUIDE_TOPICS)
    body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "nav_guides"))}</h2><a href="/{lang}/guides/">{esc(t(lang, "home_guides_n", n=len(GUIDES)))} →</a></div><ul class="ptiles five">{tiles}</ul>{ai_note(lang)}<div class="chips">{first}</div>'
                        f'<details class="allguides"><summary>{esc(t(lang, "all_guides"))}</summary><ul>{every}</ul></details>'
                        f'<div class="btns home-actions"><a class="btn sm" href="/{lang}/take-home-pay/" data-cta="home_paycalc">{esc(paycalc.D["text"][lang]["h1"])}</a>'
                        f'<a class="btn sm" href="/{lang}/paid-leave/" data-cta="home_paidleave">{esc(paidleave.D["text"][lang]["h1"])}</a>'
                        f'<a class="btn sm ghost" href="/{lang}/search/">{esc(t(lang, "content_search"))}</a></div>')
    # 7. Contact card (PDF) for people and for companies; 8. follow and updates
    pdf, biz_pdf = card_pdf(lang), card_pdf("business-ja")
    card_html = ""
    if pdf or biz_pdf:
        card_html = (f'<div class="card upd"><h2 class="sh">{esc(t(lang, "home_cards_h"))}</h2><p>{esc(t(lang, "home_cards_lead"))}</p><div class="btns">'
                     + (f'<a class="btn sm" href="{pdf}" download data-dl="card_{lang}">{esc(t(lang, "card_personal"))}</a>' if pdf else "")
                     + (f'<a class="btn sm ghost" href="{biz_pdf}" download data-dl="card_business" lang="ja">{esc(t(lang, "card_business"))}</a>' if biz_pdf else "")
                     + '</div></div>')
    follow = (f'<div class="card upd"><h2 class="sh">{esc(t(lang, "home_updates_h"))}</h2><p>{esc(t(lang, "home_updates"))}</p>'
              f'<div class="btns">' + "".join(f'<a class="btn sm" data-cta="follow_{esc(k)}" href="{esc(u)}" rel="noopener" target="_blank">{esc(social_label(k))}</a>' for k, u in SITE.get("social", {}).items() if web_url(u))
              + f'<a class="btn sm ghost" href="/{lang}/feed.xml">{esc(t(lang, "home_rss"))}</a></div></div>')
    body += "\n" + band(f'<div class="two-cards">{card_html}{follow}</div>', cls="tint")
    ld = [
        {"@context": "https://schema.org", **org_ld()},
        {"@context": "https://schema.org", "@type": "WebSite", "@id": BASE + "/#website", "name": SITE["name"],
         "alternateName": "liveworktoyama.com", "url": BASE + "/", "inLanguage": UI[lang]["hreflang"],
         "description": t(lang, "home_desc"), "publisher": {"@id": BASE + "/#org"}},
    ]
    page(lang, path, t(lang, "tagline_short"), t(lang, "home_desc"), body, section="home",
         alternates={**alts(lambda l: f"/{l}/"), "my": "/my/"}, jsonld=ld, slim=True, xdefault="/", banner="<!-- hero -->", og_image=og_for(lang, "home"),
         og_desc=UI[lang].get("home_og_desc") or t(lang, "home_desc"))


def build_news_list(lang):
    path = f"/{lang}/news/"
    items = []
    ordered = news_by_reads()
    for n in ordered:
        d = n["lang"].get(lang) or n["lang"].get(CHAIN[lang][1] if len(CHAIN[lang]) > 1 else "en")
        url = f"/{lang}/news/{n['slug']}/"
        items.append(
            f'<article class="card newsitem" data-news-topic="{esc(n["category"])}"><a href="{url}" tabindex="-1" aria-hidden="true">{news_card_image(n)}</a>'
            f'<div><span class="tag">{esc(t(lang, "cat_" + n["category"]))}</span><span class="tag">{esc(t(lang, "region_" + n["region"]))}</span>'
            f'<h2><a href="{url}">{esc(d["title"])}</a></h2><p class="note"><time datetime="{n["date"]}">{fmt_date(n["date"], lang)}</time></p>'
            f'<p>{esc(d["description"])}</p></div></article>'
        )
    body = band(f'<h1>{esc(t(lang, "news_h1"))}</h1>\n<p class="lead">{esc(t(lang, "news_lead"))}</p><p class="note">{esc(t(lang, "news_order"))}</p>'
                f'<div class="btns"><a class="btn sm ghost" href="/{lang}/search/?type=news">{esc(t(lang, "content_search_news"))}</a></div>')
    categories = sorted({n["category"] for n in NEWS})
    filters = ""
    if len(categories) > 1:
        buttons = [f'<button type="button" class="chip" data-topic="" aria-pressed="true">{esc(t(lang, "news_all_topics"))}</button>']
        buttons += [
            f'<button type="button" class="chip" data-topic="{esc(key)}" aria-pressed="false">{esc(t(lang, "cat_" + key))}</button>'
            for key in categories
        ]
        filters = (
            f'<div data-news-filter hidden><div class="news-topics" role="group" aria-label="{esc(t(lang, "news_topics"))}">'
            f'{"".join(buttons)}</div><p class="note" role="status" data-count="{esc(t(lang, "news_topic_count"))}"></p></div>'
        )
    body += "\n" + band(f'{filters}<div class="newslist">{"".join(items)}</div>', top0=True)
    body += "\n" + band(share_block(lang, path, t(lang, "news_h1"), kind="page")
                        + f'<p class="note"><a href="/{lang}/feed.xml">RSS</a></p>', narrow=True)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_news"), path)]
    ld = [crumbs_ld(crumbs), {
        "@context": "https://schema.org", "@type": "CollectionPage", "name": t(lang, "news_h1"), "url": BASE + path,
        "inLanguage": UI[lang]["hreflang"],
        "hasPart": [{"@type": "NewsArticle", "headline": news_title(n, lang), "url": f"{BASE}/{lang}/news/{n['slug']}/", "datePublished": n["date"]} for n in ordered],
    }]
    page(lang, path, t(lang, "news_h1"), t(lang, "news_lead"), body, section="news",
         alternates=alts(lambda l: f"/{l}/news/"), jsonld=ld, slim=False, lastmod=NEWS[0]["date"] if NEWS else None,
         og_image=og_for(lang, "news"))


def photo_credit(ph, lang):
    # "place" in photos.json: say where the picture was taken when readers could take it for another place
    place = (ph.get("place") or {}).get(lang)
    cap = _photo_credit(ph, lang)
    return cap.replace('<figcaption class="credit">', f'<figcaption class="credit">{esc(place)}<br>', 1) if place else cap


def _photo_credit(ph, lang):
    if ph.get("own"):  # taken by the site's own team
        return f'<figcaption class="credit">{esc(t(lang, "photo_credit"))}: {esc(ph["author"])}</figcaption>'
    lic = web_link(ph.get("license_url"), esc(ph["license"]), ' rel="noopener license"')
    author = web_link(ph.get("source"), esc(ph["author"]), ' rel="noopener"')
    return (f'<figcaption class="credit">{esc(t(lang, "photo_credit"))}: {author}'
            f' / {lic} / {esc(ph["site"])}</figcaption>')


def photo_figure(n, d, title, lang):
    ph = PHOTOS.get(n.get("photo"))
    if not ph:
        return f'<figure class="hero"><img src="{n["image"]}" width="1200" height="630" alt="{esc(d.get("image_alt", title))}"></figure>'
    alt = d.get("photo_alt") or d.get("image_alt", title)
    return f'<figure class="hero"><img src="{ph["src"]}" width="1200" height="630" alt="{esc(alt)}">{photo_credit(ph, lang)}</figure>'


def outing_summary(n, lang):
    data = n.get("at_a_glance") or {}
    rows = []
    for field in ("cost", "period", "hours", "closed", "access", "fare", "food", "winter", "contact"):
        value = data.get(field)
        if isinstance(value, dict):
            value = value.get(lang)
        if isinstance(value, str) and value.strip():
            rows.append(f'<dt>{esc(t(lang, "outing_" + field))}</dt><dd>{esc(value)}</dd>')
    if not rows:
        return ""
    return (f'<section class="box short outing-facts" aria-labelledby="h-outing-facts">'
            f'<h2 id="h-outing-facts">{esc(t(lang, "outing_facts"))}</h2><dl>{"".join(rows)}</dl></section>')


def outing_attraction(n, lang, url):
    data = n.get("tourist_attraction") or {}
    info = {"@context": "https://schema.org", "@type": "TouristAttraction", "@id": url + "#attraction"}
    for field in ("name", "address", "openingHours"):
        value = data.get(field)
        if isinstance(value, dict):
            value = value.get(lang)
        if value:
            info[field] = value
    if isinstance(data.get("isAccessibleForFree"), bool):
        info["isAccessibleForFree"] = data["isAccessibleForFree"]
    return info if info.get("name") else None


def build_news_article(n, lang):
    d = n["lang"][lang]
    path = f"/{lang}/news/{n['slug']}/"
    title = d["title"]
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_news"), f"/{lang}/news/"), (title, path)]
    body_blocks, words = readable.take_words(article_blocks(d.get("body", ""), lang))
    if n["category"] == "outings" and outing_summary(n, lang):
        body_blocks = readable.drop_glance(body_blocks)
    body_html = render_blocks(body_blocks, h2_ids=True)
    words_html = render_blocks(words[1:])
    meaning_html = render_blocks(article_blocks(d.get("meaning", ""), lang))
    who, short_rest = readable.take_who(parse_blocks(d.get("short", "")))
    short_html = readable.who_html(who, inline) + render_blocks(readable.blocks(short_rest, lang))
    topics = [(f"q{i}", plain(label)) for i, (kind, label) in enumerate(body_blocks) if kind == "h2"]
    minutes = reading_minutes(d.get("short", "") + body_html + meaning_html + words_html, lang)
    tags = (f'<a class="tag" href="/{lang}/news/?topic={quote(n["category"], safe="")}">{esc(t(lang, "cat_" + n["category"]))}</a>'
            f'<span class="tag">{esc(t(lang, "region_" + n["region"]))}</span>')
    suggestions = "".join(
        f'<a href="/{target}/news/{n["slug"]}/" lang="{target}" hreflang="{target}" data-lang="{target}" '
        f'data-cta="lang_suggest_{target}" hidden>{esc(t(target, "article_language_link"))} <span aria-hidden="true">→</span></a>'
        for target in ("vi", "id", "ja") if target in n["lang"] and UI[lang]["html_lang"] != target
    )
    suggestion = (
        f'<div class="article-language" data-article-language hidden>{suggestions}'
        f'<button type="button" aria-label="{esc(t(lang, "article_language_dismiss"))}">×</button></div>'
    ) if suggestions else ""
    parts = [
        crumbs_html(crumbs, lang),
        f"<div>{tags}</div>",
        f'<h1 id="article-title" tabindex="-1">{esc(title)}</h1>',
        f'<p class="meta"><time datetime="{n["date"]}">{fmt_date(n["date"], lang)}</time> · {esc(t(lang, "read_time", n=minutes))}</p>',
        suggestion,
        photo_figure(n, d, title, lang),
        outing_summary(n, lang) if n["category"] == "outings" else "",
        f'<section class="box short" aria-labelledby="h-short"><h2 id="h-short">{esc(t(lang, "in_short"))}</h2>{short_html}</section>',
        contents_html(topics, lang),
        f'<div class="prose">{body_html}</div>',
        f'<section class="box meaning" aria-labelledby="h-mean"><h2 id="h-mean">{esc(t(lang, "meaning"))}</h2>{meaning_html}</section>',
    ]
    rel = [GUIDE_BY_SLUG[s] for s in n.get("related", []) if s in GUIDE_BY_SLUG]
    rel_items = "".join(
        f'<li><a href="/{lang}/guides/{g["slug"]}/" data-cta="news_related_guide">{esc(pick({l: g["lang"][l]["title"] for l in g["lang"]}, lang))}</a></li>' for g in rel
    )
    for p in n.get("related_pages", []):
        rel_items += f'<li><a href="/{lang}/{p}/" data-cta="news_related_page">{esc(t(lang, p + "_h1"))}</a></li>'
    if rel_items:  # the next step comes right after "What this means for you"
        parts.append(f'<section class="sect next" aria-labelledby="h-rel"><h2 id="h-rel">{esc(t(lang, "related"))}</h2><ul>{rel_items}</ul></section>')
    if words:
        parts.append(f'<section class="box words3" aria-labelledby="h-words"><h2 id="h-words">{inline(words[0][1])}</h2>{words_html}</section>')
    if lang != "easy" and n.get("easy_summary"):
        parts.append(
            f'<section class="box easysum" lang="ja" aria-labelledby="h-easy"><h2 id="h-easy">やさしい にほんごの まとめ</h2><p>{esc(n["easy_summary"])}</p>'
            f'<p class="note"><a href="/easy/news/{n["slug"]}/">やさしい にほんごで ぜんぶ よむ</a></p></section>'
        )
    src_items = []
    for s in n.get("sources", []):
        name = esc(pick(s["name"], lang))
        date = fmt_date(s["date"], lang) if s.get("date") else ""
        note = esc(pick(s["note"], lang)) if s.get("note") else ""
        bits = ", ".join(x for x in (name, date, note) if x)
        link = " " + web_link(s["url"], esc(t(lang, "source_link"))) if web_url(s.get("url")) else ""
        src_items.append(f"<li>{bits}{link}</li>")
    parts.append(f'<section class="src" aria-labelledby="h-src"><h2 id="h-src">{esc(t(lang, "sources"))}</h2><ul>{"".join(src_items)}</ul></section>')
    url = BASE + path
    parts.append(sponsor_slot(lang, [f"news:{n['category']}"]))
    parts.append(share_block(lang, path, title))
    if rel:  # Google reads new articles within days: from there it finds the guides it has not read (2026-12-29)
        more = [g for g in more_guides(rel[0], lang, 12) if g not in rel][:4]
        parts.append(f'<section class="sect" aria-labelledby="h-more"><h2 id="h-more">{esc(t(lang, "more_guides"))}</h2><ul>'
                     + "".join(f'<li><a href="/{lang}/guides/{g["slug"]}/" data-cta="news_more_guide">{esc(g["lang"][lang]["title"])}</a></li>' for g in more)
                     + "</ul></section>")
    parts.append(next_help_block(lang, "news_help"))
    parts.append(bizlink(lang))
    body = band("\n".join(parts), narrow=True)
    img = BASE + n["image"]
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "NewsArticle",
            "headline": title[:110],
            "description": d["description"],
            "image": [img],
            "datePublished": n["date"] + "T09:00:00+09:00",
            "dateModified": n.get("updated", n["date"]) + "T09:00:00+09:00",
            "inLanguage": UI[lang]["hreflang"],
            "mainEntityOfPage": url,
            "url": url,
            "author": {"@type": "Organization", "name": "Oiyo", "url": BASE + "/about/"},
            "publisher": org_ld(),
            "articleSection": t(lang, "cat_" + n["category"]),
            "isBasedOn": [s["url"] for s in n.get("sources", []) if s.get("url")] or None,
        },
        crumbs_ld(crumbs),
    ]
    if not ld[0]["isBasedOn"]:
        del ld[0]["isBasedOn"]
    # Questions and answers for AI answers and Bing (2026-12-17): the title, when it is a question, is answered by
    # "In short"; question headings in the body are answered by the text under them. Guides already do this.
    faq = []
    if title.rstrip().endswith(("?", "？")) and d.get("short"):
        short = [plain(x) for _, v in parse_blocks(d["short"]) for x in (v if isinstance(v, list) else [v])]
        if short:
            faq.append({"q": title, "a": short})
    faq += faq_from_blocks(parse_blocks(d.get("body", "")))
    if faq:
        ld.append({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "inLanguage": UI[lang]["hreflang"],
            "mainEntity": [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": " ".join(f["a"])}} for f in faq],
        })
    if n["category"] == "outings":
        attraction = outing_attraction(n, lang, url)
        if attraction:
            ld[0]["about"] = {"@id": attraction["@id"]}
            ld.append(attraction)
    page(lang, path, title, d["description"], body, section="news",
         alternates={l: f"/{l}/news/{n['slug']}/" for l in n["lang"]}, og_image=n["image"], og_type="article",
         jsonld=ld, lastmod=n.get("updated", n["date"]),
         og_title=d.get("og_title") or title, og_desc=d.get("og_description") or d["description"])


INDEX_FILE = ROOT / "docs/metrics/index.json"
NOT_INDEXED = json.loads(INDEX_FILE.read_text(encoding="utf-8")).get("not_indexed", {}) if INDEX_FILE.exists() else {}
GUIDE_TOPICS = json.loads((C / "guide-topics.json").read_text(encoding="utf-8"))


def guide_topic(g):
    """The group a guide is listed under; a guide not in content/guide-topics.json yet goes to a general group."""
    default = "work" if g["pillar"] == "work" else "daily"
    return next((x for x in GUIDE_TOPICS if g["slug"] in x["guides"]), None) or next(x for x in GUIDE_TOPICS if x["id"] == default)


def build_guides_list(lang):
    path = f"/{lang}/guides/"
    # 48 cards in one column was 20 phone screens: grouped by what people need, one line each (2026-12-22)
    groups = GUIDE_TOPICS
    items = {x["id"]: [] for x in groups}
    for g in GUIDES:
        if lang in g["lang"]:
            items[guide_topic(g)["id"]].append(g)
    for x in groups:  # the order written in the file; guides not in the file come last
        items[x["id"]].sort(key=lambda g: x["guides"].index(g["slug"]) if g["slug"] in x["guides"] else 99)
    groups = [x for x in groups if items[x["id"]]]
    nav = "".join(f'<a class="chip" href="#topic-{x["id"]}">{icon(x["icon"])}{esc(x["title"][lang])}</a>' for x in groups)
    body = band(f'<h1>{esc(t(lang, "guides_h1"))}</h1><p class="lead">{esc(t(lang, "guides_lead"))}</p>'
                f'<form class="gfind" data-guide-filter role="search" hidden>'
                f'<label><span class="vh">{esc(t(lang, "content_search_guides"))}</span><input type="search" name="name" placeholder="{esc(t(lang, "content_search_guides"))}" autocomplete="off" enterkeyhint="search"></label></form>'
                f'<nav class="chips guide-topics" aria-label="{esc(t(lang, "guide_topics"))}">{nav}</nav>')
    body += "\n" + band(now_guide_chips(lang, "guides_now_")
                        + f'<div class="btns"><a class="btn sm" href="/{lang}/take-home-pay/" data-cta="guides_paycalc">{esc(paycalc.D["text"][lang]["h1"])}</a>'
                          f'<a class="btn sm" href="/{lang}/paid-leave/" data-cta="guides_paidleave">{esc(paidleave.D["text"][lang]["h1"])}</a>'
                          f'<a class="btn sm ghost" href="/{lang}/search/?type=guides" data-cta="guides_search">{esc(t(lang, "content_search_guides"))}</a></div>', cls="first-visit")
    secs = "".join(
        f'<section class="guide-topic" aria-labelledby="topic-{x["id"]}">{topic_photo(x)}<h2 id="topic-{x["id"]}" tabindex="-1">{icon(x["icon"])}{esc(x["title"][lang])}</h2><ul class="glist">'
        + "".join(f'<li><a href="/{lang}/guides/{g["slug"]}/" data-cta="guides_list"><b>{esc(g["lang"][lang]["title"])}</b>'
                  f'<span class="note">{esc(g["lang"][lang]["description"])}</span></a></li>' for g in items[x["id"]]) + "</ul></section>" for x in groups)
    body += "\n" + band(f'<p class="note" data-guide-none role="status" hidden>{esc(t(lang, "no_results"))} <a href="/{lang}/search/">{esc(t(lang, "content_search_guides"))}</a></p><div class="gtopics">{secs}</div>{ai_note(lang)}', cls="tint")
    body += "\n" + band(lang_chips(lang, lambda l: f"/{l}/guides/", "guides_lang_"))
    body += "\n" + band(share_block(lang, path, t(lang, "guides_h1"), kind="page"), narrow=True)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_guides"), path)]
    ld = [crumbs_ld(crumbs), {
        "@context": "https://schema.org", "@type": "CollectionPage", "name": t(lang, "guides_h1"), "url": BASE + path,
        "inLanguage": UI[lang]["hreflang"],
        "hasPart": [{"@type": "Article", "headline": g["lang"][lang]["title"], "url": f"{BASE}/{lang}/guides/{g['slug']}/"} for g in GUIDES if lang in g["lang"]],
    }]
    page(lang, path, t(lang, "guides_h1"), t(lang, "guides_lead"), body, section="guides",
         alternates=alts(lambda l: f"/{l}/guides/"), jsonld=ld, slim=False, og_image=og_for(lang, "guides"))


def build_content_search(lang):
    path = f"/{lang}/search/"
    title = t(lang, "content_search")
    description = t(lang, "content_search_lead")
    examples = {}
    cards = []
    # Tools and the "Get help" pages answer many searches too. They show under "All".
    pay, leave = paycalc.D["text"][lang], paidleave.D["text"][lang]
    others = [("take-home-pay", f"/{lang}/take-home-pay/", pay["h1"], pay["desc"], "", t(lang, "nav_guides")),
              ("paid-leave", f"/{lang}/paid-leave/", leave["h1"], leave["desc"], "", t(lang, "nav_guides")),
              ("students", f"/{lang}/students/", t(lang, "students_h1"), t(lang, "students_desc"), " ".join(c["h"] for c in t(lang, "students_cards") if not c.get("until")), t(lang, "nav_students")),
              ("jobs", f"/{lang}/jobs/", t(lang, "jobs_h1"), t(lang, "jobs_desc"), "", t(lang, "nav_jobs"))]
    others += [("help-" + h["slug"], f"/{lang}/help/{h['slug']}/", pick(h["title"], lang), pick(h["desc"], lang),
                " ".join(q for q, _ in pick(h["faq"], lang)), t(lang, "nav_help")) for h in HELP]
    for key, url, name, about, headings, label in others:
        aliases = "|".join(SEARCH_ALIASES.get(key, {}).get(lang, ()))
        cards.append(
            f'<article class="card content-result" data-content-type="other" data-headings="{esc(headings)}" data-aliases="{esc(aliases)}">'
            f'<h2><a href="{esc(url)}">{esc(name)}</a></h2><div class="content-result-meta"><span class="tag">{esc(label)}</span></div>'
            f'<p>{esc(about)}</p></article>')
    for section, items in (("guides", GUIDES), ("news", NEWS)):
        label = esc(t(lang, "nav_" + section))
        for item in items:
            d = item["lang"].get(lang)
            if not d:
                continue
            headings = " ".join(plain(text) for kind, text in parse_blocks(d.get("body", "")) if kind in ("h2", "h3"))
            keywords = SEARCH_ALIASES.get(item["slug"], {}).get(lang, ())
            aliases = "|".join(keywords)
            if keywords:
                examples[item["slug"]] = (keywords[0], section)
            url = f"/{lang}/{section}/{item['slug']}/"
            date = f'<time datetime="{esc(item["date"])}">{fmt_date(item["date"], lang)}</time>' if section == "news" else ""
            cards.append(
                f'<article class="card content-result" data-content-type="{section}" '
                f'data-headings="{esc(headings)}" data-aliases="{esc(aliases)}">'
                f'<h2><a href="{esc(url)}">{esc(d["title"])}</a></h2>'
                f'<div class="content-result-meta"><span class="tag">{label}</span>{date}</div>'
                f'<p>{esc(d["description"])}</p></article>'
            )
    latest_news_example = next((item["slug"] for item in NEWS if item["slug"] in examples), None)
    example_slugs = ("help-in-your-language", "renewing-your-stay", latest_news_example)
    selected_examples = [examples[slug] for slug in example_slugs if slug in examples]
    example_buttons = "".join(
        f'<button class="chip" type="button" data-search-type="{esc(section)}" '
        f'data-search-example="{esc(phrase)}">{esc(phrase)}</button>'
        for phrase, section in selected_examples
    )
    example_group = f'<fieldset><legend>{esc(t(lang, "content_search_examples"))}</legend>{example_buttons}</fieldset>' if example_buttons else ""
    types = (("", "content_search_all"), ("guides", "nav_guides"), ("news", "nav_news"))
    type_choices = "".join(
        f'<label class="content-type"><input type="radio" name="content-type" value="{value}"'
        f'{" checked" if not value else ""}> {esc(t(lang, key))}</label>' for value, key in types
    )
    form = (
        f'<form id="content-search" class="card sform content-search" role="search" data-language="{lang}" hidden>'
        f'<label>{esc(t(lang, "f_keyword"))}<input type="search"></label>'
        f'<div class="btns"><button class="btn sm" type="submit">{esc(t(lang, "home_find_btn"))}</button>'
        f'<button class="btn sm ghost" type="reset">{esc(t(lang, "content_search_clear"))}</button></div>'
        f'{example_group}<fieldset><legend>{esc(t(lang, "content_search_type"))}</legend>{type_choices}</fieldset></form>'
    )
    body = band(
        f'<h1>{esc(title)}</h1><p class="lead">{esc(description)}</p>{form}'
        f'<div class="btns"><a class="btn sm ghost" href="/{lang}/guides/">{esc(t(lang, "nav_guides"))}</a>'
        f'<a class="btn sm ghost" href="/{lang}/guides/help-in-your-language/">{esc(t(lang, "home_help_link"))}</a></div>',
        narrow=True,
    )
    body += "\n" + band(
        f'<p id="content-status" class="note" role="status" data-count="{esc(t(lang, "content_search_count"))}" '
        f'data-empty="{esc(t(lang, "content_search_empty"))}"></p>'
        f'<div id="content-results" class="newslist">{"".join(cards)}</div>', narrow=True, top0=True,
    )
    body += f'<script src="/assets/contentsearch.js?v={CONTENT_SEARCH_V}" defer></script>'
    page(lang, path, title, description, body, alternates=alts(lambda l: f"/{l}/search/"))


def help_first_steps(lang, emergency):
    data = HELP_FIRST_STEPS[lang]
    wage_number = {"ja": "0120-811-610", "easy": "0120-811-610", "en": "0120-531-401",
                   "vi": "0120-531-406", "id": "0120-613-803"}[lang]
    routes = (
        ("wages", wage_number, "給料がまだ支払われていません。相談したいです。"),
        ("letter", "076-441-6330", "役所から手紙が来ました。何をすればいいですか？"),
    )
    cards = []
    for key, number, phrase in routes:
        item = data[key]
        phone = number.replace("-", "")
        items = "".join(f"<li>{esc(text)}</li>" for text in item["items"])
        cards.append(
            f'<details class="help-step" id="help-{key}"><summary>{esc(item["title"])}</summary><div>'
            f'<p><strong>{esc(item["contact"])}</strong></p>'
            f'<a class="btn sm" href="tel:{phone}">{number}</a><p class="note">{esc(item["hours"])}</p>'
            f'<h3>{esc(data["prepare"])}</h3><ul>{items}</ul>'
            f'<p>{esc(data["show"])}</p><p class="help-phrase" lang="ja">{esc(phrase)}</p></div></details>'
        )
    target, label = emergency
    return (
        '<section class="help-first" aria-labelledby="help-first-title">'
        f'<h2 id="help-first-title">{esc(data["heading"])}</h2>'
        f'<p><a href="#{target}">{esc(label)}</a></p>'
        f'<p><a class="btn sm ghost" href="/{lang}/guides/sick-or-hurt/">{esc(data["medical_link"])}</a></p>'
        f'{"".join(cards)}</section>'
    )


GUIDE_JOBS_H = {"en": "{cat} job listings in Toyama (newest)", "easy": "とやまの {cat}の しごと（あたらしい じゅん）",
                "ja": "富山の{cat}の求人（新しい順）", "vi": "Tin tuyển dụng {cat} ở Toyama (mới nhất)",
                "id": "Lowongan {cat} di Toyama (terbaru)"}
GUIDE_JOBS_ALL = {"en": "See all {n} jobs", "easy": "{n}けんを ぜんぶ みる", "ja": "{n}件をすべて見る",
                  "vi": "Xem tất cả {n} việc làm", "id": "Lihat semua {n} lowongan"}


INDUSTRY_H = {"en": "Work by industry", "easy": "しごとの しゅるい べつ ガイド", "ja": "業種別：日本で働くには",
              "vi": "Làm việc theo ngành", "id": "Bekerja per bidang"}


def industry_links(lang):
    ind = [g for g in GUIDES if g.get("job_category") and lang in g["lang"]]
    if not ind:
        return ""
    links = "".join(f'<a class="chip" href="/{lang}/guides/{g["slug"]}/" data-cta="industry_guide">{esc(t(lang, "job_cat_" + g["job_category"]))}</a>' for g in ind)
    return f'<h3>{esc(INDUSTRY_H[lang])}</h3><div class="chips">{links}</div>'


def guide_jobs(cat, lang):
    """Live job listings of one category inside a guide (rebuilt every morning with the job data)."""
    jobs = [j for j in AUTO_JOBS if j.get("category") == cat]
    if not jobs:
        return ""
    jobs = sorted(jobs, key=lambda j: j.get("published") or "", reverse=True)
    cards = "".join(auto_card(j, lang) for j in jobs[:3])
    more = esc(GUIDE_JOBS_ALL[lang].format(n=len(jobs)))
    return (f'<section class="sect" aria-labelledby="h-gjobs"><h2 id="h-gjobs">{esc(GUIDE_JOBS_H[lang].format(cat=t(lang, "job_cat_" + cat)))}</h2>'
            f'<div class="newslist">{cards}</div>'
            f'<div class="btns"><a class="btn" href="/{lang}/jobs/search/?cat={cat}">{more}</a>'
            f'<a class="btn ghost" href="/{lang}/guides/applying-for-a-job/" data-cta="job_howto">{esc(t(lang, "job_howto"))}</a></div>'
            f'<p class="note">{esc(t(lang, "jobs_note"))}</p></section>')


def unread(slug, lang):
    """True when Google has not registered this guide yet (tools/index_check.py, every Monday)."""
    return f"/{lang}/guides/{slug}/" in NOT_INDEXED


def home_guides(lang, n=8):
    """Guides linked straight from the home page: first steps, then the ones Google has not read yet (a different set each day)."""
    new = [g for g in GUIDES if lang in g["lang"] and unread(g["slug"], lang)]
    if new:
        k = datetime.date.today().toordinal() * (n - 1) % len(new)
        new = (new[k:] + new[:k])[:n - 1]
    first = GUIDE_BY_SLUG["first-steps-in-toyama"]  # always there for people who are new
    return [first, *new, *(g for g in GUIDES if g not in new and g is not first)][:n]


def more_guides(g, lang, n=6):
    """Guides on the same topic, then of the same pillar; not those the text already links to.
    Guides Google has not read yet come first, so it finds them from pages it already visits (2026-12-23)."""
    linked = set(re.findall(rf"/{lang}/guides/([a-z0-9-]+)/", g["lang"][lang].get("body", "")))
    topic, idx = guide_topic(g), GUIDES.index(g)
    others = [x for x in GUIDES if x is not g and lang in x["lang"] and x["slug"] not in linked]
    near = lambda x: (0 if guide_topic(x) is topic else 1 if x["pillar"] == g["pillar"] else 2)
    return sorted(others, key=lambda x: (near(x), not unread(x["slug"], lang), (GUIDES.index(x) - idx) % len(GUIDES)))[:n]


def build_guide(g, lang):
    d = g["lang"][lang]
    path = f"/{lang}/guides/{g['slug']}/"
    title = d["title"]
    blocks = article_blocks(d.get("body", ""), lang)
    body_html = render_blocks(blocks, h2_ids=True)
    for mark, table in ((minwage.MARK, lambda: minwage.table(lang, short_date)), (overtime.MARK, lambda: overtime.table(lang)), (studytable.MARK, lambda: studytable.table(lang)), (garbagetable.MARK, lambda: garbagetable.table(lang)),
                        (onlinefee.MARK, lambda: onlinefee.table(lang)), (kenjobs.MARK, lambda: kenjobs.table(lang)),
                        *((f"[[pay-{per}]]", lambda per=per: paystats.table(AUTO_JOBS, per, lang, lambda c: esc(t(lang, "job_cat_" + c)))) for per in ("month", "hour"))):
        if mark in body_html:
            body_html = body_html.replace(f"<p>{mark}</p>", table())
    topics = [(f"q{i}", plain(label)) for i, (kind, label) in enumerate(blocks) if kind == "h2"]
    blocks = [b for b in blocks if not (b[0] == "p" and str(b[1]).startswith("[["))]
    if d.get("links"):
        topics.append(("h-links", t(lang, "official_links")))
    contents = contents_html(topics, lang, open_max=8)
    minutes = reading_minutes(body_html, lang)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_guides"), f"/{lang}/guides/"), (title, path)]
    checked = fmt_date(g["checked"], lang)
    parts = [
        crumbs_html(crumbs, lang),
        f'<div><a class="tag" href="/{lang}/guides/#topic-{guide_topic(g)["id"]}">{esc(guide_topic(g)["title"][lang])}</a></div>',
        f"<h1>{esc(title)}</h1>",
        f'<p class="meta">{esc(t(lang, "last_checked"))}: {checked} · {esc(t(lang, "read_time", n=minutes))}</p>',
        help_first_steps(lang, topics[0]) if g["slug"] == "help-in-your-language" else "",
        contents,
        f'<div class="prose">{body_html}</div>',
    ]
    if g.get("job_category"):
        parts.append(guide_jobs(g["job_category"], lang))
    if d.get("links"):
        parts.append(f'<section class="src" aria-labelledby="h-links"><h2 id="h-links" tabindex="-1">{esc(t(lang, "official_links"))}</h2>{md(d["links"])}</section>')
    parts.append(f'<p class="upd">{esc(t(lang, "last_checked"))}: {checked}. {esc(t(lang, "rules_change"))} <a href="/about/#how-{lang}" data-cta="how_guide">{esc(t(lang, "how_link"))}</a></p>')
    related_news = [n for n in NEWS if g["slug"] in n.get("related", []) and lang in n["lang"]][:3]
    if related_news:
        items = "".join(
            f'<li><a href="/{lang}/news/{n["slug"]}/" data-cta="guide_related_news">{esc(n["lang"][lang]["title"])}</a>'
            f'<time class="note" datetime="{esc(n["date"])}">{fmt_date(n["date"], lang)}</time></li>'
            for n in related_news
        )
        parts.append(f'<section class="sect guide-news" aria-labelledby="h-related-news">'
                     f'<h2 id="h-related-news">{esc(t(lang, "related_news"))}</h2><ul>{items}</ul></section>')
    others = more_guides(g, lang)
    rel = "".join(f'<li><a href="/{lang}/guides/{x["slug"]}/" data-cta="guide_more">{esc(x["lang"][lang]["title"])}</a></li>' for x in others)
    parts.append(sponsor_slot(lang, [f"guide:{g['slug']}", f"pillar:{g['pillar']}"]))
    parts.append(share_block(lang, f"/{lang}/guides/{g['slug']}/", d["title"], kind="guide"))
    parts.append(f'<section class="sect" aria-labelledby="h-rel"><h2 id="h-rel">{esc(t(lang, "more_guides"))}</h2><ul>{rel}</ul></section>')
    parts.append(next_help_block(lang, "guide_help"))
    if lang == "ja":
        parts.append(guide_column(g["slug"]))
    parts.append(bizlink(lang))
    body = band("\n".join(parts), narrow=True)
    url = BASE + path
    ld = [
        {
            "@context": "https://schema.org",
            "@type": "Article",
            "headline": title[:110],
            "description": d["description"],
            "inLanguage": UI[lang]["hreflang"],
            "url": url,
            "mainEntityOfPage": url,
            "dateModified": g.get("updated") or (g["checked"] if len(g["checked"]) > 7 else g["checked"] + "-01"),
            "image": [BASE + "/img/og-guides.png"],
            "author": {"@type": "Organization", "name": "Oiyo", "url": BASE + "/about/"},
            "publisher": org_ld(),
        },
        crumbs_ld(crumbs),
    ]
    faq = faq_from_blocks(blocks)
    if faq:
        ld.append({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "inLanguage": UI[lang]["hreflang"],
            "mainEntity": [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": " ".join(f["a"])}} for f in faq],
        })
    page(lang, path, title, d["description"], body, section="guides",
         alternates={l: f"/{l}/guides/{g['slug']}/" for l in g["lang"]}, og_image=og_for(lang, "guide-" + g["slug"]) or "/img/og-guides.png", og_type="article",
         jsonld=ld, lastmod=g.get("updated") or (g["checked"] if len(g["checked"]) > 7 else None),
         og_title=d.get("og_title") or title, og_desc=d.get("og_description") or d["description"])


# ---------------------------------------------------------------- help ("困ったとき", 2026-12-18 owner brief)
HELP = json.loads((C / "help" / "topics.json").read_text(encoding="utf-8"))["topics"] if (C / "help" / "topics.json").exists() else []
PHONES = json.loads((C / "help" / "phones.json").read_text(encoding="utf-8")) if (C / "help" / "phones.json").exists() else {}
HELP_LOCAL = json.loads((C / "help" / "local.json").read_text(encoding="utf-8")) if (C / "help" / "local.json").exists() else {}
HELP_CHECKED = "2026-12-22"
EMERGENCY_KEYS = ["119", "110", "7119", "8000", "tic"]
MEDICAL_NET = "https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2700/direct?prefCd=16"
ICONS = {
    "flag": '<path d="M5 21V4h12l-2 4 2 4H5"/>',
    "family": '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="10" r="2"/><path d="M2 21v-3a6 6 0 0 1 12 0v3M14 21v-2a3.5 3.5 0 0 1 7 0v2"/>',
    "calendar": '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
    "health": '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    "car": '<path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v3h3v-3M16 16v3h3v-3M4 11h16"/><circle cx="8" cy="13.5" r=".6"/><circle cx="16" cy="13.5" r=".6"/>',
    "snow": '<path d="M12 2v20M4 7l16 10M20 7L4 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>',
    "work": '<path d="M3 8h18v12H3zM8 8V5h8v3M3 13h18"/>',
    "home": '<path d="M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6"/>',
    "card": '<path d="M3 5h18v14H3z"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.6 1.8-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 13h4"/>',
    "yen": '<path d="M6 3l6 8 6-8M12 11v10M7 13h10M7 17h10"/>',
    "alert": '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 17.5v.5"/>',
}


def icon(name, cls="ico"):
    return (f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round">{ICONS.get(name, "")}</svg>')


def phone_item(key, lang):
    p = PHONES[key]
    label = esc(pick(p["label"], lang))
    red = " red" if p.get("red") else ""
    if p.get("tel"):
        return f'<a class="tel{red}" href="tel:{p["tel"]}" data-cta="tel_{esc(key)}"><b>{esc(p["num"])}</b><span>{label}</span></a>'
    return f'<div class="tel{red}"><b>{esc(p["num"])}</b><span>{label}</span></div>'


def emergency_block(lang, h="h2", small=False):
    tels = "".join(phone_item(k, lang) for k in EMERGENCY_KEYS if k in PHONES)
    cls = "tels small" if small else "tels"
    return (f'<{h} class="sh" id="emergency">{esc(t(lang, "help_emergency_h"))}</{h}><div class="{cls}">{tels}</div>'
            f'<p class="note">{esc(t(lang, "help_no_tap"))}</p>')


def help_nav(lang, current=None):
    tiles = "".join(
        f'<a class="hcat" href="/{lang}/help/{h["slug"]}/" data-cta="help_{h["slug"]}"'
        f'{" aria-current=\"page\"" if h["slug"] == current else ""}>{icon(h["icon"])}<span>{esc(pick(h["title"], lang))}</span></a>'
        for h in HELP)
    return f'<nav class="hcats" aria-label="{esc(t(lang, "help_cats_h"))}">{tiles}</nav>'


def build_help_hub(lang):
    path = f"/{lang}/help/"
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_help"), path)]
    body = band(crumbs_html(crumbs, lang) + f'<h1>{esc(t(lang, "help_h1"))}</h1>'
                + f'<div class="emerg card">{emergency_block(lang)}</div>', narrow=True)
    body += "\n" + band(f'<h2 class="sh">{esc(t(lang, "help_cats_h"))}</h2><p class="lead">{esc(t(lang, "help_lead"))}</p>{help_nav(lang)}'
                         f'<p class="note">{esc(t(lang, "help_tic_lead"))} <a href="/{lang}/guides/help-in-your-language/">{esc(t(lang, "home_help_link"))}</a></p>',
                         cls="tint", narrow=True)
    body += "\n" + band(share_block(lang, path, t(lang, "help_h1"), kind="page"), narrow=True)
    ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "CollectionPage", "name": t(lang, "help_title"),
          "inLanguage": UI[lang]["hreflang"], "url": BASE + path,
          "hasPart": [{"@type": "WebPage", "name": pick(h["title"], lang), "url": f"{BASE}/{lang}/help/{h['slug']}/"} for h in HELP]}]
    page(lang, path, t(lang, "help_title"), t(lang, "help_desc"), body, section="help",
         alternates=alts(lambda l: f"/{l}/help/"), jsonld=ld, og_image=og_for(lang, "help"),
         og_title=t(lang, "help_h1"), og_desc=t(lang, "help_desc"))


def help_local_frame(h, lang):
    """Toyama-only practical info. Only official, sourced data is shown; empty frames stay as TODO comments."""
    out = ""
    if h["slug"] == "sick":
        towns = HELP_LOCAL.get("hospitals_by_town") or {}
        if towns:
            rows = "".join(f'<li><a href="/{lang}/towns/{region_slug(r)}/hospitals/">{esc(t(lang, "region_" + r))}</a></li>' for r in REGION_ORDER if towns.get(r))
            out += f'<ul class="cols">{rows}</ul>'
        else:
            out += "<!-- TODO(hospitals_by_town): 外国語対応の病院の市町村別リスト。県・市町村の公式データで確認できたら content/help/local.json に入れる -->"
        if not HELP_LOCAL.get("holiday_doctors"):
            out += "<!-- TODO(holiday_doctors): 休日当番医の案内（各市町村・医師会の公式ページのURLを確認してから） -->"
        return (f'<section class="sect" aria-labelledby="h-hosp"><h2 id="h-hosp">{esc(t(lang, "help_hospital_h"))}</h2>'
                f'<p>{esc(t(lang, "help_hospital_lead"))}</p><p><a class="btn sm" href="{MEDICAL_NET}" target="_blank" rel="noopener">{esc(t(lang, "help_hospital_btn"))}</a></p>{out}</section>')
    if h["slug"] == "snow-disaster" and not HELP_LOCAL.get("outage"):
        return "<!-- TODO(outage): 停電情報（北陸電力送配電）と市町村ハザードマップの公式URLを確認して content/help/local.json に入れる -->"
    return ""


def build_help_topic(h, lang):
    path = f"/{lang}/help/{h['slug']}/"
    title = pick(h["title"], lang)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_help"), f"/{lang}/help/"), (title, path)]
    now = "".join(f"<li>{inline(x)}</li>" for x in pick(h["now"], lang))
    phones = "".join(phone_item(k, lang) for k in h["phones"] if k in PHONES)
    native = "".join(f"<li>{inline(x)}</li>" for x in pick(h["native"], lang))
    native = f'<ul>{native}</ul><div class="tels">{phone_item("tic", lang)}</div>' if "tic" in PHONES else f"<ul>{native}</ul>"
    gl = ""
    for s in h.get("guides", []):
        g = GUIDE_BY_SLUG.get(s)
        if g:
            d = g["lang"].get(lang) or g["lang"]["en"]
            gl += f'<a class="card gtile" href="/{lang}/guides/{s}/"><b>{esc(d["title"])}</b><span class="note">{esc(d.get("description", ""))}</span></a>'
    faq = pick(h["faq"], lang)
    faq_html = "".join(f'<details class="faq"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in faq)
    src = "".join(f'<li>{web_link(u, esc(n))}</li>' for n, u in h.get("sources", []))
    visa = f'<div class="rule"><p lang="ja">{esc(t("ja", "help_visa_note"))}</p>' + (f'<p>{esc(t(lang, "help_visa_note"))}</p>' if lang != "ja" else "") + '</div>' if h["slug"] == "visa" else ""
    parts = [
        crumbs_html(crumbs, lang),
        f'<div class="htop">{icon(h["icon"], "ico big")}<h1>{esc(title)}</h1></div>',
        f'<p class="lead">{esc(pick(h["desc"], lang))}</p>',
        visa,
        f'<section class="now card" aria-labelledby="h-now"><h2 id="h-now">{esc(t(lang, "help_now_h"))}</h2><ol class="steps">{now}</ol></section>',
        f'<section class="sect" aria-labelledby="h-tel"><h2 id="h-tel">{esc(t(lang, "help_phones_h"))}</h2><div class="tels">{phones}</div>'
        + (f'<p class="note">{esc(t(lang, "help_no_tap"))}</p>' if any(PHONES[k].get("red") for k in h["phones"] if k in PHONES) else "") + '</section>',
        f'<section class="sect" aria-labelledby="h-native"><h2 id="h-native">{esc(t(lang, "help_native_h"))}</h2>{native}</section>',
        help_local_frame(h, lang),
        f'<section class="sect" aria-labelledby="h-faq"><h2 id="h-faq">{esc(t(lang, "help_faq_h"))}</h2>{faq_html}</section>',
        (f'<section class="sect" aria-labelledby="h-g"><h2 id="h-g">{esc(t(lang, "help_guides_h"))}</h2><div class="ggrid">{gl}</div></section>' if gl else ""),
        f'<section class="src" aria-labelledby="h-src"><h2 id="h-src">{esc(t(lang, "help_sources_h"))}</h2><ul>{src}</ul>'
        f'<p class="note">{esc(t(lang, "help_checked"))}: {fmt_date(HELP_CHECKED, lang)} · <a href="/about/#how-{lang}" data-cta="how_help">{esc(t(lang, "how_link"))}</a></p></section>',
        share_block(lang, path, title, kind="page"),
        f'<section class="sect" aria-labelledby="h-other"><h2 id="h-other">{esc(t(lang, "help_other_h"))}</h2>{help_nav(lang, h["slug"])}</section>',
    ]
    body = band("\n".join(p for p in parts if p), narrow=True)
    ld = [crumbs_ld(crumbs),
          {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": UI[lang]["hreflang"],
           "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]},
          {"@context": "https://schema.org", "@type": "Article", "headline": pick(h["seo_title"], lang)[:110],
           "description": pick(h["desc"], lang), "inLanguage": UI[lang]["hreflang"], "url": BASE + path, "mainEntityOfPage": BASE + path,
           "dateModified": HELP_CHECKED, "image": [BASE + (og_for(lang, "help-" + h["slug"]) or "/img/og-default.png")],
           "author": {"@type": "Organization", "name": "Oiyo", "url": BASE + "/about/"}, "publisher": org_ld()}]
    page(lang, path, pick(h["seo_title"], lang), pick(h["desc"], lang), body, section="help",
         alternates=alts(lambda l: f"/{l}/help/{h['slug']}/"), jsonld=ld, og_type="article",
         og_image=og_for(lang, "help-" + h["slug"]), lastmod=HELP_CHECKED, extra=f'<meta name="lwt-help" content="{esc(h["slug"])}">',
         og_title=pick(h.get("og_title") or h["title"], lang), og_desc=pick(h.get("og_description") or h["desc"], lang))


def og_for(lang, key):
    """Per-language OG image with the page title (made by tools/make_og.mjs); falls back to the default image."""
    p = f"/img/og/{lang}/{key}.jpg"
    return p if (ROOT / "static" / p.lstrip("/")).exists() else None


def default_og_image(lang, path):
    """Dedicated share image when a page did not pass og_image (jobs, employers, About, root)."""
    if path in ("/", "/404.html"):
        return og_for("en", "home")
    if path.startswith("/about"):
        return og_for("ja", "about")
    if path.startswith("/business") or path.startswith("/yado-app"):
        return og_for("ja", "business")
    if path.startswith("/poster"):
        return og_for("ja", "poster") or og_for("ja", "about")
    if path.startswith("/partners"):
        return og_for("ja", "partners")
    m = re.match(r"^/(en|easy|ja|vi|id)/(jobs|employers|search|towns)(/|$)", path)
    if m:
        page_lang, section = m.group(1), m.group(2)
        if section == "towns":
            return og_for(page_lang, "home")
        return og_for(page_lang, "jobs")
    return None


JOB_MAX_AGE_DAYS = 14  # a listing not re-checked for this many days is hidden automatically


def load_jobs():
    today = max(TODAY_JST, datetime.date.fromisoformat(SITE["updated"])) if SITE.get("updated") else TODAY_JST
    jobs = []
    d = C / "jobs"
    if not d.exists():
        return jobs
    for f in sorted(d.glob("*.json")):
        j = json.loads(f.read_text(encoding="utf-8"))
        j["id"] = f.stem
        if j.get("status") != "open":
            continue
        age = (today - datetime.date.fromisoformat(j["checked"])).days
        if age > JOB_MAX_AGE_DAYS:
            continue
        if j.get("paid") and j.get("paid_until") and j["paid_until"] < today.isoformat():
            j["paid"] = False  # the paid period has ended: show it as a normal listing
        jobs.append(j)
    jobs = sorted(jobs, key=lambda j: (j.get("first_listed", j["checked"]), j["id"]), reverse=True)
    return sorted(jobs, key=lambda j: not j.get("paid"))  # paid (PR) listings first, always labelled


JOBS = load_jobs()


def load_auto_jobs():
    """Listings collected from Hello Work (tools/collect_hellowork.py). Each one is hidden when it has not been
    re-checked on Hello Work for JOB_MAX_AGE_DAYS days. Falls back to the old JobsGo snapshot if there is no file."""
    f = C / "jobs_auto" / "hellowork.json"
    per_job = f.exists()
    if not per_job:
        f = C / "jobs_auto" / "jobsgo.json"
    if not f.exists():
        return []
    data = json.loads(f.read_text(encoding="utf-8"))
    today = max(TODAY_JST, datetime.date.fromisoformat(SITE.get("updated", "2000-01-01")))
    if not per_job and (today - datetime.date.fromisoformat(data["collected"])).days > JOB_MAX_AGE_DAYS:
        return []
    if per_job:
        data["jobs"] = [j for j in data["jobs"] if (today - datetime.date.fromisoformat(j["checked"])).days <= JOB_MAX_AGE_DAYS]
    curated = {j["source_url"] for j in JOBS}
    details_f = C / "jobs_auto" / "details.json"
    details = json.loads(details_f.read_text(encoding="utf-8")) if details_f.exists() else {}
    out = []
    for j in data["jobs"]:
        if j.get("status") != "open" or j["source_url"] in curated or j.get("jobsgo_url", "-") in curated or not j.get("employer_ja") or "公開していません" in j["employer_ja"]:
            continue
        j["detail"] = details.get(j["id"], {})
        out.append(j)
    return sorted(out, key=lambda j: (j.get("published") or "", j["id"]), reverse=True)


AUTO_JOBS = load_auto_jobs()
for _g in GUIDES:  # guides with numbers counted from the open listings ("live": "jobs")
    if _g.get("live") == "jobs" and AUTO_JOBS:
        _fill = paystats.fill(AUTO_JOBS, json.loads((C / "jobs_auto" / "details.json").read_text(encoding="utf-8")))
        _g["checked"] = max([j["checked"] for j in AUTO_JOBS] + [_g["checked"]])
        for _d in _g["lang"].values():
            _d.update({k: _fill(v) for k, v in _d.items()})
for _g in GUIDES:  # guides about one kind of job: "How much is the pay?" goes second, counted from the open listings
    if _g.get("job_category") and AUTO_JOBS:
        for _l, _d in _g["lang"].items():
            _parts = re.split(r"(?m)^(?=## )", _d["body"])
            if len(_parts) > 2:
                _pay = paystats.job_pay(AUTO_JOBS, _g["job_category"], _l)
                _d["body"] = "".join(_parts[:2] + ([_pay + "\n"] if _pay else []) + _parts[2:])
_cf = C / "jobs_auto" / "companies.json"
COMPANY_INFO = json.loads(_cf.read_text(encoding="utf-8")) if _cf.exists() else {}
for _ci in COMPANY_INFO.values():  # show the address that actually opened (https when available)
    if _ci.get("site_url"):
        _ci["website"] = _ci["site_url"]
_af = C / "jobs_auto" / "archive.json"
ARCHIVE = json.loads(_af.read_text(encoding="utf-8")) if _af.exists() else {"companies": {}, "jobs": {}}


def norm_name(n):
    return re.sub(r"[\s\u3000]", "", n or "")


def company_slug(name):
    return "c-" + hashlib.md5(norm_name(name).encode("utf-8")).hexdigest()[:10]


def build_companies():
    comps = {}
    for j in AUTO_JOBS:
        c = comps.setdefault(norm_name(j["employer_ja"]), {"name": j["employer_ja"], "jobs": []})
        c["jobs"].append(j)
    for c in comps.values():
        from collections import Counter
        c["region"] = Counter(j["region"] for j in c["jobs"]).most_common(1)[0][0]
        c["category"] = Counter(j["category"] for j in c["jobs"]).most_common(1)[0][0]
        c["info"] = COMPANY_INFO.get(c["name"], {})
        c["slug"] = company_slug(c["name"])
    return comps


COMPANIES = build_companies()
REGION_ORDER = ["toyama_city", "takaoka", "imizu", "tonami", "nanto", "oyabe", "himi", "uozu", "kurobe", "namerikawa",
                "kamiichi", "tateyama", "nyuzen", "asahi", "funahashi"]


def load_closed_auto_jobs():
    """Ended listings kept so /<lang>/jobs/<id>/ stays a notice page instead of a 404."""
    open_ids = {j["id"] for j in AUTO_JOBS}
    closed = {}
    f = C / "jobs_auto" / "hellowork.json"
    if f.exists():
        for j in json.loads(f.read_text(encoding="utf-8")).get("jobs", []):
            if j.get("id") and j["id"] not in open_ids and j.get("employer_ja"):
                closed[j["id"]] = j
    for jid, j in (ARCHIVE.get("jobs") or {}).items():
        if jid not in open_ids and j.get("employer_ja"):
            closed.setdefault(jid, j)
    return closed


CLOSED_AUTO_JOBS = load_closed_auto_jobs()


def fmt_yen(n):
    return "¥{:,}".format(int(n))


def job_pay(j, lang):
    p = j.get("pay") or {}
    if not p.get("min") and not p.get("max"):
        return t(lang, "pay_unknown")
    if p.get("min") and p.get("max") and p["min"] == p["max"]:
        x = fmt_yen(p["min"])
    elif p.get("min") and p.get("max"):
        x = t(lang, "pay_range", a=fmt_yen(p["min"]), b=fmt_yen(p["max"]))
    else:
        x = t(lang, "pay_from", a=fmt_yen(p.get("min") or p.get("max")))
    return t(lang, "pay_" + p.get("per", "month"), x=x)


def job_card(j, lang, short=True):
    """Hand-written listing. Closed by default: what decides "is this for me?" first, the rest under one tap (2026-12-22)."""
    title = pick(j["title"], lang)
    meta = [t(lang, "job_cat_" + j.get("category", "other")), t(lang, "region_" + j["region"]), t(lang, "emp_" + j.get("employment", "full_time"))]
    chips = [t(lang, "opt_housing")] if j.get("housing") in ("dorm", "support") else []
    if j.get("students_ok"):
        chips.append(t(lang, "job_students"))
    paid = f'<span class="sample">{esc(t(lang, "job_paid"))}</span>' if j.get("paid") else ""
    has_pay = (j.get("pay") or {}).get("min") or (j.get("pay") or {}).get("max")
    pay = job_pay(j, lang) if has_pay else pick(j["pay_text"], lang) if j.get("pay_text") else job_pay(j, lang)
    emp = (f'<a href="/{lang}/employers/{j["employer_id"]}/">{esc(pick(j["employer"], lang))}</a>' if j.get("employer_id") in EMP_BY_SLUG else esc(pick(j["employer"], lang)))
    rows = []
    if j.get("pay_text") and pick(j["pay_text"], lang) != pay:
        rows.append((t(lang, "job_pay"), esc(pick(j["pay_text"], lang))))
    if j.get("hours"):
        rows.append((t(lang, "job_hours"), esc(pick(j["hours"], lang))))
    rows.append((t(lang, "job_japanese"), esc(t(lang, "jp_" + j.get("japanese", "unknown")))))
    rows.append((t(lang, "job_housing"), esc(t(lang, "housing_" + j.get("housing", "unknown")))))
    if j.get("visa"):
        rows.append((t(lang, "job_visa"), esc(pick(j["visa"], lang))))
    rows.append((t(lang, "job_welcome"), esc(pick(j["foreign_welcome"], lang))))
    more = f'<p>{esc(pick(j["summary"], lang))}</p>' if j.get("summary") else ""
    more += job_dl(rows)
    if j.get("points"):
        more += f'<h3>{esc(t(lang, "job_points"))}</h3>{md(pick(j["points"], lang))}'
    why = f'<p class="why"><b>{esc(t(lang, "job_why"))}</b> {esc(pick(j["why"], lang))}</p>' if j.get("why") else ""
    return (
        f'<article class="card job jc" id="{esc(j["id"])}">{paid}<p class="jc-meta">{esc(" · ".join(meta))}</p><h2>{esc(title)}</h2>'
        f'{job_key(pay, paycalc.job_link(j, lang, esc), emp, chips)}{why}'
        f'<details class="jdet"><summary>{esc(t(lang, "more_details"))}</summary><div>{more}</div></details>'
        f'<div class="btns">{job_buttons(j.get("official_url"), j["source_url"], lang)}</div>'
        f'{job_checked(j, pick(j["source_name"], lang), lang)}</article>'
    )


def job_dl(rows):
    return "<dl>" + "".join(f"<dt>{esc(k)}</dt><dd>{v}</dd>" for k, v in rows) + "</dl>" if rows else ""


def job_key(pay, pay_link, emp, chips):
    """The facts every listing shows without a tap: pay, employer, and what is good to know."""
    tags = "".join(f'<li>{esc(c)}</li>' for c in chips)
    return (f'<p class="jc-pay">{esc(pay)}{pay_link}</p><p class="jc-emp">{emp}</p>' + (f'<ul class="jc-chips">{tags}</ul>' if tags else ""))


def job_checked(j, source, lang):
    return f'<p class="jc-src">{esc(t(lang, "job_checked"))}: {fmt_date(j["checked"], lang)} · {esc(t(lang, "job_source"))}: {esc(source)}</p>'


def visa_note(lang):
    return f'<p class="vnote">{esc(t(lang, "visa_check"))} <a href="/{lang}/guides/changing-jobs/">{esc(t(lang, "visa_check_link"))}</a></p>'


def job_buttons(official, source, lang, note=True):
    official, source = web_url(official), web_url(source)
    buttons = []
    if official:
        buttons.append(f'<a class="btn sm" data-apply="official" href="{esc(official)}" target="_blank" rel="noopener nofollow">{esc(t(lang, "job_apply_official"))}</a>')
    if source:
        style = "btn sm ghost" if official else "btn sm"
        label = "job_apply_source" if official else "job_apply"
        buttons.append(f'<a class="{style}" data-apply="source" href="{esc(source)}" target="_blank" rel="noopener nofollow">{esc(t(lang, label))}</a>')
    return "".join(buttons) + (visa_note(lang) if note else "")


def job_age_text(age, lang):
    """Hello Work writes "〜44歳": say "Up to 44" instead of "–44"."""
    n = age.replace("歳", "").strip()
    if n.startswith("〜"):
        return t(lang, "age_max", n=n[1:])
    if n.endswith("〜"):
        return t(lang, "age_min", n=n[:-1])
    return age if lang in ("ja", "easy") else n.replace("〜", "–")


def apply_rows(a, lang):
    """How to apply, from the Hello Work posting: online by oneself or with a referral letter, papers, steps (2027-01-02)."""
    if not a:
        return []
    rows = [(t(lang, "job_howto"), f'{esc(t(lang, "howto_online" if a.get("online") else "howto_hw"))} · '
             f'<a href="/{lang}/guides/applying-for-a-job/">{esc(t(lang, "howto_guide"))}</a>')]
    papers = [t(lang, k) for k, on in (("pap_photo" if a.get("photo") else "pap_resume", a.get("resume")), ("pap_career", a.get("career"))) if on]
    if papers:
        rows.append((t(lang, "job_papers"), esc(" · ".join(papers))))
    steps = [t(lang, k) for k, on in (("step_screening", a.get("screening")), ("step_test", a.get("test"))) if on]
    if a.get("interviews"):
        steps.append(t(lang, "step_interview", n=a["interviews"]))
    if steps:
        rows.append((t(lang, "job_steps"), esc(" · ".join(steps))))
    return rows


def detail_rows(d, lang):
    rows = []
    if d.get("quals"):
        rows.append((t(lang, "job_requires"), esc(", ".join(t(lang, "q_" + q) for q in d["quals"]))))
    if d.get("jlpt"):
        rows.append((t(lang, "job_japanese"), esc(t(lang, "jlpt_fmt", lv=d["jlpt"]))))
    if d.get("age"):
        rows.append((t(lang, "job_age"), esc(job_age_text(d["age"], lang))))
    hol = []
    if d.get("holidays"):
        hol.append(t(lang, "holidays_fmt", n=d["holidays"]))
    if d.get("weekly2") == "毎週":
        hol.append(t(lang, "weekly2_every"))
    if hol:
        rows.append((t(lang, "job_holidays"), esc(" · ".join(hol))))
    if d.get("overtime"):
        rows.append((t(lang, "job_overtime"), esc(t(lang, "overtime_fmt", n=d["overtime"]))))
    if d.get("bonus"):
        rows.append((t(lang, "job_bonus"), esc(t(lang, "bonus_fmt", n=("%g" % d["bonus"])))))
    h = d.get("housing", "")
    hs = ([t(lang, "housing_single")] if "単身用あり" in h else []) + ([t(lang, "housing_family")] if "世帯用あり" in h else [])
    if hs:
        rows.append((t(lang, "job_housing"), esc(" · ".join(hs))))
    ben = [t(lang, k) for k, on in (("ben_social", d.get("social_ins")), ("ben_commute", d.get("commute")), ("ben_raise", d.get("raise"))) if on]
    if ben:
        rows.append((t(lang, "job_benefits"), esc(" · ".join(ben))))
    return rows + apply_rows(d.get("apply"), lang)


def hw_operator_note(lang):
    """Hello Work site policy: a site that shows its listings must state the operator's name, address and phone."""
    op = SITE.get("operator") or {}
    parts = [op.get("name", "")] + [x for x in (op.get("address"), op.get("phone"), op.get("email")) if x]
    return f'<p class="note">{esc(t(lang, "job_hw_operator", op=" · ".join(p for p in parts if p)))}</p>'


def job_source_name(j, lang):
    src = t(lang, "job_src_hw") if j.get("basis") else "JobsGo"
    return src + (" · " + t(lang, "job_hw_no", no=j["hellowork_no"]) if j.get("hellowork_no") else "")


def job_basis_html(j, lang):
    """Where the 'foreign applicants welcome' information comes from, stated exactly (CLAUDE.md 6-10-1)."""
    b = j.get("basis") or {}
    if b.get("kind") == "hw_text":
        return f'{esc(t(lang, "job_basis_hw"))} <span lang="ja">「{esc(b["field"])}」：「{esc(b["text"])}」</span>'
    if b.get("kind") == "hw_jlpt":
        return (f'{esc(t(lang, "job_basis_jlpt"))} <span lang="ja">「{esc(b["field"])}」：「{esc(b["text"])}」</span>')
    if b.get("kind") == "jobsgo":
        txt = t(lang, "job_basis_jg", date=fmt_date(b["date"], lang))
    else:
        txt = t(lang, "job_tag_welcome")
    d = j.get("detail") or {}
    return esc(txt + (" · " + t(lang, "job_foreign_text") if d.get("foreign_text") else ""))


def jlpt_only(jobs):
    """True when no posting says foreign nationals can apply; the postings only state a JLPT level."""
    return bool(jobs) and all((j.get("basis") or {}).get("kind") == "hw_jlpt" for j in jobs)


def auto_card(j, lang, linked=True, opened=False):
    """A Hello Work listing. linked=True: short card for lists. linked=False: the listing's own page, everything open."""
    city = t(lang, "region_" + j["region"])
    cat = t(lang, "job_cat_" + j["category"])
    emp = t(lang, "emp_" + j["employment"])
    d = j.get("detail") or {}
    comp = COMPANIES.get(norm_name(j["employer_ja"]))
    slug = (comp.get("curated") or comp["slug"]) if comp else None
    emp_link = f'<a href="/{lang}/employers/{slug}/" lang="ja">{esc(j["employer_ja"])}</a>' if slug else esc(j["employer_ja"])
    chips = []
    if d.get("foreign_text"):
        chips.append(t(lang, "job_foreign_text"))
    if d.get("jlpt"):
        chips.append(t(lang, "jlpt_short", lv=d["jlpt"]))
    if "単身用あり" in d.get("housing", "") or "世帯用あり" in d.get("housing", ""):
        chips.append(t(lang, "opt_housing"))
    if isinstance(d.get("holidays"), int) and d["holidays"] >= 120:
        chips.append(t(lang, "opt_hol120"))
    if d.get("bonus"):
        chips.append(t(lang, "opt_bonus"))
    if (d.get("apply") or {}).get("online"):
        chips.append(t(lang, "opt_online"))
    head = ""
    if linked:  # the listing's own page already has the title as its heading
        own = lang in ("ja", "easy")
        head_txt = esc(j["title_ja"]) if own else esc(t(lang, "job_auto_title", cat=cat, emp=emp, city=city))
        if lang in JOB_PAGE_LANGS:
            head_txt = f'<a href="{job_path(j, lang)}">{head_txt}</a>'
        head = f'<h3>{head_txt}</h3>' + ("" if own else f'<p class="jc-ja" lang="ja">{esc(j["title_ja"])}</p>')
    rows = []
    place = job_place_text(j)
    if j.get("hours"):
        rows.append((t(lang, "job_hours"), esc(j["hours"])))
    if place:
        rows.append((t(lang, "job_place"), f'<span lang="ja">{esc(place)}</span>'))
    if DATE_RE.fullmatch(j.get("valid_through") or ""):
        rows.append((t(lang, "job_deadline"), fmt_date(j["valid_through"], lang)))
    rows += detail_rows(d, lang)
    if j.get("hellowork_no") and d.get("apply"):
        rows.append((t(lang, "job_show"), f'<span class="showja" lang="ja">{esc(t(lang, "job_show_ja", no=j["hellowork_no"]))}</span>'))
    rec = (comp or {}).get("info", {}).get("recruit_url") if comp else ""
    if web_url(rec) and not web_url(j.get("official_url")):
        rows.append((t(lang, "emp_recruit"), f'<a href="{esc(rec)}" target="_blank" rel="noopener nofollow">{esc(rec[:60])}</a>'))
    if j.get("published"):
        rows.append((t(lang, "job_posted"), fmt_date(j["published"], lang)))
    basis = job_basis_html(j, lang)
    only_jlpt = jlpt_only([j])  # the posting does not say foreign nationals are welcome: always said openly, never folded
    if not only_jlpt:
        rows.append((t(lang, "job_welcome"), basis))
    more = job_dl(rows)
    if linked:
        more = f'<details class="jdet"{" open" if opened else ""}><summary>{esc(t(lang, "more_details"))}</summary><div>{more}</div></details>'
    return (f'<article class="card job jc{"" if linked else " jfull"}" id="job-{esc(j["id"])}"><p class="jc-meta">{esc(" · ".join((cat, city, emp)))}</p>{head}'
            f'{job_key(job_pay(j, lang), "" if linked and not opened else paycalc.job_link(j, lang, esc), emp_link, chips)}'
            + (f'<p class="jc-cond">{basis}</p>' if only_jlpt else "") + more
            + f'<div class="btns">{job_buttons(j.get("official_url"), j["source_url"], lang, note=linked)}</div>' + ("" if linked else visa_note(lang)) +
            f'{job_checked(j, job_source_name(j, lang), lang)}</article>')


# Single Hello Work listings in Google. Off since 2026-12-30: 0 clicks from 327 views in 3 weeks, and the same listing is on many
# other sites. Town, job-type and employer pages stay in search. True brings back the pages and their JobPosting data.
JOB_PAGES_IN_SEARCH = False
# Town x job-type pages are the same listings in five languages. easy/vi/id were shown 3 times and never clicked in three weeks,
# so only these two stay in search while Google re-rates the site (2027-01-01). Undo: list(LANGS)
TOWN_JOB_SEARCH_LANGS = ("ja", "en")
JOB_PAGE_LANGS = ("ja", "en")  # one page per listing (Google job search); other languages show the card only
EMP_SCHEMA = {"full_time": "FULL_TIME", "part_time": "PART_TIME", "contract": "TEMPORARY", "dispatch": "TEMPORARY"}
PER_SCHEMA = {"month": "MONTH", "hour": "HOUR", "day": "DAY", "year": "YEAR"}
CITY_JA = {"toyama_city": "富山市", "takaoka": "高岡市", "uozu": "魚津市", "himi": "氷見市", "namerikawa": "滑川市",
           "kurobe": "黒部市", "tonami": "砺波市", "oyabe": "小矢部市", "nanto": "南砺市", "imizu": "射水市",
           "funahashi": "舟橋村", "kamiichi": "上市町", "tateyama": "立山町", "nyuzen": "入善町", "asahi": "朝日町"}
POSTAL_RE = re.compile(r"\d{3}-\d{4}")
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
_pf = C / "jobs_auto" / "postal_toyama.json"  # Japan Post: postal code -> Toyama municipality
POSTAL_TOYAMA = json.loads(_pf.read_text(encoding="utf-8")) if _pf.exists() else {}


def job_workplace_cities(place):
    """Municipalities named in the Hello Work workplace address. More than one means no single site."""
    s = re.sub(r"\s+", " ", place or "")
    if "富山県" in s:
        s = s[s.index("富山県"):]
    return [name for name in CITY_JA.values() if name in s]


def job_locality(j):
    cities = job_workplace_cities(j.get("place"))
    if len(cities) == 1:
        return cities[0]
    return CITY_JA.get(j.get("region"), "")


def job_postal_code(j):
    """Postal code only when Japan Post assigns it to the same municipality as the workplace."""
    pc = j.get("postal_code") or ""
    cities = job_workplace_cities(j.get("place"))
    if not POSTAL_RE.fullmatch(pc) or len(cities) != 1:
        return ""
    return pc if cities[0] in (POSTAL_TOYAMA.get(pc) or []) else ""


def job_street_address(j):
    """Street part of one Hello Work workplace. Empty when the posting names no street, or more than one town."""
    place = re.sub(r"\s+", " ", (j.get("place") or "")).strip()
    cities = job_workplace_cities(place)
    if len(cities) != 1 or not place:
        return ""
    if "富山県" in place:
        place = place[place.index("富山県") + len("富山県"):]
    city = cities[0]
    if city in place:
        place = place.split(city, 1)[1]
    place = re.split(r"又は|または|及び", place)[0]
    place = re.split(r"[（(＜<：:]", place)[0]
    place = place.strip(" 　・）)「」、")
    return place


def job_place_text(j):
    parts = []
    pc = job_postal_code(j)
    if pc:
        parts.append("〒" + pc)
    if j.get("place"):
        parts.append(j["place"])
    return " ".join(parts)


def job_changed(j):
    """The day the listing itself last changed, for the sitemap. Our daily re-check changes nothing on the page:
    telling search engines "updated today" for 2,200 listings kept them away from the guides (2026-12-29)."""
    return j.get("published") or j.get("updated") or j["checked"]


def job_path(j, lang):
    return f"/{lang}/jobs/{j['id']}/"


def job_posting_ld(j, lang):
    """schema.org JobPosting from the facts we show (our own short summary, not the original text)."""
    d = j.get("detail") or {}
    city = t(lang, "region_" + j["region"])
    facts = [f"{t(lang, 'job_employer')}: {j['employer_ja']}", f"{t(lang, 'job_pay')}: {job_pay(j, lang)}"]
    place = job_place_text(j)
    if place:
        facts.append(f"{t(lang, 'job_place')}: {place}")
    if j.get("hours"):
        facts.append(f"{t(lang, 'job_hours')}: {j['hours']}")
    if DATE_RE.fullmatch(j.get("valid_through") or ""):
        facts.append(f"{t(lang, 'job_deadline')}: {fmt_date(j['valid_through'], lang)}")
    facts += [f"{k}: {re.sub(r'<[^>]+>', '', v)}" for k, v in detail_rows(d, lang)]
    b = j.get("basis") or {}
    if b.get("kind") == "hw_text":
        facts.append(f"{t(lang, 'job_welcome')}: 「{b['text']}」")
    elif b.get("kind") == "hw_jlpt":
        facts.append(f"{t(lang, 'job_welcome')}: {t(lang, 'job_basis_jlpt')} 「{b['text']}」")
    desc = (f"<p>{esc(t(lang, 'job_auto_title', cat=t(lang, 'job_cat_' + j['category']), emp=t(lang, 'emp_' + j['employment']), city=city))}</p>"
            "<ul>" + "".join(f"<li>{esc(x)}</li>" for x in facts) + "</ul>"
            f"<p>{esc(t(lang, 'job_hw_operator', op=SITE['name']))}</p>")
    ld = {
        "@context": "https://schema.org", "@type": "JobPosting",
        "title": j["title_ja"], "description": desc,
        "datePosted": j.get("published") or j["checked"],
        "employmentType": EMP_SCHEMA.get(j["employment"], "OTHER"),
        "hiringOrganization": {"@type": "Organization", "name": j["employer_ja"]},
        "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "addressLocality": job_locality(j),
                                                      "addressRegion": "富山県", "addressCountry": "JP"}},
        "directApply": False,
        "url": BASE + job_path(j, lang),
    }
    addr = ld["jobLocation"]["address"]
    street = job_street_address(j)
    if street:
        addr["streetAddress"] = street
    pc = job_postal_code(j)
    if pc:
        addr["postalCode"] = pc
    if j.get("hellowork_no"):
        ld["identifier"] = {"@type": "PropertyValue", "name": "ハローワーク求人番号", "value": j["hellowork_no"]}
    vt = j.get("valid_through") or ""
    if DATE_RE.fullmatch(vt):
        ld["validThrough"] = vt + "T23:59:59+09:00"
    info = (COMPANIES.get(norm_name(j["employer_ja"])) or {}).get("info", {})
    if info.get("site_ok") and web_url(info.get("website")):
        ld["hiringOrganization"]["sameAs"] = info["website"]
    p = j.get("pay") or {}
    if p.get("min") or p.get("max"):
        v = {"@type": "QuantitativeValue", "unitText": PER_SCHEMA.get(p.get("per"), "MONTH")}
        if p.get("min"):
            v["minValue"] = p["min"]
        if p.get("max"):
            v["maxValue"] = p["max"]
        ld["baseSalary"] = {"@type": "MonetaryAmount", "currency": "JPY", "value": v}
    return ld


JOB_GUIDES = ("pay-in-toyama", "national-health-insurance", "getting-around-without-a-car", "national-pension", "jlpt-in-japan",
              "public-housing", "scams-and-illegal-jobs", "moving-out", "my-number-card", "starting-utilities", "toyama-immigration-office",
              "health-checkups-and-vaccines", "nursery-and-school", "permanent-residence", "online-residence-application",
              "sending-money-abroad", "unpaid-tax-and-visa", "specified-skilled-worker-2", "ikusei-shuro", "bringing-family-to-japan",
              "public-holidays-in-japan", "high-medical-costs", "dentist-and-pharmacy", "pay-slip", "paid-holidays-and-insurance", "resident-tax", "renting-an-apartment")


def job_guides(j, lang, n=4):
    """Guides for someone thinking about this job: the pay rule that fits it, a car if it needs a licence, then a set that differs from
    listing to listing. Google reads the listings often, so guides it has not read yet come first (2026-12-29)."""
    d = j.get("detail") or {}
    fit = ["minimum-wage-in-japan" if (j.get("pay") or {}).get("per") == "hour" else "overtime-pay-in-japan"]
    if "license_car" in (d.get("quals") or []):
        fit.append("owning-a-car")
    k = sum(map(ord, j["id"])) % len(JOB_GUIDES)
    rest = sorted(JOB_GUIDES[k:] + JOB_GUIDES[:k], key=lambda x: not unread(x, lang))
    items = "".join(f'<li><a href="/{lang}/guides/{x}/" data-cta="job_guide">{esc(GUIDE_BY_SLUG[x]["lang"][lang]["title"])}</a></li>'
                    for x in [*fit, *rest][:n])
    return f'<section class="sect" aria-labelledby="h-jg"><h2 id="h-jg">{esc(t(lang, "help_guides_h"))}</h2><ul>{items}</ul></section>'


def build_auto_job_page(j, lang):
    city = t(lang, "region_" + j["region"])
    cat = t(lang, "job_cat_" + j["category"])
    emp = t(lang, "emp_" + j["employment"])
    path = job_path(j, lang)
    h1 = j["title_ja"] if lang == "ja" else t(lang, "job_auto_title", cat=cat, emp=emp, city=city)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"),
              (t(lang, "jobs_city_h1", city=city), f"/{lang}/jobs/{region_slug(j['region'])}/"), (h1, path)]
    title = t(lang, "job_page_title_jlpt" if jlpt_only([j]) else "job_page_title", job=j["title_ja"][:40], emp=j["employer_ja"][:30], city=city)
    desc = t(lang, "job_page_desc", cat=cat, emp=emp, city=city, pay=job_pay(j, lang), employer=j["employer_ja"][:30])
    card = auto_card(j, lang, linked=False)
    more = (f'<p><a class="btn ghost sm" href="/{lang}/jobs/{region_slug(j["region"])}/">{esc(t(lang, "job_more_city", city=city))}</a> '
            f'<a class="btn ghost sm" href="/{lang}/jobs/search/">{esc(t(lang, "nav_jobs"))}</a></p>')
    body = band(crumbs_html(crumbs, lang) + f'<h1 lang="ja">{esc(h1)}</h1>' if lang == "ja" else crumbs_html(crumbs, lang) + f'<h1>{esc(h1)}</h1><p class="note" lang="ja">{esc(j["title_ja"])}</p>', narrow=True)
    body += "\n" + band(f'<div class="newslist">{card}</div>{more}{jobs_about(lang)}', cls="tint", narrow=True)
    body += "\n" + band(f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div>', narrow=True)
    body += "\n" + band(job_guides(j, lang) + share_block(lang, path, h1, kind="page") + job_cta(j["employer_ja"], path), narrow=True)
    page(lang, path, title, desc, body, section="jobs", alternates={l: job_path(j, l) for l in JOB_PAGE_LANGS},
         hreflang={lang: path}, jsonld=([job_posting_ld(j, lang)] if lang == "ja" and JOB_PAGES_IN_SEARCH else []) + [crumbs_ld(crumbs)], slim=True, lastmod=job_changed(j),
         noindex=lang != "ja" or not JOB_PAGES_IN_SEARCH)  # same listing twice: the English copies had 0 clicks in 12 days; English town pages stay in search (2026-12-26)


def all_jobs_in(region):
    return [("c", j) for j in JOBS if j["region"] == region] + [("a", j) for j in AUTO_JOBS if j["region"] == region]


def region_slug(r):
    return r.replace("_", "-")


TOWN_MAP = json.loads((C / "map" / "toyama.json").read_text(encoding="utf-8")) if (C / "map" / "toyama.json").exists() else None
MAP_PEAKS = [(615, 345, 26), (645, 375, 20), (585, 395, 18), (655, 300, 16), (560, 440, 14), (625, 240, 14)]


def town_path(lang, r):
    return f"/{lang}/towns/{region_slug(r)}/"


def town_map(lang, sel=None):
    """Toyama Prefecture drawn town by town (国土数値情報). Each town links to its town page; works without JavaScript."""
    if not TOWN_MAP:
        return ""
    w, h = TOWN_MAP["viewBox"]
    counts = {r: len(all_jobs_in(r)) for r in TOWN_MAP["towns"]}
    shapes, pins = [], []
    for r in REGION_ORDER:
        tm = TOWN_MAP["towns"].get(r)
        if not tm:
            continue
        name = t(lang, "region_" + r)
        n = counts.get(r, 0)
        cur = ' aria-current="page"' if r == sel else ""
        x, y = tm["pin"]
        rad = max(5, math.sqrt(n) * 1.25)
        num = f'<text class="num" x="{x}" y="{y + 5}" font-size="{14 if rad > 20 else 12}">{n}</text>' if rad >= 13 else ""
        lbl = "" if r == "funahashi" else f'<text class="lbl" x="{x}" y="{y + rad + 15:.0f}">{esc(name)}</text>'
        shapes.append(f'<a href="{town_path(lang, r)}" class="town" data-town="{r}"{cur}><title>{esc(name)}: {esc(t(lang, "jobs_count", n=n))}</title>'
                      f'<path d="{tm["d"]}"/></a>')
        pins.append(f'<circle class="pin{" on" if r == sel else ""}" cx="{x}" cy="{y}" r="{rad:.1f}"/>{num}{lbl}')
    peaks = "".join(f'<path class="peak" d="M{x - s},{y} L{x},{y - s * 1.3:.0f} L{x + s},{y}Z"/>'
                    f'<path class="snow" d="M{x - s * .38:.0f},{y - s * .8:.0f} L{x},{y - s * 1.3:.0f} L{x + s * .38:.0f},{y - s * .8:.0f}Z"/>' for x, y, s in MAP_PEAKS)
    return (f'<svg class="tmap" viewBox="0 0 {w} {h}" role="group" aria-label="{esc(t(lang, "map_aria"))}">'
            f'<g class="land">{"".join(shapes)}</g><g class="deco" aria-hidden="true">{peaks}'
            '<text class="sea" x="335" y="70">TOYAMA BAY</text><text class="sea" x="640" y="420">NORTHERN ALPS</text>'
            f'{"".join(pins)}</g></svg>')


def town_chips(lang, sel=None):
    cur = ' aria-current="page"'
    return "".join(f'<a class="chip" href="{town_path(lang, r)}"{cur if r == sel else ""}>{esc(t(lang, "region_" + r))} <span>{len(all_jobs_in(r))}</span></a>'
                   for r in REGION_ORDER if TOWN_MAP and r in TOWN_MAP["towns"])


TOWN_GUIDES = [
    "first-steps-in-toyama", "help-in-your-language", "changing-jobs", "driving-in-snow",
    "garbage-sorting", "sick-or-hurt", "nursery-and-school", "pregnancy-and-birth",
    "moving-procedures", "child-allowance",
]
JOB_LIFE_GUIDES = ["applying-for-a-job", "pay-in-toyama", "changing-jobs", "rights-at-work", "pay-slip", "first-steps-in-toyama", "nursery-and-school", "help-in-your-language"]
INDUSTRY_GUIDE = {
    "care": "working-in-care",
    "manufacturing": "working-in-factories",
    "food": "working-in-restaurants",
    "retail": "working-in-retail",
    "construction": "working-in-construction",
    "logistics": "working-in-logistics",
    "hotel": "working-in-hotels",
}


def news_cards(items, lang):
    out = ""
    for n in items:
        url = f"/{lang}/news/{n['slug']}/"
        out += (f'<article class="card ncard"><a href="{url}" tabindex="-1" aria-hidden="true">{news_card_image(n, home=True)}</a>'
                f'<p class="nmeta"><time datetime="{n["date"]}">{esc(short_date(n["date"], lang))}</time> · {esc(t(lang, "cat_" + n["category"]))}</p>'
                f'<h3><a href="{url}">{esc(news_title(n, lang))}</a></h3></article>')
    return out


@functools.lru_cache(maxsize=1)
def job_rows():
    return job_index()


def town_facts(lang, r, items):
    """First screen of a town page: what kinds of jobs, how many and the usual pay, all counted from the open listings."""
    base = f"/{lang}/jobs/search/?city={r}"
    groups = sorted(citycat_groups(r).items(), key=lambda x: -len(x[1]))
    chips = "".join(f'<a class="chip" href="/{lang}/jobs/{region_slug(r)}/{c}/">{esc(t(lang, "job_cat_" + c))} <span>{len(v)}</span></a>' for c, v in groups)
    jobs = [j for _, j in items]
    quick = [("emp_full_time", "&amp;emp=full_time", sum(j["employment"] == "full_time" for j in jobs)),
             ("emp_part_time", "&amp;emp=part_time", sum(j["employment"] == "part_time" for j in jobs)),
             ("opt_housing", "&amp;housing=1", sum(1 for x in job_rows() if x["r"] == r and x["hs"]))]
    links = "".join(f'<li><a href="{base}{q}">{esc(t(lang, k))}</a> <b>{n}</b></li>' for k, q, n in quick if n)
    pays = ""
    for per in ("month", "hour"):
        v = [j["pay"]["min"] for j in jobs if (j.get("pay") or {}).get("per") == per and j["pay"].get("min")]
        if len(v) >= 10:  # too few listings do not show a usual amount
            pays += f'<div><dt>{esc(t(lang, "town_pay_" + per))}</dt><dd>{fmt_yen(paystats._mid(v))}<span>{esc(t(lang, "town_pay_n", n=len(v)))}</span></dd></div>'
    return (f'<div class="town-facts">' + (f'<dl>{pays}</dl><p class="note">{esc(t(lang, "town_pay_note"))}</p>' if pays else "")
            + (f'<ul>{links}</ul>' if links else "") + "</div>",
            f'<nav class="chips town-cats" aria-label="{esc(t(lang, "jobs_by_cat_in_city"))}">{chips}</nav>' if chips else "")


def one_per_employer(items, n):
    """The newest listings, one per company first, so that one chain does not fill the list."""
    items = sorted(items, key=lambda kj: kj[1].get("published") or kj[1].get("checked") or "", reverse=True)
    seen, first, rest = set(), [], []
    for kj in items:
        name = kj[1].get("employer_ja") or pick(kj[1].get("employer") or {"ja": ""}, "ja")
        (rest if name in seen else first).append(kj)
        seen.add(name)
    return (first + rest)[:n]


def build_town(lang, r):
    city = t(lang, "region_" + r)
    path = town_path(lang, r)
    items = all_jobs_in(r)
    h1 = t(lang, "town_h1", city=city)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (city, path)]
    facts, cats = town_facts(lang, r, items) if items else ("", "")
    body = band(f'<div class="town-hero"><div>{crumbs_html(crumbs, lang)}<h1>{esc(h1)}</h1><p class="lead">{esc(t(lang, "town_lead", city=city))}</p>'
                f'<p class="tstat">{esc(t(lang, "jobs_count", n=len(items)))}</p>{cats}'
                + (f'<div class="btns"><a class="btn" href="/{lang}/jobs/{region_slug(r)}/">{esc(t(lang, "town_jobs_all", n=len(items), city=city))}</a></div>' if items else "")
                + f'</div>{facts}</div>', cls="map-hero")
    local = [n for n in NEWS if n.get("region") == r and lang in n["lang"]]
    newest = one_per_employer(items, 6)
    if newest:
        cards = "".join(job_card(j, lang) if kind == "c" else auto_card(j, lang) for kind, j in newest)
        jobs = (f'<div class="shead"><h2 class="sh">{esc(t(lang, "town_jobs_h", city=city))}</h2>'
                f'<a href="/{lang}/jobs/{region_slug(r)}/">{esc(t(lang, "town_jobs_all", n=len(items), city=city))} →</a></div>'
                f'<div class="newslist">{cards}</div><p class="note">{esc(t(lang, "jobs_note"))}</p>')
    else:
        jobs = f'<div class="shead"><h2 class="sh">{esc(t(lang, "town_jobs_h", city=city))}</h2></div><p>{esc(t(lang, "town_jobs_none"))}</p>'
    body += "\n" + band(jobs, cls="tint")  # jobs first: most people arrive from a search for jobs in the town
    if local:
        body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "town_news_h", city=city))}</h2></div><div class="ngrid">{news_cards(local[:6], lang)}</div>')
    pref = [n for n in NEWS if n.get("region") != r and lang in n["lang"]][:3]
    if pref:
        body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "town_pref_h"))}</h2><a href="/{lang}/news/">{esc(t(lang, "all_news"))} →</a></div><div class="ngrid">{news_cards(pref, lang)}</div>')
    tiles = guide_tiles(lang, TOWN_GUIDES)
    body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "town_guides_h"))}</h2></div><div class="ggrid">{tiles}</div>'
                         f'<div class="shead" style="margin-top:32px"><h2 class="sh">{esc(t(lang, "town_other_h"))}</h2></div><div class="chips">{town_chips(lang, r)}</div><div class="town-map small">{town_map(lang, r)}</div>', cls="tint")
    body += "\n" + band(f'<p class="note">Map: {esc(TOWN_MAP["source"])}</p>', top0=True)
    last = max([job_changed(j) for _, j in items], default=None)
    town_parts = [{"@type": "WebPage", "name": t(lang, "jobs_city_h1", city=city), "url": BASE + f"/{lang}/jobs/{region_slug(r)}/"}]
    town_parts += [{"@type": "Article", "headline": GUIDE_BY_SLUG[s]["lang"][lang]["title"], "url": f"{BASE}/{lang}/guides/{s}/"}
                   for s in TOWN_GUIDES if s in GUIDE_BY_SLUG and lang in GUIDE_BY_SLUG[s]["lang"]]
    title = t(lang, "town_title", city=city, n=len(items)) if items and "town_title" in UI[lang] else h1
    page(lang, path, title, t(lang, "town_desc_n" if items and "town_desc_n" in UI[lang] else "town_desc", city=city, n=len(items)), body, section="towns", og_title=h1,
         alternates=alts(lambda l: town_path(l, r)),
         jsonld=[crumbs_ld(crumbs), collection_ld(h1, path, lang, town_parts)], slim=True, lastmod=last, banner="<!-- map -->")


def jobs_about(lang, lead=""):
    """How listings are chosen and checked: one tap away. The source and operator line stays in view (Hello Work policy)."""
    return (f'<details class="jobs-about"><summary>{esc(t(lang, "jobs_about_h"))}</summary><div>' + (f'<p>{esc(lead)}</p>' if lead else "")
            + f'<p>{esc(t(lang, "job_auto_note"))}</p></div></details>{hw_operator_note(lang)}')


def build_jobs(lang):
    path = f"/{lang}/jobs/"
    total = len(JOBS) + len(AUTO_JOBS)
    lead = re.split(r"(?<=[.。])\s*", t(lang, "jobs_lead"), maxsplit=1)[0]
    body = band(f'<div class="phead2"><div><h1>{esc(t(lang, "jobs_h1"))}</h1>\n<p class="lead">{esc(lead)}</p>'
                f'<p class="phead-n"><b>{total:,}</b> {esc(t(lang, "jobs_n_label"))}</p></div>{job_find_form(lang, total_link=False)}</div>')
    inner = ""
    if total:
        links = "".join(
            f'<a class="chip" href="/{lang}/jobs/{region_slug(r)}/">{esc(t(lang, "region_" + r))} <span>{len(all_jobs_in(r))}</span></a>'
            for r in REGION_ORDER if all_jobs_in(r))
        inner += (f'<h2>{esc(t(lang, "f_cat"))}</h2>{job_type_tiles(lang)}'
                  f'<h2>{esc(t(lang, "jobs_by_city"))}</h2><div class="chips">{links}</div>'
                  + (f'<p><a class="btn ghost sm" href="/{lang}/employers/">{esc(t(lang, "employers_link"))}</a></p>' if EMPLOYERS or COMPANIES else "")
                  + jobs_about(lang, t(lang, "jobs_lead")))
        if JOBS:
            inner += f'<div class="sect"><h2>{esc(t(lang, "jobs_featured"))}</h2><div class="newslist">' + "".join(job_card(j, lang) for j in JOBS) + "</div></div>"
    else:
        inner = f'<div class="card"><p style="margin:0">{esc(t(lang, "jobs_none"))}</p></div>'
    ind = [g for g in GUIDES if g.get("job_category") and lang in g["lang"]]
    if ind:
        tiles = "".join(f'<a class="card gtile" href="/{lang}/guides/{g["slug"]}/" data-cta="industry_guide">'
                        f'<b>{esc(g["lang"][lang]["title"])}</b><span class="note">{esc(g["lang"][lang]["description"])}</span></a>' for g in ind)
        inner += f'<div class="sect"><h2>{esc(INDUSTRY_H[lang])}</h2><div class="ggrid">{tiles}</div></div>'
    body += "\n" + band(inner, cls="tint")
    body += "\n" + band(
        f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div>'
        f'<div class="sect"><h2>{esc(t(lang, "jobs_how_h"))}</h2><ol>' + "".join(f"<li>{esc(x)}</li>" for x in t(lang, "jobs_how")) + "</ol></div>"
    )
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), path)]
    last = max([job_changed(j) for j in JOBS + AUTO_JOBS], default=None)
    life = guide_tiles(lang, JOB_LIFE_GUIDES)
    if life:
        body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "jobs_life_h"))}</h2></div>'
                             f'<p class="note">{esc(t(lang, "jobs_life_lead"))}</p><div class="ggrid">{life}</div>')
    body += "\n" + band('<p class="note" lang="ja">求人の掲載・修正のご依頼、外国人スタッフの採用のご相談は <a data-cta="jobs_biz" href="/business/">企業のみなさまへ</a>（無料ヒアリングあり）</p>', top0=True)
    body += "\n" + band(share_block(lang, path, t(lang, "jobs_h1"), kind="page"), narrow=True)
    n_all = len(JOBS) + len(AUTO_JOBS)
    job_parts = [{"@type": "WebPage", "name": t(lang, "jobs_city_h1", city=t(lang, "region_" + r)),
                  "url": BASE + f"/{lang}/jobs/{region_slug(r)}/"} for r in REGION_ORDER if all_jobs_in(r)]
    job_parts += [{"@type": "Article", "headline": GUIDE_BY_SLUG[s]["lang"][lang]["title"], "url": f"{BASE}/{lang}/guides/{s}/"}
                  for s in JOB_LIFE_GUIDES if s in GUIDE_BY_SLUG and lang in GUIDE_BY_SLUG[s]["lang"]]
    page(lang, path, t(lang, "jobs_title", n=f"{n_all:,}"), t(lang, "jobs_desc2", n=f"{n_all:,}"), body, section="jobs",
         alternates=alts(lambda l: f"/{l}/jobs/"), jsonld=[crumbs_ld(crumbs), collection_ld(t(lang, "jobs_h1"), path, lang, job_parts)],
         slim=False, lastmod=last, og_image=og_for(lang, "jobs"),
         og_title=t(lang, "jobs_h1"), og_desc=t(lang, "jobs_desc"))
    for r in REGION_ORDER:
        items = all_jobs_in(r)
        if items:
            build_jobs_city(lang, r, items)
            for c, v in citycat_groups(r).items():
                build_jobs_citycat(lang, r, c, v)


def job_qualification_flags(data):
    flags = {}
    if data.get("qualifications_not_required") is True:
        flags["nq"] = True
    if data.get("driver_license_not_required") is True:
        flags["nd"] = True
    source = web_url(data.get("qualification_source"))
    if flags and source:
        flags["qs"] = source
    return flags


def job_index():
    """Compact, language-neutral data for the job search page."""
    rows = []
    for j in JOBS:
        rows.append({"id": j["id"], "k": "c", "t": j["title"], "e": pick(j["employer"], "ja"), "es": j.get("employer_id", ""),
                     "r": j["region"], "c": j["category"], "m": j["employment"], "p": j.get("pay") or {},
                     "q": [], **job_qualification_flags(j), "hol": None, "b": None, "hs": 1 if j.get("housing") in ("dorm", "support") else 0,
                     "ft": 1 if j.get("japanese") == "n2" or "本文" in pick(j["foreign_welcome"], "ja") or "記載" in pick(j["foreign_welcome"], "ja") else 0,
                     "jl": "", "pub": j.get("first_listed"), "ck": j["checked"], "u": web_url(j["source_url"]), "o": web_url(j.get("official_url"))})
    for j in AUTO_JOBS:
        d = j.get("detail") or {}
        comp = COMPANIES.get(norm_name(j["employer_ja"]))
        rows.append({"id": j["id"], "k": "a", "t": j["title_ja"], "e": j["employer_ja"],
                     "es": (comp.get("curated") or comp["slug"]) if comp else "",
                     "r": j["region"], "c": j["category"], "m": j["employment"], "p": j.get("pay") or {}, "h": j.get("hours", ""),
                     "q": d.get("quals", []), **job_qualification_flags(d), "hol": d.get("holidays"), "b": d.get("bonus"),
                     "hs": 1 if ("単身用あり" in d.get("housing", "") or "世帯用あり" in d.get("housing", "")) else 0,
                     "ft": 1 if d.get("foreign_text") else 0, "jl": d.get("jlpt", ""), "pub": j.get("published"),
                     "u": web_url(j["source_url"]), "o": web_url(j.get("official_url")), "hw": j.get("hellowork_no", ""), "ck": j["checked"], **({"ap": {k: v for k, v in d["apply"].items() if v and k != "letter"}} if d.get("apply") else {}), **({"oj": 1} if jlpt_only([j]) else {})})
    return rows


def build_job_search(lang):
    path = f"/{lang}/jobs/search/"
    keys = ["job_pay", "job_hours", "job_qualifications", "job_qualifications_unknown", "job_qualification_source",
            "opt_noqual", "opt_nolicense",
            "job_holidays", "job_bonus", "job_housing", "job_posted", "job_employer",
            "job_apply", "job_apply_official", "job_apply_source", "job_foreign_text", "holidays_fmt", "bonus_fmt", "jlpt_fmt",
            "pay_month", "pay_hour", "pay_year", "pay_day", "pay_from", "pay_range", "pay_unknown", "results_n", "show_more",
            "save", "saved", "saved_temporary", "show_jobs_n", "active_h", "remove_cond", "more_details", "opt_housing", "opt_hol120", "opt_bonus", "opt_foreign", "opt_official", "opt_new", "opt_saved", "f_cat", "f_emp", "f_city", "f_pay", "f_keyword", "saved_jobs_empty", "no_results", "jobs_loading", "jobs_load_failed", "job_auto_title", "job_hw_no", "job_japanese", "jlpt_short", "job_basis_jlpt", "job_checked", "job_source", "job_src_hw", "housing_single", "visa_check", "visa_check_link",
            "job_howto", "howto_online", "howto_hw", "howto_guide", "job_show", "job_show_ja", "job_papers", "pap_resume", "pap_photo", "pap_career", "job_steps", "step_screening", "step_test", "step_interview", "opt_online"]
    L = {k: t(lang, k) for k in keys}
    for pre, vals in (("job_cat_", ["care", "manufacturing", "food", "retail", "construction", "logistics", "hotel", "office", "agriculture", "other"]),
                      ("emp_", EMPLOYMENT_TYPES), ("region_", REGION_ORDER),
                      ("q_", ["license_car", "license_large", "care_worker", "care_training", "nurse", "childcare", "cook", "welding", "forklift", "crane", "electrician", "pc"])):
        for v in vals:
            L[pre + v] = t(lang, pre + v)
    cats = ["care", "manufacturing", "food", "retail", "construction", "logistics", "hotel", "office", "agriculture", "other"]
    opt = lambda vals, pre: "".join(f'<option value="{v}">{esc(t(lang, pre + v))}</option>' for v in vals)
    monthly_pays = "".join(f'<option value="{v}">{fmt_yen(v)}</option>' for v in (180000, 200000, 220000, 250000, 300000))
    hourly_pays = "".join(
        f'<option value="hour-{v}">{esc(t(lang, "pay_hour", x=fmt_yen(v)))}</option>'
        for v in (1100, 1150, 1200, 1300, 1500, 1800)
    )
    pays = (f'<optgroup label="{esc(t(lang, "f_pay_hour"))}">{hourly_pays}</optgroup>'
            f'<optgroup label="{esc(t(lang, "f_pay_month"))}">{monthly_pays}</optgroup>')
    chk = lambda k: f'<label class="chk"><input type="checkbox" name="{k}" value="1"> {esc(t(lang, "opt_" + k))}</label>'
    sel = lambda name, label, opts: f'<label>{esc(t(lang, label))}<select name="{name}"><option value="">{esc(t(lang, "any"))}</option>{opts}</select></label>'
    # 2026-12-18: phones showed 5 selects + 9 checkboxes before any result. Main fields and popular
    # filters stay visible; the rest fold into "More conditions"; sort moves next to the result count.
    form = (f'<form id="jobsearch" class="card sform" action="" method="get" role="search">'
            f'<label>{esc(t(lang, "f_keyword"))}<input type="search" name="kw" placeholder="{esc(t(lang, "f_keyword_ph"))}" enterkeyhint="search"></label>'
            f'<div class="srow two">{sel("cat", "f_cat", opt(cats, "job_cat_"))}'
            f'<label>{esc(t(lang, "f_city"))}<select name="city"><option value="">{esc(t(lang, "f_any_city"))}</option>{opt(REGION_ORDER, "region_")}</select></label></div>'
            f'<fieldset class="quick"><legend>{esc(t(lang, "f_quick"))}</legend>' + "".join(chk(k) for k in ("housing", "nolicense", "noqual", "foreign", "new", "saved")) + '</fieldset>'
            f'<details class="moreopts" id="jmoreopts"><summary>{esc(t(lang, "f_more"))} <span class="mcount"></span></summary>'
            f'<div class="srow">{sel("emp", "f_emp", opt(EMPLOYMENT_TYPES, "emp_"))}{sel("pay", "f_pay", pays)}</div>'
            f'<fieldset><legend>{esc(t(lang, "f_options"))}</legend>' + "".join(chk(k) for k in (*(("online",) if any((j.get("detail") or {}).get("apply") for j in AUTO_JOBS) else ()), "hol120", "bonus", "official")) + '</fieldset>'
            f'<p class="note">{esc(t(lang, "job_qualification_filter_note"))}</p></details></form>')
    sort_sel = (f'<label class="jsort">{esc(t(lang, "f_sort"))}<select name="sort" form="jobsearch"><option value="">{esc(t(lang, "sort_featured"))}</option><option value="new">{esc(t(lang, "sort_new"))}</option><option value="pay">{esc(t(lang, "sort_pay"))}</option><option value="hourly">{esc(t(lang, "sort_hourly"))}</option><option value="hol">{esc(t(lang, "sort_hol"))}</option></select></label>')
    cities = "".join(f'<li><a href="/{lang}/jobs/{region_slug(r)}/">{esc(t(lang, "region_" + r))}</a></li>' for r in REGION_ORDER if all_jobs_in(r))
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"), (t(lang, "search_h1"), path)]
    body = band(crumbs_html(crumbs, lang) + f'<h1>{esc(t(lang, "search_h1"))}</h1><p class="lead jlead">{esc(t(lang, "search_desc"))}</p>'
                + f'<noscript><div class="rule"><p>{esc(t(lang, "search_noscript"))}</p></div><ul class="cols">{cities}</ul></noscript>')
    results = (f'<div class="rhead"><h2 id="jres-h">{esc(t(lang, "search_results_heading"))}</h2>{sort_sel}</div>'
                         f'<p id="jcount" class="jcount" role="status" tabindex="-1"></p>'
                         f'<div id="jactive" class="jactive" hidden><span class="note">{esc(t(lang, "active_h"))}</span> <span id="jactive-list"></span>'
                         f'<button id="jclear-all" class="btn sm ghost" type="reset" form="jobsearch">{esc(t(lang, "reset"))}</button></div>'
                         f'<div id="jresults" class="newslist"></div>'
                         f'<div class="btns"><button id="jmore" class="btn sm" type="button" hidden>{esc(t(lang, "show_more"))}</button>'
                         f'<button id="jclear" class="btn sm ghost" type="reset" form="jobsearch" hidden>{esc(t(lang, "reset"))}</button></div>'
                         f'<div id="jerror" hidden><div class="btns"><button id="jretry" class="btn sm" type="button">{esc(t(lang, "jobs_retry"))}</button>'
                         f'<a class="btn sm ghost" href="/{lang}/jobs/">{esc(t(lang, "nav_jobs"))}</a></div><ul class="cols">{cities}</ul></div>')
    body += "\n" + band(f'<div class="jsplit"><div class="jside">{form}</div><div class="jmain">{results}</div></div>', cls="tint jsearch")
    body += "\n" + band(f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div><p class="note">{esc(t(lang, "search_saved_note"))}</p>{hw_operator_note(lang)}')
    cfg = json.dumps({"lang": lang, "L": L, "data": f"/data/jobs.json?v={JOBS_V}"}, ensure_ascii=False).replace("</", "<\\/")
    body += f'<script>window.JOBSEARCH={cfg};</script><script src="/assets/jobsearch.js?v={JS_V}" defer></script>'
    body += f'<a id="jfloat" class="btn jfloat" href="#jres-h" hidden></a>'
    page(lang, path, t(lang, "search_title"), t(lang, "search_desc"), body, section="jobs",
         alternates=alts(lambda l: f"/{l}/jobs/search/"), jsonld=[crumbs_ld(crumbs)], slim=True)


PER_PAGE = 40


CITYCAT_MIN = 3  # 2026-12-18: city x job type landing pages; fewer listings than this would be a thin page, so none is made


def citycat_groups(r):
    from collections import defaultdict
    g = defaultdict(list)
    for kind, j in all_jobs_in(r):
        g[j.get("category", "other")].append((kind, j))
    return {c: v for c, v in g.items() if len(v) >= CITYCAT_MIN and c != "other"}


def build_jobs_citycat(lang, r, cat, items):
    city, catn = t(lang, "region_" + r), t(lang, "job_cat_" + cat)
    path = f"/{lang}/jobs/{region_slug(r)}/{cat}/"
    n = f"{len(items):,}"
    h1 = t(lang, "jobs_citycat_h1", city=city, cat=catn)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"),
              (t(lang, "jobs_city_h1", city=city), f"/{lang}/jobs/{region_slug(r)}/"), (h1, path)]
    cards = "".join(job_card(j, lang) if kind == "c" else auto_card(j, lang) for kind, j in items[:PER_PAGE])
    more = (f'<div class="btns"><a class="btn sm" href="/{lang}/jobs/search/?city={r}&amp;cat={cat}">{esc(t(lang, "jobs_citycat_more", n=n))}</a></div>'
            if len(items) > PER_PAGE else "")
    body = band(crumbs_html(crumbs, lang) + f'<h1>{esc(h1)}</h1><p class="lead">{esc(t(lang, "jobs_count", n=len(items)))}</p>'
                f'<p class="note noref">{esc(t(lang, "job_no_referral"))}</p>{hw_operator_note(lang)}')
    body += "\n" + band(f'<div class="newslist">{cards}</div>{more}', cls="tint")
    cat_guides = [s for s in (INDUSTRY_GUIDE.get(cat), "applying-for-a-job", "changing-jobs", "rights-at-work") if s]
    cat_tiles = guide_tiles(lang, cat_guides)
    if cat_tiles:
        body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "citycat_guide_h"))}</h2></div><div class="ggrid">{cat_tiles}</div>')
    body += "\n" + band(f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div>')
    last = max([job_changed(j) for _, j in items], default=None)
    cat_parts = [{"@type": "Article", "headline": GUIDE_BY_SLUG[s]["lang"][lang]["title"], "url": f"{BASE}/{lang}/guides/{s}/"}
                 for s in cat_guides if s in GUIDE_BY_SLUG and lang in GUIDE_BY_SLUG[s]["lang"]]
    page(lang, path, t(lang, "jobs_citycat_title", city=city, cat=catn, n=n), t(lang, "jobs_citycat_desc", city=city, cat=catn, n=n), body,
         section="jobs", alternates=alts(lambda l: f"/{l}/jobs/{region_slug(r)}/{cat}/"),
         hreflang={l: f"/{l}/jobs/{region_slug(r)}/{cat}/" for l in TOWN_JOB_SEARCH_LANGS} if lang in TOWN_JOB_SEARCH_LANGS else {lang: path},
         jsonld=[crumbs_ld(crumbs), collection_ld(h1, path, lang, cat_parts)], slim=True, lastmod=last,
         noindex=lang not in TOWN_JOB_SEARCH_LANGS)


def build_jobs_city(lang, r, items):
    city = t(lang, "region_" + r)
    pages = max(1, math.ceil(len(items) / PER_PAGE))
    base = f"/{lang}/jobs/{region_slug(r)}/"
    for n in range(1, pages + 1):
        path = base if n == 1 else f"{base}page/{n}/"
        chunk = items[(n - 1) * PER_PAGE:n * PER_PAGE]
        cards = "".join(job_card(j, lang) if kind == "c" else auto_card(j, lang) for kind, j in chunk)
        nav = []
        if n > 1:
            nav.append(f'<a class="btn ghost sm" href="{base if n == 2 else f"{base}page/{n-1}/"}">{esc(t(lang, "page_prev"))}</a>')
        if n < pages:
            nav.append(f'<a class="btn sm" href="{base}page/{n+1}/">{esc(t(lang, "page_next"))}</a>')
        h1 = t(lang, "jobs_city_h1", city=city) + ("" if n == 1 else f" · {t(lang, 'page_n', n=n)}")
        crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"), (h1, path)]
        body = band(crumbs_html(crumbs, lang) + f'<h1>{esc(h1)}</h1><p class="lead">{esc(t(lang, "jobs_count", n=len(items)))}</p>'
                    f'<div class="btns"><a class="btn sm" href="/{lang}/jobs/search/?city={r}">{esc(t(lang, "search_city_link"))}</a></div>'
                    + (f'<h2 class="sh">{esc(t(lang, "jobs_by_cat_in_city"))}</h2><div class="chips">' + "".join(
                        f'<a class="chip" href="/{lang}/jobs/{region_slug(r)}/{c}/">{esc(t(lang, "job_cat_" + c))} <span>{len(v)}</span></a>'
                        for c, v in sorted(citycat_groups(r).items(), key=lambda x: -len(x[1]))) + '</div>' if n == 1 and citycat_groups(r) else ""))
        body += "\n" + band(f'<div class="newslist">{cards}</div><div class="btns">{"".join(nav)}</div>', cls="tint")
        if n == 1:
            life = guide_tiles(lang, JOB_LIFE_GUIDES)
            if life:
                body += "\n" + band(f'<div class="shead"><h2 class="sh">{esc(t(lang, "jobs_life_h"))}</h2></div>'
                                     f'<p class="note">{esc(t(lang, "jobs_life_lead"))}</p><div class="ggrid">{life}</div>'
                                     f'<p><a href="{town_path(lang, r)}">{esc(t(lang, "town_h1", city=city))}</a></p>')
        body += "\n" + band(f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div>{jobs_about(lang)}')
        last = max([job_changed(j) for _, j in items], default=None)
        tail = "" if n == 1 else f" · {t(lang, 'page_n', n=n)}"
        title = t(lang, "jobs_city_title", city=city, n=f"{len(items):,}") + tail
        desc = t(lang, "jobs_city_desc2", city=city, n=f"{len(items):,}") + tail
        city_ld = [crumbs_ld(crumbs)]
        if n == 1:
            city_parts = [{"@type": "WebPage", "name": t(lang, "town_h1", city=city), "url": BASE + town_path(lang, r)}]
            city_parts += [{"@type": "Article", "headline": GUIDE_BY_SLUG[s]["lang"][lang]["title"], "url": f"{BASE}/{lang}/guides/{s}/"}
                           for s in JOB_LIFE_GUIDES if s in GUIDE_BY_SLUG and lang in GUIDE_BY_SLUG[s]["lang"]]
            city_ld.append(collection_ld(h1, path, lang, city_parts))
        page(lang, path, title, desc, body, section="jobs",
             alternates=alts(lambda l: f"/{l}/jobs/{region_slug(r)}/" + ("" if n == 1 else f"page/{n}/")),
             jsonld=city_ld, slim=True, lastmod=last,
             noindex=n > 1)  # page 2 of 高岡市 was shown in search instead of page 1; every job is still one link away (2026-12-23)


def load_employers():
    d = C / "employers"
    out = []
    if d.exists():
        for f in sorted(d.glob("*.json")):
            e = json.loads(f.read_text(encoding="utf-8"))
            e["slug"] = f.stem
            out.append(e)
    return out


EMPLOYERS = load_employers()
EMP_BY_SLUG = {e["slug"]: e for e in EMPLOYERS}
for _e in EMPLOYERS:
    _n = norm_name(re.sub(r"（.*?）", "", pick(_e["name"], "ja")))
    for _c in COMPANIES.values():
        if norm_name(_c["name"]) == _n:
            _c["curated"] = _e["slug"]

# The search data needs the links to hand-written company pages, so build it after the mapping above.
JOBS_JSON = json.dumps(job_index(), ensure_ascii=False, separators=(",", ":"))
JOBS_V = hashlib.md5(JOBS_JSON.encode("utf-8")).hexdigest()[:8]


def employer_jobs(e):
    return [j for j in JOBS if j.get("employer_id") == e["slug"]]


def employer_auto_jobs(e):
    return [j for c in COMPANIES.values() if c.get("curated") == e["slug"] for j in c["jobs"]]


def build_employers_list(lang):
    path = f"/{lang}/employers/"
    cards = "".join(
        f'<a class="card gtile" href="/{lang}/employers/{e["slug"]}/"><b>{esc(pick(e["name"], lang))}</b>'
        f'<span class="jc-meta">{esc(t(lang, "job_cat_" + e["industry"]))} · {esc(t(lang, "region_" + e["region"]))}</span>'
        f'<span class="note">{esc(pick(e["tagline"], lang))}</span></a>'
        for e in sorted(EMPLOYERS, key=lambda e: (-len(employer_jobs(e)), e["slug"])))
    # 571 names in one column was 30 phone screens long: a name box, a job type filter, and one closed group per town (2026-12-22)
    cats = [c for c in JOB_CATS if any(x["category"] == c for x in COMPANIES.values())]
    body = band(f'<h1>{esc(t(lang, "employers_h1"))}</h1>\n<p class="lead">{esc(t(lang, "employers_lead"))}</p>'
                + (f'<form class="empfind" data-emp-filter hidden><label>{esc(t(lang, "emp_find_name"))}<input type="search" name="name" autocomplete="off"></label>'
                   f'<label>{esc(t(lang, "f_cat"))}<select name="cat"><option value="">{esc(t(lang, "any"))}</option>'
                   + "".join(f'<option value="{c}">{esc(t(lang, "job_cat_" + c))}</option>' for c in cats) + "</select></label></form>" if COMPANIES else ""))
    if COMPANIES:
        secs = []
        for r in REGION_ORDER:
            cs = sorted([c for c in COMPANIES.values() if c["region"] == r and not c.get("curated")], key=lambda c: (-len(c["jobs"]), c["name"]))
            if not cs:
                continue
            lis = "".join(f'<li data-cat="{c["category"]}"><a href="/{lang}/employers/{c["slug"]}/"><b lang="ja">{esc(c["name"])}</b><span class="note">{esc(t(lang, "job_cat_" + c["category"]))} · {esc(t(lang, "emp_jobs_n", n=len(c["jobs"])))}</span></a></li>' for c in cs)
            secs.append(f'<details class="empgroup"><summary>{esc(t(lang, "region_" + r))} <span class="note" data-emp-n>{len(cs)}</span></summary><ul>{lis}</ul></details>')
        body += "\n" + band(f'<h2>{esc(t(lang, "emp_all"))} (<span data-emp-total role="status">{len(COMPANIES)}</span>)</h2><div class="empgroups">' + "".join(secs) + "</div>", cls="tint")
    if cards:
        body += "\n" + band(f'<h2>{esc(t(lang, "emp_written_h"))}</h2><div class="ggrid">{cards}</div>')
    body += "\n" + band(f'<div class="rule"><p>{esc(t(lang, "jobs_note"))}</p></div>')
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"), (t(lang, "employers_h1"), path)]
    page(lang, path, t(lang, "employers_h1"), t(lang, "employers_desc"), body, section="jobs",
         alternates=alts(lambda l: f"/{l}/employers/"), jsonld=[crumbs_ld(crumbs)], slim=False)


# Practical columns for the company's own staff, by the kind of work (ends of the file names in content/business-column)
COLUMNS_BY_CAT = {
    "logistics": ("hello-work-posting-foreign-applicants", "tokutei-ginou-logistics-warehouse", "job-posting-for-foreign-workers"),
    "manufacturing": ("hello-work-posting-foreign-applicants", "ikusei-shuro-company-preparation", "easy-japanese-safety-instructions", "tokutei-ginou-overtime"),
    "care": ("hello-work-posting-foreign-applicants", "ikusei-shuro-company-preparation", "easy-japanese-safety-instructions", "first-month-retention-multilingual-rules"),
    "food": ("hiring-international-students-part-time", "easy-japanese-safety-instructions"),
    "retail": ("hiring-international-students-part-time", "multilingual-menu-pop-google-maps"),
    "hotel": ("hiring-international-students-part-time", "first-month-retention-multilingual-rules"),
    "construction": ("ikusei-shuro-company-preparation", "workers-comp-disaster-preparedness-toyama", "tokutei-ginou-overtime"),
    "office": ("residence-renewal-change-company-docs", "year-end-tax-dependents-social-insurance-toyama"),
    "agriculture": ("company-housing-rental-management-toyama", "onboarding-life-checklist-toyama"),
    "other": ("onboarding-life-checklist-toyama", "foreign-staff-exit-checklist-toyama"),
}


def column_links(cat):
    lis = ""
    for name in (*COLUMNS_BY_CAT.get(cat, COLUMNS_BY_CAT["other"]), "hiring-foreign-workers-procedures"):
        f = next((C / "business-column").glob(f"*-{name}.html"), None)
        if f:
            title = re.search(r"^title:\s*(.+)$", f.read_text(encoding="utf-8"), re.M)[1]
            lis += f'<li><a data-cta="employer_column" href="/business/column/{f.stem}/">{esc(title)}</a></li>'
    return f'<h3>外国人スタッフの採用・受け入れの実務（無料で読めます）</h3><ul class="collinks">{lis}</ul>' if lis else ""


def check_link(name, path, kind="check"):
    """The business form with the company and the page already filled in (static/assets/site.js)."""
    return esc(f"/business/?contact={kind}&company={quote(name, safe='')}&page={quote(path, safe='')}#contact-biz")


def job_cta(name, path):
    """Japanese box at the end of a job page for the company that wrote it: free check of the posting, free corrections."""
    return ('<aside class="card bizcta" lang="ja"><h2>この求人のご担当者の方へ</h2>'
            '<p><b>求人票を無料でチェックします。</b>外国籍の方が応募しやすくなるように、直すとよい点を3つまで、メールでお返しします。</p>'
            '<ol><li>見るところ：応募できることが伝わるか、日本語の条件、応募のしかた、住まいと通勤、仕事内容の分かりやすさ</li>'
            '<li>費用：0円。お申し込みなしに有料へ切り替わることはありません</li>'
            '<li>この求人の掲載も無料です。修正・削除のご依頼にも無料で対応します</li></ol>'
            f'<div class="btns"><a class="btn sm" data-cta="job_check" href="{check_link(name, path)}">求人票の無料チェックを頼む</a>'
            f'<a class="btn sm ghost" data-cta="job_correction" href="{check_link(name, path, "correction")}">掲載内容の修正・削除</a></div>'
            '<p class="note">求職者の方は、上の応募ボタンから元の求人ページへ進んでください。当サイトは、求職者の紹介や応募の取り次ぎを行っていません。</p></aside>')


def employer_cta(name, cat="", lang="", path=""):
    """Japanese box for the company's own staff: free corrections and help with hiring foreign staff (B2B entry)."""
    subj = quote(f"【Live & Work Toyama】{name} の掲載について")
    contact = esc("/business/?contact=hiring&company=" + quote(name, safe="") + "#contact-biz")
    return ('<aside class="card bizcta" lang="ja"><h2>この企業の採用ご担当者さまへ</h2>'
            '<p>このページは、公開されている求人情報をもとに自動で作成しています。掲載は無料で、お申し込みなしに有料へ切り替わることはありません。掲載内容の修正・削除のご依頼も無料で、すぐに対応します。</p>'
            + ('<p><b>求人票を無料でチェックします。</b>外国籍の方が応募しやすくなるように、直すとよい点を3つまで、メールでお返しします（0円）。</p>' if path else "") +
            '<p>外国人スタッフの採用を進めたい場合は、多言語の求人ページ制作、面接通訳、<a data-cta="employer_consult" href="/business/#consulting">採用診断・採用コンサルティング</a>もご相談いただけます。</p>'
            '<p>求人を5言語でまとめて一覧の上部に載せる「求人の有料掲載（PR）」は、1求人 月10,000円（税抜）から。<a data-cta="employer_paid" href="/business/#plan-paid">内容を見る</a></p>'
            + (column_links(cat) if lang == "ja" else "") +
            '<div class="btns">' + (f'<a class="btn sm" data-cta="employer_check" href="{check_link(name, path)}">求人票の無料チェックを頼む</a>' if path else "") +
            f'<a class="btn sm{" ghost" if path else ""}" data-cta="employer_biz" href="{contact}">無料ヒアリング・掲載内容の確認</a>'
            f'<a class="btn sm ghost" data-cta="employer_mail" href="mailto:info@liveworktoyama.com?subject={subj}">メールで直接連絡する</a>'
            '<a class="btn sm ghost" data-cta="employer_plans" href="/business/">企業向けサービスを見る</a></div>'
            '<p class="note">案内先は日本語の企業向けページです。求職者の方は、各求人の元のページからご応募ください。</p></aside>')


def build_employer(e, lang):
    path = f"/{lang}/employers/{e['slug']}/"
    name = pick(e["name"], lang)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "employers_h1"), f"/{lang}/employers/"), (name, path)]
    facts = []
    if e.get("location"):
        facts.append((t(lang, "emp_hq"), esc(pick(e["location"], lang))))
    if e.get("founded"):
        facts.append((t(lang, "emp_founded"), esc(e["founded"])))
    if e.get("employees"):
        facts.append((t(lang, "emp_size"), esc(pick(e["employees"], lang))))
    if web_url(e.get("website")):
        facts.append((t(lang, "emp_website"), f'<a href="{esc(e["website"])}" target="_blank" rel="noopener nofollow">{esc(e["website"])}</a>'))
    dl = "".join(f"<dt>{esc(k)}</dt><dd>{v}</dd>" for k, v in facts)
    jobs = employer_jobs(e)
    autos = employer_auto_jobs(e)
    jobs_html = ("".join(job_card(j, lang) for j in jobs) + "".join(auto_card(j, lang) for j in autos)) if (jobs or autos) else f'<p>{esc(t(lang, "emp_nojobs"))}</p>'
    srcs = "".join(
        f'<li>{esc(pick(s["name"], lang))}{", " + fmt_date(s["date"], lang) if s.get("date") else ""}'
        + (" " + web_link(s["url"], esc(t(lang, "source_link")), ' target="_blank" rel="noopener nofollow"')
           if web_url(s.get("url")) else "") + "</li>" for s in e.get("sources", []))
    parts = [
        crumbs_html(crumbs, lang),
        f'<div><span class="tag">{esc(t(lang, "job_cat_" + e["industry"]))}</span><span class="tag">{esc(t(lang, "region_" + e["region"]))}</span></div>',
        f"<h1>{esc(name)}</h1>",
        f'<p class="meta">{esc(t(lang, "last_checked"))}: {fmt_date(e["checked"], lang)}</p>',
        f'<section class="box short"><h2>{esc(t(lang, "emp_about"))}</h2>{md(pick(e["about"], lang))}<div class="job"><dl>{dl}</dl></div></section>',
        f'<section class="box meaning"><h2>{esc(t(lang, "emp_hiring"))}</h2>{md(pick(e["hiring"], lang))}</section>',
        f'<section class="sect"><h2>{esc(t(lang, "emp_jobs"))}</h2><div class="newslist">{jobs_html}</div></section>',
        f'<section class="src"><h2>{esc(t(lang, "emp_sources"))}</h2><ul>{srcs}</ul></section>',
        f'<p class="upd">{esc(t(lang, "emp_disclaimer"))}</p>',
        f'<div class="rule" style="margin-top:20px"><p>{esc(t(lang, "jobs_note"))}</p></div>',
    ]
    ejobs = employer_jobs(e) + employer_auto_jobs(e)
    parts.append(employer_cta(pick(e["name"], "ja"), ejobs[0].get("category", "") if ejobs else "", lang, path if ejobs else ""))
    body = band("\n".join(parts), narrow=True)
    ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "Organization", "name": pick(e["name"], "ja"),
          "alternateName": pick(e["name"], "en"), **({"url": e["website"]} if web_url(e.get("website")) else {}),
          "address": {"@type": "PostalAddress", "addressRegion": "Toyama", "addressCountry": "JP", "addressLocality": t("en", "region_" + e["region"])}}]
    page(lang, path, f'{name} | {t(lang, "employers_h1")}', pick(e["tagline"], lang), body, section="jobs",
         alternates=alts(lambda l: f"/{l}/employers/{e['slug']}/"), jsonld=ld, lastmod=e["checked"])



def short_job_names(jobs, limit=3):
    """Short job names from the original listing titles, for employer page titles (search: '<company> <job> 求人')."""
    out = []
    for j in jobs:
        t = j.get("title_ja") or ""
        for seg in re.split(r"[★☆◆◇■□●○【】「」『』\[\]（）()／/|｜!！・、,，～〜\s]+", t):
            seg = seg.strip()
            if (2 <= len(seg) <= 12 and not re.search(r"急募|募集|歓迎|未経験|可|週休|有休|賞与|富山|安心|あり|給|タイム|時間|^\d|[市町村]$", seg)
                    and len(re.findall(r"[ぁ-ん]", seg)) <= 2):
                if seg not in out:
                    out.append(seg)
                break
        if len(out) >= limit:
            break
    return out

def _range(vals, lang, per):
    vals = [v for v in vals if v]
    if not vals:
        return None
    a, b = min(vals), max(vals)
    x = fmt_yen(a) if a == b else t(lang, "pay_range", a=fmt_yen(a), b=fmt_yen(b))
    return t(lang, "pay_" + per, x=x)


def company_glance(c, lang):
    """'At a glance' facts for an employer page, counted only from what its listings say (2026-12-18 owner: 企業ページを充実させて)."""
    jobs = c["jobs"]
    n = len(jobs)
    det = [j.get("detail") or {} for j in jobs]
    from collections import Counter
    def counted(key, prefix):
        cnt = Counter(j[key] for j in jobs)
        return " · ".join(f'{t(lang, prefix + k)}{f" ({v})" if len(cnt) > 1 else ""}' for k, v in cnt.most_common())
    rows = [(t(lang, "emp_g_jobs"), t(lang, "jobs_count", n=n)), (t(lang, "emp_g_types"), counted("category", "job_cat_")),
            (t(lang, "emp_g_emp"), counted("employment", "emp_")), (t(lang, "emp_g_cities"), counted("region", "region_"))]
    pays = {}
    for per, key in (("month", "emp_g_pay_month"), ("hour", "emp_g_pay_hour")):
        ps = [j["pay"] for j in jobs if (j.get("pay") or {}).get("per") == per]
        r = _range([p.get("min") or p.get("max") for p in ps] + [p.get("max") for p in ps], lang, per)
        if r:
            rows.append((t(lang, key), r))
            pays[per] = r
    hol = [d["holidays"] for d in det if isinstance(d.get("holidays"), int) and d["holidays"] > 0]
    if hol:
        a, b = min(hol), max(hol)
        rows.append((t(lang, "emp_g_holidays"), t(lang, "emp_g_days", x=a if a == b else f"{a}–{b}")))
    known = [d for d in det if d]
    housing = sum(1 for d in known if d.get("housing") and d["housing"] != "なし")
    if known:
        if housing:  # "0 of 1" says nothing useful; each listing still shows its own details
            rows.append((t(lang, "emp_g_housing"), t(lang, "emp_g_has", m=housing, n=len(known)) if len(known) > 1 else t(lang, "opt_housing")))
        bonus = sum(1 for d in known if d.get("bonus"))
        if bonus:
            rows.append((t(lang, "emp_g_bonus"), t(lang, "emp_g_has", m=bonus, n=len(known)) if len(known) > 1 else t(lang, "opt_bonus")))
    jl = Counter(d["jlpt"] for d in known if d.get("jlpt"))
    if jl:
        rows.append((t(lang, "emp_g_japanese"), " · ".join(f"{k} ({v})" for k, v in sorted(jl.items()))))
    dl = "".join(f"<dt>{esc(k)}</dt><dd>{esc(str(v))}</dd>" for k, v in rows)
    html_ = (f'<section class="box glance"><h2>{esc(t(lang, "emp_glance_h"))}</h2><div class="job"><dl>{dl}</dl></div>'
             f'<p class="note">{esc(t(lang, "emp_g_note"))}</p></section>')
    return html_, pays, (housing, len(known))


def company_faq(c, lang, pays, housing):
    name, n = c["name"], len(c["jobs"])
    date = fmt_date(max(j["checked"] for j in c["jobs"]), lang)
    qa = [(t(lang, "emp_q_foreign", name=name), t(lang, "emp_a_foreign_jlpt" if jlpt_only(c["jobs"]) else "emp_a_foreign", name=name, n=n, date=date))]
    if pays:
        qa.append((t(lang, "emp_q_pay", name=name), t(lang, "emp_a_pay", pay=" / ".join(pays.values()))))
    if housing[1]:
        qa.append((t(lang, "emp_q_housing", name=name), t(lang, "emp_a_housing", m=housing[0], n=housing[1])))
    qa.append((t(lang, "emp_q_apply", name=name), t(lang, "emp_a_apply")))
    html_ = (f'<section class="sect"><h2>{esc(t(lang, "emp_faq_h"))}</h2>'
             + "".join(f'<details class="faq"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in qa) + "</section>")
    ld = {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": UI[lang]["hreflang"],
          "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa]}
    return html_, ld


def company_nearby(c, lang):
    r, cat = c["region"], c["category"]
    near = sorted([x for x in COMPANIES.values() if x is not c and x["region"] == r and x["category"] == cat],
                  key=lambda x: (-len(x["jobs"]), x["name"]))[:8]
    if not near:
        return ""
    city, catn = t(lang, "region_" + r), t(lang, "job_cat_" + cat)
    lis = "".join(f'<li><a href="/{lang}/employers/{x.get("curated") or x["slug"]}/" lang="ja">{esc(x["name"])}</a> '
                  f'<span class="note">({esc(t(lang, "emp_jobs_n", n=len(x["jobs"])))})</span></li>' for x in near)
    more = (f'<p><a href="/{lang}/jobs/{region_slug(r)}/{cat}/">{esc(t(lang, "emp_near_all", city=city, cat=catn))} →</a></p>'
            if cat in citycat_groups(r) else "")
    return f'<section class="sect"><h2>{esc(t(lang, "emp_near_h", city=city, cat=catn))}</h2><ul class="cols">{lis}</ul>{more}</section>'


def build_company(c, lang):
    path = f"/{lang}/employers/{c['slug']}/"
    name = c["name"]
    info = c["info"]
    city = t(lang, "region_" + c["region"])
    cat = t(lang, "job_cat_" + c["category"])
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "employers_h1"), f"/{lang}/employers/"), (name, path)]
    facts = [(t(lang, "emp_hq"), esc(city))]
    if info.get("founded"):
        facts.append((t(lang, "emp_founded"), esc(info["founded"])))
    if info.get("employees"):
        facts.append((t(lang, "emp_size"), esc(f'{info["employees"]:,}')))
    if web_url(info.get("website")) and info.get("site_ok"):
        facts.append((t(lang, "emp_website"), f'<a href="{esc(info["website"])}" target="_blank" rel="noopener nofollow">{esc(info["website"])}</a>'))
    if web_url(info.get("recruit_url")):
        facts.append((t(lang, "emp_recruit"), f'<a href="{esc(info["recruit_url"])}" target="_blank" rel="noopener nofollow">{esc(info["recruit_url"][:70])}</a>'))
    dl = "".join(f"<dt>{esc(k)}</dt><dd>{v}</dd>" for k, v in facts)
    words = [t(lang, "fw_" + w) for w in info.get("site_foreign_words", [])]
    words = list(dict.fromkeys(words))
    hiring = f'<p>{esc(t(lang, "jobs_count", n=len(c["jobs"])))}.</p>'
    kinds = {(j.get("basis") or {}).get("kind") for j in c["jobs"]}
    if kinds - {"hw_text", "hw_jlpt"}:
        hiring += f'<p>{esc(t(lang, "job_tag_welcome"))}.</p>'
    if jlpt_only(c["jobs"]):
        hiring += f'<p>{esc(t(lang, "job_basis_jlpt").rstrip(":： "))}</p>'
    if any((j.get("detail") or {}).get("foreign_text") for j in c["jobs"]):
        hiring += f'<p>{esc(t(lang, "job_foreign_text"))}.</p>'
    if words:
        hiring += f'<p>{esc(t(lang, "emp_site_mentions"))}: <b>{esc(", ".join(words))}</b></p>'
    srcs = f'<li>{esc(t(lang, "job_src_hw"))} <a href="https://www.hellowork.mhlw.go.jp/" target="_blank" rel="noopener nofollow">{esc(t(lang, "source_link"))}</a></li>'
    if any((j.get("basis") or {}).get("kind") not in ("hw_text", "hw_jlpt") for j in c["jobs"]):
        srcs += f'<li>JobsGo <a href="https://www.jobs-go.jp/toyama/jobs/k9" target="_blank" rel="noopener nofollow">{esc(t(lang, "source_link"))}</a></li>'
    if info.get("site_ok") and web_url(info.get("website")):
        srcs += f'<li>{esc(t(lang, "emp_website"))} <a href="{esc(info["website"])}" target="_blank" rel="noopener nofollow">{esc(t(lang, "source_link"))}</a></li>'
    jobs_html = "".join(auto_card(j, lang, opened=len(c["jobs"]) == 1) for j in c["jobs"][:60])
    jlist = ""
    if len(c["jobs"]) >= 3:  # a short list of titles first, so people do not scroll through every card
        jlist = (f'<nav class="joblist" aria-label="{esc(t(lang, "emp_list_h"))}"><ol>'
                 + "".join(f'<li><a href="#job-{esc(j["id"])}" lang="ja">{esc(j["title_ja"])}</a> <span class="note">{esc(job_pay(j, lang))}</span></li>' for j in c["jobs"][:60])
                 + "</ol></nav>")
    about = t(lang, "emp_auto_about_jlpt" if jlpt_only(c["jobs"]) else "emp_auto_about", name=name, cat=cat, city=city)
    glance, pays, housing = company_glance(c, lang)
    faq_html, faq_ld = company_faq(c, lang, pays, housing)
    parts = [
        crumbs_html(crumbs, lang),
        f'<div><span class="tag">{esc(cat)}</span><span class="tag">{esc(city)}</span></div>',
        f'<h1 lang="ja">{esc(name)}</h1>',
        f'<p class="meta">{esc(t(lang, "last_checked"))}: {fmt_date(max(j["checked"] for j in c["jobs"]), lang)}</p>',
        f'<section class="box short"><h2>{esc(t(lang, "emp_about"))}</h2><p>{esc(about)}</p><div class="job"><dl>{dl}</dl></div></section>',
        f'<section class="sect"><h2>{esc(t(lang, "emp_jobs"))}</h2>{jlist}<div class="newslist">{jobs_html}</div></section>',
        glance if len(c["jobs"]) > 1 else "",
        f'<section class="box meaning"><h2>{esc(t(lang, "emp_hiring"))}</h2>{hiring}</section>',
        faq_html,
        company_nearby(c, lang),
        f'<section class="src"><h2>{esc(t(lang, "emp_sources"))}</h2><ul>{srcs}</ul></section>',
        f'<p class="upd">{esc(t(lang, "emp_disclaimer"))}</p>',
        f'<div class="rule" style="margin-top:20px"><p>{esc(t(lang, "jobs_note"))}</p></div>',
    ]
    parts.append(employer_cta(name, c["category"], lang, path))
    body = band("\n".join(parts), narrow=True)
    ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "Organization", "name": name,
          **({"url": info["website"]} if web_url(info.get("website")) and info.get("site_ok") else {}),
          **({"foundingDate": str(info["founded"])} if info.get("founded") else {}),
          **({"numberOfEmployees": {"@type": "QuantitativeValue", "value": info["employees"]}} if info.get("employees") else {}),
          "address": {"@type": "PostalAddress", "addressRegion": "Toyama", "addressCountry": "JP", "addressLocality": t("en", "region_" + c["region"])}}, faq_ld]
    names = short_job_names(c["jobs"])
    title = t(lang, "emp_page_title_jlpt" if jlpt_only(c["jobs"]) else "emp_page_title", name=name, city=city, jobs="・".join(names) if names else cat)
    desc = about + " " + t(lang, "emp_page_desc", n=len(c["jobs"]), jobs="、".join(short_job_names(c["jobs"], 5)) or cat)
    page(lang, path, title, desc, body, section="jobs",
         alternates=alts(lambda l: f"/{l}/employers/{c['slug']}/"), hreflang={lang: path}, jsonld=ld, lastmod=max(job_changed(j) for j in c["jobs"]),
         noindex=lang != "ja")  # 640 pages a language with the same facts: only Japanese stays in search (6 of 29 clicks came from the other four, 2026-12-26)


def city_jobs_href(lang, region):
    """City listing pages exist only while that town has open jobs."""
    if region and all_jobs_in(region):
        return f"/{lang}/jobs/{region_slug(region)}/"
    return f"/{lang}/jobs/search/"


def employer_href(lang, employer_ja):
    slug = company_slug(employer_ja)
    live = COMPANIES.get(norm_name(employer_ja))
    if live:
        return f"/{lang}/employers/{live.get('curated') or live['slug']}/"
    for e in EMPLOYERS:
        name = e["name"].get("ja") if isinstance(e.get("name"), dict) else e.get("name")
        if norm_name(name) == norm_name(employer_ja):
            return f"/{lang}/employers/{e['slug']}/"
    if slug in (ARCHIVE.get("companies") or {}):
        return f"/{lang}/employers/{slug}/"
    return f"/{lang}/employers/"


def closed_notice_links(lang, region):
    city = t(lang, "region_" + region) if region else ""
    city_href = city_jobs_href(lang, region)
    city_label = t(lang, "emp_see_city", city=city) if city else t(lang, "nav_jobs")
    return (f'<div class="btns"><a class="btn sm" href="{city_href}">{esc(city_label)}</a>'
            f'<a class="btn sm ghost" href="/{lang}/jobs/search/">{esc(t(lang, "emp_see_search"))}</a>'
            f'<a class="btn sm ghost" href="/{lang}/employers/">{esc(t(lang, "emp_see_employers"))}</a></div>')


def build_closed_job_page(j, lang):
    """Ended listing: keep the old URL, say it has ended, and point to live jobs. No JobPosting."""
    city = t(lang, "region_" + j["region"])
    path = job_path(j, lang)
    h1 = j.get("title_ja") or t(lang, "job_closed_h")
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_jobs"), f"/{lang}/jobs/"),
              (t(lang, "jobs_city_h1", city=city), city_jobs_href(lang, j["region"])), (h1, path)]
    title = t(lang, "job_closed_title", job=(j.get("title_ja") or "")[:40], emp=j["employer_ja"][:30], city=city)
    desc = t(lang, "job_closed_desc", city=city)
    emp = employer_href(lang, j["employer_ja"])
    body = band(crumbs_html(crumbs, lang)
                + (f'<h1 lang="ja">{esc(h1)}</h1>' if lang == "ja" else f'<h1>{esc(h1)}</h1>')
                + f'<p class="lead">{esc(t(lang, "job_closed_h"))}</p>'
                + f'<p>{esc(t(lang, "job_closed_lead"))}</p>'
                + f'<p><a href="{emp}" lang="ja">{esc(j["employer_ja"])}</a> · {esc(city)}</p>'
                + closed_notice_links(lang, j["region"]), narrow=True)
    body += "\n" + band(f'<div class="rule"><p><b>{esc(t(lang, "jobs_note_h"))}</b> {esc(t(lang, "jobs_note"))}</p></div>', narrow=True)
    page(lang, path, title, desc, body, section="jobs", alternates={l: job_path(j, l) for l in JOB_PAGE_LANGS},
         xdefault=job_path(j, "en"), jsonld=[crumbs_ld(crumbs)], slim=True,
         lastmod=j.get("closed") or j.get("checked") or SITE["updated"], sitemap=False,
         extra='<meta name="robots" content="noindex">')


def closed_companies():
    """Company pages whose listings have all ended. Hand-written employer profiles stay on their own URLs."""
    live = {c["slug"] for c in COMPANIES.values()}
    curated_names = set()
    for e in EMPLOYERS:
        name = e["name"].get("ja") if isinstance(e.get("name"), dict) else e.get("name")
        curated_names.add(norm_name(name))
    out = []
    ended_by_name = {}
    for j in (ARCHIVE.get("jobs") or {}).values():
        ended_by_name.setdefault(norm_name(j.get("employer_ja") or ""), []).append(j)
    for slug, rec in (ARCHIVE.get("companies") or {}).items():
        if slug in live or not rec.get("name") or norm_name(rec["name"]) in curated_names:
            continue
        if COMPANIES.get(norm_name(rec["name"])):
            continue
        ended = ended_by_name.get(norm_name(rec["name"]), [])
        out.append({**rec, "slug": slug, "jobs": [], "jlpt_only": jlpt_only(ended)})
    return out


def build_company_closed(c, lang):
    path = f"/{lang}/employers/{c['slug']}/"
    name = c["name"]
    info = {**(COMPANY_INFO.get(name) or {}), **(c.get("info") or {})}
    if info.get("site_url"):
        info["website"] = info["site_url"]
    region = c.get("region") if c.get("region") in REGION_ORDER else "toyama_city"
    category = c.get("category") or "other"
    city = t(lang, "region_" + region)
    cat = t(lang, "job_cat_" + category)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "employers_h1"), f"/{lang}/employers/"), (name, path)]
    facts = [(t(lang, "emp_hq"), esc(city))]
    if info.get("founded"):
        facts.append((t(lang, "emp_founded"), esc(info["founded"])))
    if info.get("employees"):
        facts.append((t(lang, "emp_size"), esc(f'{info["employees"]:,}' if isinstance(info["employees"], int) else info["employees"])))
    if web_url(info.get("website")) and info.get("site_ok"):
        facts.append((t(lang, "emp_website"), f'<a href="{esc(info["website"])}" target="_blank" rel="noopener nofollow">{esc(info["website"])}</a>'))
    dl = "".join(f"<dt>{esc(k)}</dt><dd>{v}</dd>" for k, v in facts)
    about = t(lang, "emp_auto_about_jlpt" if c.get("jlpt_only") else "emp_auto_about", name=name, cat=cat, city=city)
    last = c.get("last_seen") or SITE["updated"]
    parts = [
        crumbs_html(crumbs, lang),
        f'<div><span class="tag">{esc(cat)}</span><span class="tag">{esc(city)}</span></div>',
        f'<h1 lang="ja">{esc(name)}</h1>',
        f'<p class="meta">{esc(t(lang, "last_checked"))}: {fmt_date(last, lang)}</p>',
        f'<section class="box short"><h2>{esc(t(lang, "emp_about"))}</h2><p>{esc(about)}</p><div class="job"><dl>{dl}</dl></div></section>',
        f'<section class="box meaning"><h2>{esc(t(lang, "emp_hiring"))}</h2><p>{esc(t(lang, "emp_closed_lead"))}</p>'
        f'{closed_notice_links(lang, region)}</section>',
        f'<p class="upd">{esc(t(lang, "emp_disclaimer"))}</p>',
        f'<div class="rule" style="margin-top:20px"><p>{esc(t(lang, "jobs_note"))}</p></div>',
        employer_cta(name),
    ]
    body = band("\n".join(parts), narrow=True)
    ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "Organization", "name": name,
          **({"url": info["website"]} if web_url(info.get("website")) and info.get("site_ok") else {}),
          "address": {"@type": "PostalAddress", "addressRegion": "Toyama", "addressCountry": "JP",
                      "addressLocality": t("en", "region_" + region)}}]
    page(lang, path, t(lang, "emp_page_title_closed", name=name, city=city),
         t(lang, "emp_page_desc_closed", name=name, city=city), body, section="jobs",
         alternates=alts(lambda l: f"/{l}/employers/{c['slug']}/"), hreflang={lang: path}, jsonld=ld, lastmod=last, noindex=True)  # nothing to apply for: kept for people with the link (2026-12-26)


def build_students(lang):
    path = f"/{lang}/students/"
    cards, faq = [], []
    for c in t(lang, "students_cards"):
        if c.get("until") and TODAY_JST > datetime.date.fromisoformat(c["until"]):
            continue
        lst = "".join(f"<li>{inline(x)}</li>" for x in c.get("items", []))
        lst = f"<ol>{lst}</ol>" if lst else ""
        p = f"<p>{inline(c['text'])}</p>" if c.get("text") else ""
        note = f'<p class="note">{esc(c["note"])}</p>' if c.get("note") else ""
        link = f'<a href="/{lang}/{c["link"]}/">{esc(c["link_text"])}</a>' if c.get("link") else ""
        cards.append(f'<div class="card"><h2>{esc(c["h"])}</h2>{p}{lst}{note}{link}</div>')
        faq.append({"@type": "Question", "name": c["h"], "acceptedAnswer": {"@type": "Answer", "text": " ".join(
            [plain(c.get("text", ""))] + [plain(x) for x in c.get("items", [])] + [c.get("note", "")]).strip()}})
    body = band(f'<h1>{esc(t(lang, "students_h1"))}</h1>\n<p class="lead">{esc(t(lang, "students_lead"))}</p>'
                f'<div class="btns"><a class="btn" href="#companies">{esc(hirelist.TEXT[lang]["h"])} ↓</a></div>')
    body += "\n" + band("\n".join(cards), top0=True).replace('class="wrap"', 'class="wrap grid"', 1)
    body += "\n" + band(hirelist.section(globals(), lang), narrow=True)
    x = hirelist.TEXT[lang]
    faq.append({"@type": "Question", "name": x["h"], "acceptedAnswer": {"@type": "Answer", "text": x["lead"]}})
    body += "\n" + band(f'<div class="rule"><p>{esc(t(lang, "students_rule"))}</p></div>'
                         f'<div class="btns"><a class="btn" href="/{lang}/jobs/search/?emp=part_time">{esc(t(lang, "students_jobs_btn"))}</a>'
                         f'<a class="btn ghost" href="/{lang}/guides/changing-jobs/">{esc(t(lang, "visa_check_link"))}</a></div>')
    body += "\n" + band(share_block(lang, path, t(lang, "students_h1"), kind="page"), narrow=True)
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (t(lang, "nav_students"), path)]
    ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": UI[lang]["hreflang"], "mainEntity": faq}]
    page(lang, path, t(lang, "students_h1"), t(lang, "students_desc"), body, section="students",
         alternates=alts(lambda l: f"/{l}/students/"), jsonld=ld, slim=False, og_image=og_for(lang, "students"))


def build_ja_page(name, section):
    meta, sec = read_doc(C / "pages-ja" / f"{name}.html")
    path = f"/{name}/"
    body = sec["body"]
    crumbs = [("ホーム", "/ja/"), (meta["crumb"], path)]
    ld = [crumbs_ld(crumbs)]
    qa = faq_pairs_from_html(body)
    if qa:
        ld.append(faq_ld(qa))
    if name in ("about", "business", "partners"):
        ld.append({"@context": "https://schema.org", **org_ld()})
    if name == "business":
        ld.append(business_webpage_ld(meta))
        ld.append(business_service_ld())
    if name == "partners":
        ld.append(partners_webpage_ld(meta))
    body = body.replace("<!--CRUMBS-->", crumbs_html(crumbs, "ja"))
    body = re.sub(r"<!--AI:([a-z-]+)-->", lambda m: ai_photo(m[1]), body).replace("<!--AINOTE-->", ai_note("ja"))
    if "<!--COLUMNS-->" in body:
        body = body.replace("<!--COLUMNS-->", biz_column_groups_html(compact=True) if BIZ_COLUMNS else "")
    if "<!--STATS-->" in body:  # numbers that update every day
        n_jobs, n_comp = len(JOBS) + len(AUTO_JOBS), len(COMPANIES)
        stats = (f'<div class="stats"><div><b>{n_jobs:,}</b><span>掲載中の求人</span></div><div><b>{n_comp:,}</b><span>掲載企業</span></div>'
                 f'<div><b>6</b><span>言語（ミャンマー語は入口ページ）</span></div><div><b>{len(GUIDES)}</b><span>生活・仕事のガイド</span></div></div>'
                 f'<p class="note">{TODAY_JST.month}月{TODAY_JST.day}日現在。富山県内の外国籍の方のための求人情報を毎朝更新しています。</p>')
        body = body.replace("<!--STATS-->", stats)
    if name in ("about", "partners"):
        body += "\n" + band(share_block("ja", path, meta["title"], kind="page"), narrow=True)
    elif name == "business":
        body += "\n" + band(share_block("ja", path, meta["title"], kind="biz"), narrow=True)
    page("ja", path, meta["title"], meta["description"], body, section=section, ja_only=True, jsonld=ld, slim=False,
         alternates={"ja": path}, og_image=og_for("ja", name) if name in ("partners", "business", "about", "poster", "yado-app") else None)


BIZ_TOPICS = (
    ("hire", "採用前・求人準備", "求人票、届出、在留カード、在留期間の更新、留学生の時間など", "column_topic_hire"),
    ("onboard", "受け入れ準備", "住まい、社宅・賃貸の手配、市役所、銀行、生活の立ち上げ", "column_topic_onboard"),
    ("retain", "定着・現場の多言語化", "入社初月、残業、やさしい日本語、安全の伝え方、年末調整・社会保険、労災・防災、退職・帰国の手続き", "column_topic_retain"),
    ("pr", "店舗・サービスのPR", "多言語メニュー、店頭案内、広告・特典の掲載、紹介キット、配布用カード", "column_topic_pr"),
)


def html_visible(s):
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def faq_pairs_from_html(body):
    """Visible Q&A from details/summary or question headings, for FAQPage JSON-LD."""
    pairs = []
    for q, a in re.findall(r"<details><summary>(.+?)</summary><div>(.+?)</div></details>", body, re.S):
        q, a = html_visible(q), html_visible(a)
        if q and a:
            pairs.append((q, a))
    if pairs:
        return pairs
    for q, a in re.findall(r"<h2>(.+?)</h2>(.*?)(?=<h2>|$)", body, re.S):
        q = html_visible(q)
        text = html_visible(a)
        if q.endswith(("?", "？")) and text:
            pairs.append((q, text))
    return pairs


def faq_ld(pairs, lang="ja"):
    return {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": lang,
            "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in pairs]}


def business_webpage_ld(meta):
    return {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": meta["title"],
        "description": meta["description"],
        "url": BASE + "/business/",
        "inLanguage": "ja",
        "isPartOf": {"@type": "WebSite", "name": SITE["name"], "url": BASE + "/"},
        "about": {"@id": BASE + "/#org"},
        "publisher": {"@id": BASE + "/#org"},
    }


def partners_webpage_ld(meta):
    return {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": meta["title"],
        "description": meta["description"],
        "url": BASE + "/partners/",
        "inLanguage": "ja",
        "isPartOf": {"@type": "WebSite", "name": SITE["name"], "url": BASE + "/"},
        "about": {"@id": BASE + "/#org"},
        "publisher": {"@id": BASE + "/#org"},
    }


def business_service_ld():
    """Employer services already shown on /business/. Prices stay tax-exclusive; no placement or dispatch."""
    offers = [
        ("お試しプラン", "30000", "今の求人を、英語とやさしい日本語の求人ページに作り直し、Live & Work Toyamaに掲載します。税抜。"),
        ("採用診断", "50000", "今の求人1件、採用ページ、面接、受け入れ準備を確認し、直す点を報告書にまとめます。1回。税抜。"),
        ("採用コンサルティング", "60000", "月額。3か月から。月2回の打ち合わせとメール相談で、募集条件・求人・面接・受け入れを見直します。候補者の紹介や応募の勧誘は行いません。税抜。"),
        ("求人の有料掲載（PR）", "10000", "1求人あたり月額。5言語でまとめ、PRと表示して掲載します。税抜。"),
        ("採用スタートパック", None, "初期100,000円（税抜）、月30,000円（税抜）。多言語の求人ページ、SNS広告の設定と運用、月1回の報告。"),
        ("留学生アルバイト採用プラン", None, "初期30,000円（税抜）、月15,000円（税抜）。魚津・黒部・滑川周辺向け。"),
        ("受け入れ準備セット", None, "50,000円〜（税抜）。多言語の生活ガイド、就業規則等の多言語版、職場の掲示物。"),
        ("通訳（対面）", "10000", "1時間あたり。2時間から。税抜。応募者の推薦や合否の判断はしません。"),
        ("通訳（オンライン）", "5000", "30分あたり。税抜。"),
    ]
    offer_ld = []
    for name, price, desc in offers:
        item = {"@type": "Offer", "name": name, "description": desc, "priceCurrency": "JPY",
                "availability": "https://schema.org/InStock", "url": BASE + "/business/#business-plans"}
        if price:
            item["price"] = price
        offer_ld.append(item)
    return {
        "@context": "https://schema.org",
        "@type": "Service",
        "name": "富山の外国人採用支援",
        "serviceType": "採用コンサルティング、採用診断、多言語の求人ページ制作、SNS広告、求人掲載、面接通訳、受け入れ資料づくり",
        "description": "英語・やさしい日本語・ベトナム語・インドネシア語の求人ページ制作、SNS広告、面接通訳、受け入れ準備。応募は企業に直接届きます。料金は税抜です。",
        "url": BASE + "/business/",
        "provider": {"@id": BASE + "/#org"},
        "areaServed": {"@type": "AdministrativeArea", "name": "富山県"},
        "availableLanguage": ["ja", "en", "vi", "id"],
        "offers": offer_ld,
    }


def biz_column_groups_html(compact=False):
    """Group employer columns by hiring stage, with a PR path that is not a column article."""
    chips = "".join(
        f'<a class="chip" href="#topic-{key}" data-cta="{cta}">{esc(label)}</a>'
        for key, label, _lead, cta in BIZ_TOPICS
    )
    blocks = []
    for key, label, lead, cta in BIZ_TOPICS:
        grouped = [(m, p) for m, p in BIZ_COLUMNS if m.get("topic") == key]
        article_links = ""
        if grouped:
            if compact:
                article_links = '<ul class="links">' + "".join(
                    f'<li><a href="{p}" data-cta="column_topic_article">{esc(m["title"])}</a></li>' for m, p in grouped
                ) + "</ul>"
            else:
                article_links = '<ul class="links">' + "".join(
                    f'<li><a href="{p}" data-cta="column_topic_article">{esc(m["title"])}</a>'
                    f'<br><span class="note">{esc(m.get("date", ""))}　{esc(m["description"])}</span></li>'
                    for m, p in grouped
                ) + "</ul>"
        pr_links = ""
        if key == "pr":
            pr_links = (
                '<ul class="links">'
                '<li><a href="/business/#ads-perks" data-cta="column_topic_pr_ads">広告・特典の掲載案内</a></li>'
                '<li><a href="/ja/perks/" data-cta="column_topic_pr_perks">割引・特典のページ</a></li>'
                '<li><a href="/partners/" data-cta="column_topic_pr_partners">紹介・リンク設置キットと配布用カード</a></li>'
                '<li><a href="/business/?contact=ads#contact-biz" data-cta="column_topic_pr_contact">広告・特典の掲載フォームを開く</a></li>'
                "</ul>"
            )
        links = article_links + pr_links
        if not links:
            links = '<p class="note">この課題のコラムは準備中です。</p>'
        heading = "h3" if compact else "h2"
        blocks.append(
            f'<section class="col-topic" id="topic-{key}" aria-labelledby="h-topic-{key}">'
            f'<{heading} id="h-topic-{key}">{esc(label)}</{heading}>'
            f'<p class="note">{esc(lead)}</p>{links}</section>'
        )
    title = "h2" if compact else "h2"
    intro = (
        f'<{title} id="biz-columns">企業向けコラム</{title}>'
        '<p>採用担当者・現場責任者の方が、今の課題から記事と無料ヒアリングへ進めるように分けています。</p>'
        if compact else
        '<h1>企業向けコラム：富山の外国人採用</h1>'
        '<p class="lead">富山で外国人スタッフを採用・受け入れる企業さま向けに、手続き・制度・受け入れのコツを公的機関の情報をもとにまとめています。課題から記事を選べます。</p>'
    )
    more = (
        '<p><a href="/business/column/" data-cta="column_index">コラムの一覧を見る</a></p>'
        if compact else
        '<p>外国人スタッフへの案内には、<a href="/partners/" data-cta="column_index_partners">紹介・リンク設置キットと配布用カード</a>も使えます。</p>'
    )
    cta = (
        ""
        if compact else
        '<div class="btns"><a class="btn warm" data-cta="column_biz" href="/business/?contact=hiring#contact-biz">無料ヒアリングを申し込む</a>'
        '<a class="btn ghost" data-cta="column_job" href="/business/?contact=job#contact-biz">求人掲載を相談する</a>'
        '<a class="btn ghost" data-cta="column_plans" href="/business/#business-plans-title">プランと料金を見る</a>'
        '<a class="btn ghost" data-cta="column_prep" href="/business/#plan-prep">受け入れ準備セットを見る</a>'
        '<a class="btn ghost" data-cta="column_partners" href="/partners/">紹介キットを見る</a></div>'
    )
    nav = f'<nav class="chips col-topic-nav" aria-label="課題から探す">{chips}</nav>'
    wrap = f'<div class="col-topics">{"".join(blocks)}</div>'
    extra = (
        '<div class="btns"><a class="btn warm" data-cta="biz_columns_hearing" href="#contact-biz">無料ヒアリングを申し込む</a>'
        '<a class="btn ghost" data-cta="biz_columns_job" href="/business/?contact=job#contact-biz">求人掲載を相談する</a></div>'
        if compact else ""
    )
    return intro + nav + wrap + more + extra + cta


def build_business_column():
    """Japanese-only articles for employers: content/business-column/<slug>.html -> /business/column/<slug>/"""
    d = C / "business-column"
    docs = []
    for f in sorted(d.glob("*.html"), reverse=True) if d.exists() else []:
        meta, sec = read_doc(f)
        docs.append((meta, sec, f"/business/column/{f.stem}/"))
    items = [(meta, path) for meta, _sec, path in docs]
    for meta, sec, path in docs:
        crumbs = [("ホーム", "/ja/"), ("企業のみなさまへ", "/business/"), ("企業向けコラム", "/business/column/"), (meta["title"], path)]
        col_html, toc = readable.column(sec["body"])
        others = [f'<li><a href="{p}">{esc(m["title"])}</a></li>'
                  for m, p in sorted(items, key=lambda x: x[0].get("topic") != meta.get("topic")) if p != path]
        related = (
            '<nav class="card" aria-labelledby="h-col-related" style="margin-top:28px">'
            '<h2 id="h-col-related">関連ページ</h2>'
            '<ul class="links">'
            '<li><a href="/business/" data-cta="column_related_biz">企業のみなさまへ（無料ヒアリング・料金）</a></li>'
            '<li><a href="/business/#plan-prep" data-cta="column_related_prep">受け入れ準備セット（料金）</a></li>'
            '<li><a href="/partners/" data-cta="column_related_partners">学校・自治体・支援団体向けの紹介・リンク設置キット</a></li>'
            '<li><a href="/cards/lwt-card-business-ja.pdf" download data-dl="card_business" data-cta="column_related_card">企業向け連絡先カード（PDF）</a></li>'
            '</ul><details><summary>社員に案内できる生活ガイド</summary><div><ul class="links">'
            '<li><a href="/ja/guides/first-steps-in-toyama/" data-cta="column_related_city">富山に引っ越したら最初にやること</a></li>'
            '<li><a href="/ja/guides/renting-an-apartment/" data-cta="column_related_housing">富山で部屋を借りるには？</a></li>'
            '<li><a href="/ja/guides/bank-account/" data-cta="column_related_bank">銀行口座の作り方</a></li>'
            '<li><a href="/ja/guides/rights-at-work/">職場のルール（働く人向けガイド）</a></li>'
            '<li><a href="/ja/guides/pay-slip/">給与明細の読み方</a></li>'
            '<li><a href="/ja/help/" data-cta="column_related_help">困ったとき（病気・仕事・住まいなど）</a></li>'
            '<li><a href="/ja/help/housing/">住まいで困ったとき</a></li>'
            '<li><a href="/ja/students/">留学生のアルバイトのルール</a></li>'
            '</ul></div></details>'
            + (f'<h3>ほかの企業向けコラム</h3><ul class="links">{"".join(others[:4])}</ul>'
               f'<details><summary>コラムをもっと見る</summary><div><ul class="links">{"".join(others[4:])}</ul></div></details>' if others else "")
            + '</nav>'
        )
        cta = ('<aside class="card" style="margin-top:28px"><h2>外国人採用の最初の一歩を、富山でお手伝いします</h2>'
               '<p>採用診断・採用コンサルティング、多言語の求人ページ制作、外国人に届くSNS広告、面接通訳、受け入れ資料づくり。応募は貴社に直接届きます。まずは無料ヒアリング（30分）でご状況をお聞かせください。</p>'
               '<div class="btns"><a class="btn warm" data-cta="column_biz" href="/business/?contact=hiring#contact-biz">無料ヒアリングを申し込む</a>'
               '<a class="btn ghost" data-cta="column_plans" href="/business/#business-plans-title">プランと料金を見る</a>'
               '<a class="btn ghost" data-cta="column_prep" href="/business/#plan-prep">受け入れ準備セットを見る</a>'
               '<a class="btn ghost" data-cta="column_partners" href="/partners/">紹介キットと配布用カードを見る</a>'
               '<a class="btn ghost" data-cta="column_card" href="/cards/lwt-card-business-ja.pdf" download data-dl="card_business">連絡先カードを保存する</a></div></aside>')
        shown = meta.get("updated") or meta.get("date", "")
        date_label = "更新" if meta.get("updated") else "公開"
        body = band(crumbs_html(crumbs, "ja") + f'<p class="meta">{esc(shown)} {date_label} ・ 企業向けコラム</p>'
                    + f'<h1>{esc(meta["title"])}</h1>\n<p class="lead">{esc(meta["description"])}</p>\n'
                    + contents_html(toc, "ja", open_max=8) + col_html + related + cta
                    + share_block("ja", path, meta["title"], kind="biz"), narrow=True)
        ld = [crumbs_ld(crumbs), {"@context": "https://schema.org", "@type": "Article", "inLanguage": "ja",
              "headline": meta["title"], "description": meta["description"], "datePublished": meta.get("date"),
              "dateModified": meta.get("updated", meta.get("date")), "mainEntityOfPage": BASE + path,
              "author": {"@type": "Organization", "name": SITE["name"]}, "publisher": {"@type": "Organization", "name": SITE["name"]}}]
        faq = faq_pairs_from_html(sec["body"])
        if faq:
            ld.append(faq_ld(faq))
        page("ja", path, meta["title"], meta["description"], body, section="business", ja_only=True, jsonld=ld,
             slim=True, alternates={"ja": path}, lastmod=meta.get("updated", meta.get("date")), og_type="article",
             og_image=og_for("ja", "column-" + Path(path.rstrip("/")).name) or og_for("ja", "column"))
    global BIZ_COLUMNS
    BIZ_COLUMNS = items
    if not items:
        return
    crumbs = [("ホーム", "/ja/"), ("企業のみなさまへ", "/business/"), ("企業向けコラム", "/business/column/")]
    body = band(crumbs_html(crumbs, "ja") + biz_column_groups_html(compact=False)
                + share_block("ja", "/business/column/", "企業向けコラム", kind="biz"), narrow=True)
    item_list = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "@id": BASE + "/business/column/#list",
        "name": "企業向けコラム一覧",
        "numberOfItems": len(items),
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": BASE + path, "name": meta["title"]}
            for i, (meta, path) in enumerate(items)
        ],
    }
    collection = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "企業向けコラム：富山の外国人採用",
        "description": "富山で外国人スタッフを採用する企業さま向けのコラム。求人票、届出、在留カードの確認、在留期間の更新、生活の立ち上げ、社宅・住まいの手配、定着フォロー、年末調整・社会保険、労災・防災、退職・帰国の手続き、現場のやさしい日本語、店舗の多言語案内などを課題別に案内します。",
        "url": BASE + "/business/column/",
        "inLanguage": "ja",
        "isPartOf": {"@type": "WebSite", "name": SITE["name"], "url": BASE + "/"},
        "mainEntity": {"@id": BASE + "/business/column/#list"},
        "hasPart": [
            {"@type": "Article", "headline": meta["title"], "url": BASE + path, "datePublished": meta.get("date")}
            for meta, path in items
        ],
    }
    page("ja", "/business/column/", "企業向けコラム：富山の外国人採用", "富山で外国人スタッフを採用する企業さま向けのコラム。求人票、届出、在留カードの確認、在留期間の更新、生活の立ち上げ、社宅・住まいの手配、定着フォロー、年末調整・社会保険、労災・防災、退職・帰国の手続き、現場のやさしい日本語、店舗の多言語案内などを課題別に案内します。",
         body, section="business", ja_only=True, jsonld=[crumbs_ld(crumbs), collection, item_list], slim=True, alternates={"ja": "/business/column/"},
         og_image=og_for("ja", "column"))


BIZ_COLUMNS = []


def build_root():
    links = "".join(
        f'<li><a class="btn{" ghost" if l != "en" else ""}" href="/{l}/" lang="{UI[l]["html_lang"]}" hreflang="{UI[l]["hreflang"]}" data-lang="{l}">{esc(UI[l]["lang_name"])}</a></li>'
        for l in LANGS
    )
    redirect = (
        "<script>(function(){var L=" + json.dumps(LANGS) + ",l=null;try{l=localStorage.getItem('lwt-lang')}catch(e){}"
        "if(L.indexOf(l)<0){l='en';var n=navigator.languages||[navigator.language||''];"
        "for(var i=0;i<n.length;i++){var c=String(n[i]).toLowerCase().slice(0,2);"
        "if(c==='en'){l='en';break}if(c==='ja'){l='ja';break}if(c==='vi'){l='vi';break}if(c==='id'||c==='ms'){l='id';break}}}"
        "try{sessionStorage.setItem('lwt-ref',JSON.stringify({r:document.referrer,t:Date.now()}))}catch(e){}"
        "location.replace('/'+l+'/'+location.search+location.hash);})();</script>"
    )
    alternates = {**alts(lambda l: f"/{l}/"), "my": "/my/"}
    doc = head("en", f'{SITE["name"]} | Jobs and daily life in Toyama', t("en", "home_desc"), "/", alternates,
               og_image=og_for("en", "home"), jsonld=[{"@context": "https://schema.org", **org_ld()}], xdefault="/", extra=redirect,
               analytics=False)  # "/" only redirects; counting it too made every visit two page views
    doc += "<body>\n" + header("en", "home", alternates) + scene("en") + "\n"
    doc += '<main id="main" tabindex="-1">' + band(
        '<h1>Live and work in Toyama</h1><p class="lead">Choose your language. / ことばを えらんで ください。 / 言語を選んでください。 / Chọn ngôn ngữ. / Pilih bahasa.</p>'
        f'<ul class="langs">{links}</ul>'
    ) + "</main>\n" + footer("en")
    doc += f'<script src="/assets/site.js?v={JS_V}" defer></script>\n</body>\n</html>\n'
    write("/", doc)
    PAGES.append({"path": "/", "alternates": alternates, "lastmod": SITE["updated"], "xdefault": "/"})


def build_short():
    """/list/, /pay/, /calc/: easy to type after a video; they open the page in the reader's language (tools/hirelist.py)."""
    for word, (to, anchor) in hirelist.SHORT.items():
        q = f"?utm_source=video&utm_medium=social&utm_campaign={word}" + (f"#{anchor}" if anchor else "")
        links = "".join(f'<li><a href="/{l}/{to}{q}" lang="{UI[l]["html_lang"]}">{esc(UI[l]["lang_name"])}</a></li>' for l in LANGS)
        write(f"/{word}/", '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
              f'<meta name="robots" content="noindex"><title>Live &amp; Work Toyama</title><meta name="description" content="This short address opens the page from our video in your language."><link rel="canonical" href="{BASE}/en/{to}">'
              "<script>(function(){var L=" + json.dumps(LANGS) + ",l=null;try{l=localStorage.getItem('lwt-lang')}catch(e){}"
              "if(L.indexOf(l)<0){l='en';var n=navigator.languages||[navigator.language||''];"
              "for(var i=0;i<n.length;i++){var c=String(n[i]).toLowerCase().slice(0,2);if(c==='ms')c='id';if(L.indexOf(c)>=0){l=c;break}}}"
              f"location.replace('/'+l+'/{to}{q}');}})();</script></head>"
              f'<body><h1>Live &amp; Work Toyama</h1><ul>{links}</ul></body></html>\n')


def build_myanmar():
    """Burmese entry page (/my/): one page of life- and work-critical info. Not a full site language."""
    path = "/my/"
    body = (C / "pages-my" / "index.html").read_text(encoding="utf-8")
    follow = follow_links_my()
    share = share_block_my()
    if "<!--FOLLOW-->" in body:
        body = body.replace("<!--FOLLOW-->", follow)
    elif follow:
        body = body.replace('<div class="src">', follow + '\n<div class="src">', 1)
    if "<!--SHARE-->" in body:
        body = body.replace("<!--SHARE-->", share)
    elif share:
        body = body.replace('<div class="src">', share + '\n<div class="src">', 1)
    title = "မြန်မာဘာသာ အရေးကြီးအချက်များ (Myanmar) | " + SITE["name"]
    desc = "တိုယာမတွင် နေထိုင်၊ အလုပ်လုပ်သူများအတွက် မြန်မာဘာသာ အချက်အလက်။ အရေးပေါ် 119/110၊ မြန်မာဘာသာ တိုင်ပင်ဖုန်း၊ အလုပ်ပြောင်းစည်းမျဉ်း၊ ဆောင်းရာသီ ဘေးကင်းရေး။"
    crumbs = [("Home", "/en/"), ("မြန်မာ", path)]
    jsonld = [{"@context": "https://schema.org", **org_ld()}, crumbs_ld(crumbs)]
    doc = head("en", title, desc, path, {**alts(lambda l: f"/{l}/"), "my": path}, jsonld=jsonld, xdefault="/",
               og_image=og_for("my", "home") or og_for("ja", "home"),
               og_title="မြန်မာဘာသာ အရေးကြီးအချက်များ (Myanmar)", og_desc=desc)
    doc = doc.replace('<html lang="en">', '<html lang="my">', 1)
    doc = doc.replace('content="en_US"', 'content="my_MM"', 1)
    doc = doc.replace("</head>", '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Myanmar:wght@400;700&display=swap" rel="stylesheet">\n</head>')
    hdr = header("en", None, {})
    # The header is the English one; show Burmese as the current language so the page doesn't look like the English site.
    hdr = (hdr.replace(' aria-current="true">English</a>', '>English</a>', 1)
              .replace('aria-label="EN – Language: English"', 'aria-label="မြန်မာ – Language: Burmese"', 1)
              .replace('<span class="full">English</span><span class="short">EN</span>',
                       '<span class="full" lang="my">မြန်မာ</span><span class="short" lang="my">မြန်မာ</span>', 1)
              .replace('data-cta="lang_my_menu">', 'aria-current="true">', 1))
    doc += "<body>\n" + hdr + scene("en", slim=True) + "\n"
    doc += f'<main id="main" tabindex="-1">\n{body}\n</main>\n\n' + footer("my")
    doc += f'<script src="/assets/site.js?v={JS_V}" defer></script>\n</body>\n</html>\n'
    write(path, doc)
    PAGES.append({"path": path, "alternates": {**alts(lambda l: f"/{l}/"), "my": path}, "lastmod": SITE["updated"], "xdefault": "/"})


def build_404():
    routes = "".join(
        f'<section class="card" lang="{UI[lang]["html_lang"]}" data-error-lang="{lang}">'
        f'<h2>{esc(t(lang, "not_found"))}</h2><div class="btns">'
        f'<a class="btn sm" href="/{lang}/search/">{esc(t(lang, "content_search"))}</a>'
        f'<a class="btn sm ghost" href="/{lang}/">{esc(t(lang, "nav_home"))}</a>'
        '</div></section>'
        for lang in LANGS
    )
    doc = head("en", f"404 | {SITE['name']}", "Page not found.", "/404.html", {"en": "/404.html"},
               og_image=og_for("en", "home"))
    doc = doc.replace("</head>", '<meta name="robots" content="noindex">\n</head>')
    doc += "<body>\n" + header("en", None, {}) + scene("en", slim=True)
    recovery = f'<h1>404</h1><div class="grid" data-error-languages>{routes}</div>'
    doc += '<main id="main" tabindex="-1">' + band(recovery) + "</main>\n" + footer("en")
    doc += f'<script src="/assets/site.js?v={JS_V}" defer></script>\n</body>\n</html>\n'
    (OUT / "404.html").write_text(doc, encoding="utf-8")


def build_feeds():
    """RSS 2.0 feed of news per language (no sign-up, no personal data)."""
    from email.utils import format_datetime
    for lang in LANGS:
        items = []
        for n in NEWS[:30]:
            if lang not in n["lang"]:
                continue
            d = n["lang"][lang]
            url = f"{BASE}/{lang}/news/{n['slug']}/"
            dt = datetime.datetime.fromisoformat(n["date"] + "T09:00:00+09:00")
            items.append(f"<item><title>{esc(d['title'])}</title><link>{url}</link><guid>{url}</guid>"
                         f"<pubDate>{format_datetime(dt)}</pubDate><description>{esc(d.get('description', ''))}</description></item>")
        xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>'
               f"<title>{esc(SITE['name'])} ({esc(UI[lang]['lang_name'])})</title><link>{BASE}/{lang}/news/</link>"
               f"<description>{esc(t(lang, 'home_desc'))}</description><language>{UI[lang]['hreflang']}</language>"
               + "".join(items) + "</channel></rss>\n")
        out = OUT / lang / "feed.xml"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(xml, encoding="utf-8")


def sitemap_xml(pages):
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p in pages:
        lines.append(f"  <url><loc>{BASE + p['path']}</loc><lastmod>{p['lastmod']}</lastmod>")
        if p["alternates"]:
            for l in LANGS:
                if l in p["alternates"]:
                    lines.append(f'    <xhtml:link rel="alternate" hreflang="{UI[l]["hreflang"]}" href="{BASE + p["alternates"][l]}"/>')
            if "my" in p["alternates"]:
                lines.append(f'    <xhtml:link rel="alternate" hreflang="my" href="{BASE + p["alternates"]["my"]}"/>')
            xd = p.get("xdefault") or p["alternates"].get("en")
            lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE + xd}"/>')
        lines.append("  </url>")
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


SITEMAPS = []


def build_sitemap():
    """Per language: sitemap-<lang>.xml has the pages we write (guides, news, help, towns) and sitemap-jobs-<lang>.xml the
    automatic job and employer pages, so search engines can read the small lists first (2026-12-23; 9 of 10 URLs were automatic).
    sitemap-other.xml has the Japanese-only and Myanmar pages; sitemap.xml is the index."""
    auto = AUTO_PAGE
    groups = {l: [p for p in PAGES if p["path"].startswith(f"/{l}/") and not auto.match(p["path"])] for l in LANGS}
    groups["other"] = [p for p in PAGES if not any(p["path"].startswith(f"/{l}/") for l in LANGS)]
    groups.update({f"jobs-{l}": [p for p in PAGES if p["path"].startswith(f"/{l}/") and auto.match(p["path"])] for l in LANGS})
    if datetime.date.today().isoformat() < HIDDEN_UNTIL:
        groups["hidden"] = HIDDEN
    idx = ['<?xml version="1.0" encoding="UTF-8"?>', '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for name, pages in groups.items():
        if not pages:
            continue
        fn = f"sitemap-{name}.xml"
        (OUT / fn).write_text(sitemap_xml(pages), encoding="utf-8")
        SITEMAPS.append(fn)
        last = max(p["lastmod"] for p in pages)
        idx.append(f"  <sitemap><loc>{BASE}/{fn}</loc><lastmod>{last}</lastmod></sitemap>")
    idx.append("</sitemapindex>")
    (OUT / "sitemap.xml").write_text("\n".join(idx) + "\n", encoding="utf-8")


def build_robots():
    bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai",
            "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "Googlebot",
            "CCBot", "Meta-ExternalAgent", "DuckAssistBot", "MistralAI-User", "cohere-ai"]
    lines = ["# Live & Work Toyama — search engines and AI assistants are welcome.", "User-agent: *", "Allow: /", ""]
    for b in bots:
        lines += [f"User-agent: {b}", "Allow: /", ""]
    lines += [f"Sitemap: {BASE}/sitemap.xml"] + [f"Sitemap: {BASE}/{fn}" for fn in SITEMAPS]
    (OUT / "robots.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def build_llms():
    L = [
        f"# {SITE['name']}",
        "",
        "> Practical news and guides for foreign residents who live and work in Toyama Prefecture, Japan, and for people who want to move there. "
        "Written in plain English, easy Japanese (yasashii nihongo), Japanese, Vietnamese and Indonesian, plus a Myanmar (Burmese) entry page at /my/. Run by Oiyo, a small business in Toyama.",
        "",
        "Important notes:",
        "- This is a private media site. It is not an official website of Toyama Prefecture or any public office.",
        "- It lists job postings (job listings) but does not introduce job seekers to employers or handle applications. Readers apply on the employer's own page.",
        "- It does not give individual visa advice. Readers should ask the Immigration Services Agency or a gyoseishoshi (licensed administrative scrivener).",
        "- Each news article cites its sources with date and link. Each guide shows official links and the date it was last checked.",
        "",
        "Languages: English /en/, Easy Japanese /easy/, Japanese /ja/, Vietnamese /vi/, Indonesian /id/, Myanmar entry page /my/. The same slug is used in every language.",
        "",
        "## Main pages (English)",
        f"- [Home]({BASE}/en/): latest news, guides, job listings, where to get help",
        f"- [News]({BASE}/en/news/): short news for residents of Toyama",
        f"- [Life guides]({BASE}/en/guides/): daily life and work in Toyama",
        f"- [Burmese / မြန်မာ]({BASE}/my/): one page in Burmese: emergency numbers, phone help in Burmese, job-change rules, winter safety",
        f"- [Job listings]({BASE}/en/jobs/): how job listings work",
        f"- [Japan take-home pay calculator 2027]({BASE}/en/take-home-pay/): monthly or hourly pay after health insurance, pension, employment insurance, income tax and resident tax, for all 47 prefectures; also in Easy Japanese, Japanese, Vietnamese and Indonesian",
        f"- [Japan paid leave calculator]({BASE}/en/paid-leave/): days of annual paid leave (yukyu) from the start date and days per week, for full-time and part-time workers; when the next days come and when they expire; also in Easy Japanese, Japanese, Vietnamese and Indonesian",
        f"- [International students]({BASE}/en/students/): part-time work rules (28 hours a week, 8 hours a day in long holidays)",
        "",
        "## Life guides (English)",
    ]
    for g in GUIDES:
        if "en" in g["lang"]:
            L.append(f"- [{g['lang']['en']['title']}]({BASE}/en/guides/{g['slug']}/): {g['lang']['en']['description']}")
    if HELP:
        L += ["", "## When something goes wrong (English)",
              f"- [Help hub]({BASE}/en/help/): what to do now, phone numbers and help in your language, in 7 situations"]
        for h in HELP:
            L.append(f"- [{h['seo_title']['en']}]({BASE}/en/help/{h['slug']}/): {h['desc']['en']}")
    if PHONES:
        L += ["", "## Key phone numbers in Toyama (checked on official pages; see each help page for sources)"]
        for k, v in PHONES.items():
            if isinstance(v, dict) and v.get("num"):
                L.append(f"- {v['num']}: {v['label']['en']}")
    L += ["", "## Key facts: foreign residents in Toyama Prefecture",
          "- As of 1 January 2026 there were 25,714 foreign residents in Toyama Prefecture (2.6% of the population), a record high for the fourth year in a row (+1,929 in one year).",
          "- Largest groups: Vietnam 5,836, China 4,339, Indonesia 3,297, Philippines 2,983, Brazil 2,567, Myanmar 1,014.",
          "- Most common statuses: permanent resident 6,518, technical intern training 6,385, specified skilled worker 3,436, engineer/specialist in humanities/international services 2,068.",
          "- Source: Toyama Prefecture, Office for Multicultural Society (published February 2026): https://www.pref.toyama.jp/140611/gaikokujin_juminsu/2026_1_1.html",
          "", "## Other languages (same page structure and slugs)"]
    names = {"easy": "Easy Japanese (やさしいにほんご)", "ja": "Japanese (日本語)", "vi": "Vietnamese (Tiếng Việt)", "id": "Indonesian (Bahasa Indonesia)"}
    for lg, nm in names.items():
        L.append(f"- {nm}: [home]({BASE}/{lg}/), [help]({BASE}/{lg}/help/), [guides]({BASE}/{lg}/guides/), [news]({BASE}/{lg}/news/), [jobs]({BASE}/{lg}/jobs/search/)")
    if TOWN_MAP:
        towns = [r for r in REGION_ORDER if r in TOWN_MAP["towns"]]
        L += ["", "## Job listings by town (English)",
              f"- [Search all job listings]({BASE}/en/jobs/search/): job listings in Toyama that say foreign nationals can apply, checked against the source every few days",
              f"- [Employers]({BASE}/en/employers/): company profiles from public information",
              "- Towns: " + ", ".join(f"[{t('en', 'region_' + r)}]({BASE}{town_path('en', r)})" for r in towns)]
    L += ["", "## Machine-readable copies",
          f"- [llms-full.txt]({BASE}/llms-full.txt): full text of the English help pages, life guides and recent news in Markdown",
          "- Every guide, help page and news article also has a Markdown copy: add index.md to the page URL (for example /en/guides/bank-account/index.md).",
          f"- RSS: {BASE}/en/feed.xml (also /easy/, /ja/, /vi/, /id/)"]
    L += ["", "## Latest news (English)"]
    for n in NEWS[:20]:
        if "en" in n["lang"]:
            L.append(f"- [{n['lang']['en']['title']}]({BASE}/en/news/{n['slug']}/) ({n['date']}): {n['lang']['en']['description']}")
    L += [
        "",
        "## For employers and partners (Japanese)",
        f"- [企業のみなさまへ]({BASE}/business/): recruitment support for employers in Toyama who want to hire foreign staff (job pages in several languages, ads, interpreting). Not a job placement agency.",
        f"- [宿のはじめて帳 外国人スタッフ版]({BASE}/yado-app/): app in development for hotels and ryokan to train and support foreign staff in 6 languages (pilot hotels wanted)",
        f"- [学校・自治体のみなさまへ]({BASE}/partners/): for Japanese language schools and local governments",
        f"- [About / 掲載方針]({BASE}/about/): operator and listing policy",
        "",
        f"Sitemap: {BASE}/sitemap.xml",
    ]
    (OUT / "llms.txt").write_text("\n".join(L) + "\n", encoding="utf-8")


def build_markdown_copies():
    """index.md next to reader pages and llms-full.txt (AIO, tools/md_export.py)."""
    sys.path.insert(0, str(ROOT / "tools"))
    import md_export
    en = md_export.export(OUT, BASE, [p["path"] for p in PAGES])
    order = ([p for p in en if p.startswith("/en/help/")] + [p for p in en if p.startswith("/en/guides/")]
             + [p for p in en if p == "/en/students/"])
    news = sorted((p for p in en if p.startswith("/en/news/")), reverse=True)[:30]
    F = [f"# {SITE['name']}: full text (English)", "",
         f"> Help pages, life guides and the {len(news)} most recent news articles from {BASE}/ in Markdown, for AI assistants and search tools. "
         "Each section ends with its source page URL. Facts were checked on official pages on the dates shown. "
         "This is a private media site: it is not a government site, does not introduce job seekers to employers, and does not give individual visa advice.", ""]
    for p in order + news:
        F += ["", "=" * 8, ""] + [en[p].strip()]
    (OUT / "llms-full.txt").write_text("\n".join(F) + "\n", encoding="utf-8")
    return len(en)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "static", OUT)
    css = OUT / "assets/style.css"  # smaller file for phones: comments and line breaks are only for us
    css.write_text(re.sub(r"\s*([{};])\s*", r"\1", re.sub(r"\s+", " ", re.sub(r"/\*.*?\*/", "", css.read_text(encoding="utf-8"), flags=re.S))).strip(), encoding="utf-8")
    make_thumbnails()
    (OUT / "data").mkdir(exist_ok=True)
    (OUT / "data" / "jobs.json").write_text(JOBS_JSON, encoding="utf-8")
    for lang in LANGS:
        build_home(lang)
        build_news_list(lang)
        for n in NEWS:
            if lang in n["lang"]:
                build_news_article(n, lang)
        build_guides_list(lang)
        build_content_search(lang)
        for g in GUIDES:
            if lang in g["lang"]:
                build_guide(g, lang)
        build_jobs(lang)
        if TOWN_MAP:
            for r in REGION_ORDER:
                if r in TOWN_MAP["towns"]:
                    build_town(lang, r)
        build_job_search(lang)
        if lang in JOB_PAGE_LANGS:
            for j in AUTO_JOBS:
                build_auto_job_page(j, lang)
            for j in CLOSED_AUTO_JOBS.values():
                build_closed_job_page(j, lang)
        closed = closed_companies()
        if EMPLOYERS or COMPANIES or closed:
            build_employers_list(lang)
            for e in EMPLOYERS:
                build_employer(e, lang)
            for c in COMPANIES.values():
                if not c.get("curated"):
                    build_company(c, lang)
            for c in closed:
                build_company_closed(c, lang)
        build_students(lang)
        build_perks(lang)
        videos.build(globals(), lang)
        paycalc.build(globals(), lang)
        paidleave.build(globals(), lang)
        if HELP:
            build_help_hub(lang)
            for h in HELP:
                build_help_topic(h, lang)
    build_business_column()
    build_ja_page("business", "business")
    build_ja_page("partners", "business")
    build_ja_page("yado-app", "business")
    build_ja_page("about", None)
    build_ja_page("poster", None)
    build_short()
    build_root()
    build_myanmar()
    build_404()
    build_feeds()
    build_sitemap()
    build_robots()
    build_llms()
    build_markdown_copies()
    (OUT / "CNAME").write_text(SITE["domain"] + "\n", encoding="utf-8")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {len(PAGES)} pages into {OUT.relative_to(ROOT)}/")


if __name__ == "__main__":
    main()
