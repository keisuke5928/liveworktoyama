#!/usr/bin/env python3
"""Check the built site in _site/ before publishing.

Usage: python3 build.py && python3 tools/check.py
Fails (exit 1) on: broken internal links, anchors or images, duplicate IDs, invalid JSON-LD,
hreflang pairs that do not point back, pages without title/description,
news articles missing a language file or a required section,
links with a scheme other than http/https/mailto/tel (javascript:, data: ...),
and target="_blank" links without rel="noopener" or "noreferrer".
"""
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

import onlinefee

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "_site"
_postal_file = ROOT / "content" / "jobs_auto" / "postal_toyama.json"
POSTAL_TOYAMA = json.loads(_postal_file.read_text(encoding="utf-8")) if _postal_file.exists() else {}
SITE_CFG = json.loads((ROOT / "content/site.json").read_text())
LANGS = SITE_CFG["langs"]
problems = []
SAFE_SCHEMES = {"http", "https", "mailto", "tel", "fb-messenger", "viber"}  # the last two: app share links (share_block)


def html_visible(s):
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def jsonld_blocks(text):
    blocks = []
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S):
        ld = json.loads(m)
        blocks.extend(ld if isinstance(ld, list) else [ld])
    return blocks
LEADING_URL_CHARS = "".join(map(chr, range(33)))
URL_ATTRS = {"href", "src", "action", "formaction", "xlink:href"}


class LinkCheck(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.ids = set()
        self.anchors = set()
        self.fragment_links = []

    def handle_starttag(self, tag, attrs):
        attr = dict(reversed(attrs))
        element_id = attr.get("id")
        if element_id:
            if element_id in self.ids:
                problems.append(f"{self.page}: duplicate ID '{element_id}'")
            self.ids.add(element_id)
        for name, value in attrs:
            if name not in URL_ATTRS or value is None:
                continue
            url = re.sub(r"[\t\n\r]", "", value).lstrip(LEADING_URL_CHARS)
            scheme = re.match(r"^([A-Za-z][A-Za-z0-9+.-]*):", url)
            if scheme and scheme.group(1).lower() not in SAFE_SCHEMES:
                problems.append(f"{self.page}: unsafe {name} scheme '{scheme.group(1)}:'")
        if tag == "a":
            href = attr.get("href") or ""
            if "#" in href:
                self.fragment_links.append(href)
            if attr.get("name"):
                self.anchors.add(attr["name"])
            if (attr.get("target") or "").lower() == "_blank":
                rel = set((attr.get("rel") or "").lower().split())
                if not rel & {"noopener", "noreferrer"} or "opener" in rel:
                    problems.append(f"{self.page}: target=_blank requires rel=noopener or noreferrer")


pages = {f: f.read_text(encoding="utf-8") for f in SITE.rglob("*.html")}
alt = {}
link_checks = {}
for f, s in pages.items():
    rel = f.relative_to(SITE)
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            ld = json.loads(m)
        except ValueError as e:
            problems.append(f"{rel}: invalid JSON-LD ({e})")
            continue
        blocks = ld if isinstance(ld, list) else [ld]
        for item in blocks:
            if not isinstance(item, dict) or item.get("@type") != "JobPosting":
                continue
            addr = ((item.get("jobLocation") or {}).get("address") or {})
            pc = addr.get("postalCode")
            if pc is not None and not re.fullmatch(r"\d{3}-\d{4}", str(pc)):
                problems.append(f"{rel}: JobPosting postalCode is not a Japanese code ({pc})")
            elif pc and POSTAL_TOYAMA and str(pc) not in POSTAL_TOYAMA:
                problems.append(f"{rel}: JobPosting postalCode {pc} is not a Toyama code in postal_toyama.json")
            street = addr.get("streetAddress")
            if street is not None and not str(street).strip():
                problems.append(f"{rel}: JobPosting streetAddress is empty")
            vt = item.get("validThrough")
            if vt is not None and not re.match(r"\d{4}-\d{2}-\d{2}", str(vt)):
                problems.append(f"{rel}: JobPosting validThrough is not an ISO date ({vt})")
    links = LinkCheck(rel)
    links.feed(s)
    link_checks[rel] = links
    for h in re.findall(r'(?:href|src)="(/[^"#?]*)', s):
        t = SITE / h.lstrip("/")
        if not (t.is_file() or (t / "index.html").is_file()):
            problems.append(f"{rel}: broken link {h}")
    if rel.name != "404.html":
        if not re.search(r"<title>[^<]+</title>", s):
            problems.append(f"{rel}: no <title>")
        if not re.search(r'<meta name="description" content="[^"]+">', s):
            problems.append(f"{rel}: no meta description")
    can = re.search(r'rel="canonical" href="([^"]+)"', s)
    if can:
        alt[can.group(1)] = set(re.findall(r'hreflang="[^"]+" href="([^"]+)"', s))
for rel, links in link_checks.items():
    for href in links.fragment_links:
        try:
            destination = urlsplit(urljoin("/" + rel.as_posix(), href))
        except ValueError:
            continue
        anchor = unquote(destination.fragment.split(":~:", 1)[0])
        if destination.scheme or destination.netloc or not anchor or anchor.lower() == "top":
            continue
        if re.fullmatch(r"per=(month|hour)&pay=\d+", anchor) and destination.path.endswith("/take-home-pay/"):
            continue  # values for the calculator (static/assets/paycalc.js), not an element id
        path = Path(unquote(destination.path).lstrip("/"))
        target = link_checks.get(path) or link_checks.get(path / "index.html")
        if target and anchor not in target.ids and anchor not in target.anchors:
            problems.append(f"{rel}: broken internal anchor {href}")

for u, a in alt.items():
    for v in a:
        if v in alt and alt[v] and u not in alt[v]:
            problems.append(f"hreflang not reciprocal: {u} -> {v}")

for d in sorted((ROOT / "content/news").iterdir()):
    if not d.is_dir():
        continue
    meta = json.loads((d / "meta.json").read_text(encoding="utf-8"))
    for key in ("date", "category", "region", "image", "sources", "easy_summary"):
        if not meta.get(key):
            problems.append(f"news/{d.name}: meta.json missing '{key}'")
    if meta.get("image") and not (ROOT / "static" / meta["image"].lstrip("/")).is_file():
        problems.append(f"news/{d.name}: image not found (run node tools/make-images.mjs)")
    for lang in LANGS:
        f = d / f"{lang}.md"
        if not f.exists():
            problems.append(f"news/{d.name}: missing {lang}.md")
            continue
        text = f.read_text(encoding="utf-8")
        for need in ("title:", "description:", "+++ short", "+++ body", "+++ meaning"):
            if need not in text:
                problems.append(f"news/{d.name}/{lang}.md: missing '{need}'")

# job listings (CLAUDE.md chapter 6)
UI = json.loads((ROOT / "content/ui.json").read_text(encoding="utf-8"))
REQ = ("status", "title", "employer", "region", "category", "employment", "source_url", "source_name",
       "foreign_welcome", "checked", "first_listed")
import datetime
for f in sorted((ROOT / "content/jobs").glob("*.json")) if (ROOT / "content/jobs").exists() else []:
    try:
        j = json.loads(f.read_text(encoding="utf-8"))
    except ValueError as e:
        problems.append(f"jobs/{f.name}: invalid JSON ({e})"); continue
    for k in REQ:
        if not j.get(k):
            problems.append(f"jobs/{f.name}: missing '{k}'")
    if j.get("status") not in ("open", "closed"):
        problems.append(f"jobs/{f.name}: status must be open or closed")
    for key in ("qualifications_not_required", "driver_license_not_required"):
        if key in j and not isinstance(j[key], bool):
            problems.append(f"jobs/{f.name}: {key} must be true or false")
    url = (j.get("source_url") or "").lower()
    if not url.startswith("https://") and not url.startswith("http://"):
        problems.append(f"jobs/{f.name}: source_url must be a full URL")
    if j.get("employer_id") and not (ROOT / "content/employers" / (j["employer_id"] + ".json")).exists():
        problems.append(f"jobs/{f.name}: employer_id '{j['employer_id']}' has no content/employers file")
    for k in ("checked", "first_listed"):
        try:
            datetime.date.fromisoformat(j.get(k, ""))
        except ValueError:
            problems.append(f"jobs/{f.name}: '{k}' must be YYYY-MM-DD")
    for k, pre in (("region", "region_"), ("category", "job_cat_"), ("employment", "emp_"), ("japanese", "jp_"), ("housing", "housing_")):
        if j.get(k) and pre + j[k] not in UI["en"]:
            problems.append(f"jobs/{f.name}: unknown {k} '{j[k]}' (add {pre}{j[k]} to ui.json)")
    if isinstance(j.get("title"), dict):
        for lang in LANGS:
            if not j["title"].get(lang) and lang not in ("easy",):
                problems.append(f"jobs/{f.name}: title missing for {lang}")
    if j.get("status") == "open":  # every featured job says why it is featured, in all languages (owner request 2026-12-02)
        why = j.get("why") if isinstance(j.get("why"), dict) else {}
        for lang in LANGS:
            if not why.get(lang):
                problems.append(f"jobs/{f.name}: 'why' (reason it is featured) missing for {lang}")
    if j.get("pay") and j["pay"].get("per") not in ("month", "hour", "year", "day"):
        problems.append(f"jobs/{f.name}: pay.per must be month/hour/year/day")

# employer profiles
for f in sorted((ROOT / "content/employers").glob("*.json")) if (ROOT / "content/employers").exists() else []:
    try:
        e = json.loads(f.read_text(encoding="utf-8"))
    except ValueError as err:
        problems.append(f"employers/{f.name}: invalid JSON ({err})"); continue
    for k in ("name", "tagline", "about", "hiring", "industry", "region", "checked", "sources"):
        if not e.get(k):
            problems.append(f"employers/{f.name}: missing '{k}'")
    for k in ("tagline", "about", "hiring"):
        if isinstance(e.get(k), dict):
            for lang in LANGS:
                if not e[k].get(lang):
                    problems.append(f"employers/{f.name}: {k} missing for {lang}")
    for k, pre in (("region", "region_"), ("industry", "job_cat_")):
        if e.get(k) and pre + e[k] not in UI["en"]:
            problems.append(f"employers/{f.name}: unknown {k} '{e[k]}'")

# ads and partner perks (2026-12-21): every paid item says 広告/Ad or PR and who paid (ステマ規制), links are rel="sponsored"
sp_file = ROOT / "content/sponsors.json"
if sp_file.exists():
    try:
        sp = json.loads(sp_file.read_text(encoding="utf-8"))
    except ValueError as err:
        problems.append(f"sponsors.json: invalid JSON ({err})"); sp = {}
    for kind, name_key, text_keys in (("ads", "sponsor", ("title", "text")), ("perks", "partner", ("offer",))):
        seen = set()
        for i, x in enumerate(sp.get(kind, [])):
            where = f"sponsors.json {kind}[{i}]"
            if not x.get("id") or x["id"] in seen:
                problems.append(f"{where}: missing or duplicate 'id'")
            seen.add(x.get("id"))
            if not x.get(name_key):
                problems.append(f"{where}: missing '{name_key}' (the name of who pays is always shown)")
            if x.get("draft") and not x.get("url"):
                pass  # waiting for the partner's link: build.py does not show drafts
            elif not str(x.get("url", "")).lower().startswith("https://"):
                problems.append(f"{where}: url must start with https://")
            for k in text_keys:
                if not isinstance(x.get(k), dict) or not all(x[k].get(l) for l in LANGS):
                    problems.append(f"{where}: '{k}' needs text in all languages ({', '.join(LANGS)})")
            for k in ("start", "end", "checked"):
                if x.get(k):
                    try:
                        datetime.date.fromisoformat(x[k])
                    except ValueError:
                        problems.append(f"{where}: '{k}' must be YYYY-MM-DD")
            if kind == "ads":
                if x.get("label") not in ("ad", "pr"):
                    problems.append(f"{where}: label must be ad or pr")
                if not x.get("places"):
                    problems.append(f"{where}: missing 'places'")
            elif x.get("category") not in ("phone", "money", "insurance", "housing", "shop", "other"):
                problems.append(f"{where}: unknown category '{x.get('category')}'")
for f, text in pages.items():
    for block in re.findall(r'<aside class="spon"[^>]*data-ad=.*?</aside>', text, re.S):
        if 'class="spon-label"' not in block or 'rel="sponsored noopener"' not in block:
            problems.append(f"{f.relative_to(SITE)}: ad without a visible label or rel=sponsored")
    for block in re.findall(r'<li class="card perk".*?</li>', text, re.S):
        if 'class="spon-label"' not in block or 'rel="sponsored noopener"' not in block:
            problems.append(f"{f.relative_to(SITE)}: perk without a PR label or rel=sponsored")

# business contact and employer B2B entry (no personal data is posted to this site)
biz_page = SITE / "business" / "index.html"
if biz_page.exists():
    biz = biz_page.read_text(encoding="utf-8")
    for need in ('id="contact-biz"', 'data-contact-form', 'data-copy-email', 'id="bizfloat"',
                 'data-cta="biz_draft"', 'data-cta="biz_copy"', 'data-cta="biz_copy_email"',
                 'data-cta="biz_plans_cta"', 'data-cta="biz_float"', 'data-contact-entry="hiring"',
                 'data-contact-entry="ads"', 'id="ads-perks"', 'data-cta="biz_perks_contact"',
                 'contact=ads', '人材紹介・人材派遣・在留資格の手続き',
                 'id="biz-columns"', 'id="topic-hire"', 'id="topic-onboard"', 'id="topic-retain"',
                 'id="topic-pr"', 'data-cta="column_topic_hire"', 'data-cta="biz_columns_hearing"',
                 'data-cta="biz_columns_job"', '/business/?contact=job#contact-biz',
                 '/business/column/2026-12-21-job-posting-for-foreign-workers/',
                 '/business/column/2026-12-21-easy-japanese-safety-instructions/',
                 '/business/column/2026-12-22-residence-renewal-change-company-docs/',
                 '/business/column/2026-12-22-multilingual-menu-pop-google-maps/',
                 '/business/column/2026-12-22-company-housing-rental-management-toyama/',
                 '/business/column/2026-12-22-foreign-staff-exit-checklist-toyama/',
                 '/business/column/2026-12-22-year-end-tax-dependents-social-insurance-toyama/',
                 '/business/column/2026-12-22-workers-comp-disaster-preparedness-toyama/',
                 '"@type":"FAQPage"', '"@type":"WebPage"', '"@type":"Service"'):
        if need not in biz:
            problems.append(f"business/index.html: missing {need}")
    if 'action=' in biz.split('data-contact-form', 1)[-1][:800]:
        problems.append("business/index.html: the contact form must not post personal data to this site")
    shown = [(html_visible(q), html_visible(a))
             for q, a in re.findall(r"<details><summary>(.+?)</summary><div>(.+?)</div></details>", biz, re.S)]
    faq = next((b for b in jsonld_blocks(biz) if b.get("@type") == "FAQPage"), None)
    service = next((b for b in jsonld_blocks(biz) if b.get("@type") == "Service"), None)
    webpage = next((b for b in jsonld_blocks(biz) if b.get("@type") == "WebPage"), None)
    if not shown:
        problems.append("business/index.html: displayed FAQ is missing")
    elif not faq:
        problems.append("business/index.html: FAQPage JSON-LD is missing")
    else:
        got = [(q.get("name"), ((q.get("acceptedAnswer") or {}).get("text"))) for q in faq.get("mainEntity") or []]
        if got != shown:
            problems.append("business/index.html: FAQPage JSON-LD must match the displayed FAQ")
        if any(not q or not a for q, a in got):
            problems.append("business/index.html: FAQPage JSON-LD has an empty question or answer")
    if not webpage or webpage.get("url") != "https://liveworktoyama.com/business/":
        problems.append("business/index.html: WebPage JSON-LD is missing or has the wrong URL")
    if not service:
        problems.append("business/index.html: Service JSON-LD is missing")
    else:
        blob = json.dumps(service, ensure_ascii=False)
        for banned in ("人材紹介", "人材派遣", "特定技能支援", "ONE NEXUS", "ワンネク"):
            if banned in blob:
                problems.append(f"business/index.html: Service JSON-LD must not mention {banned}")
        if "税抜" not in blob:
            problems.append("business/index.html: Service JSON-LD must keep tax-exclusive prices")
for f, text in pages.items():
    rel = f.relative_to(SITE).as_posix()
    if "/employers/" in rel and 'class="card bizcta"' in text:
        if 'data-cta="employer_biz"' not in text or "contact=hiring" not in text or "#contact-biz" not in text:
            problems.append(f"{rel}: employer CTA must open /business/?contact=hiring#contact-biz")
        if 'data-cta="employer_mail"' not in text:
            problems.append(f"{rel}: employer CTA must keep a direct email link")
        if "ONE NEXUS" in text or "ワンネクサス" in text:
            problems.append(f"{rel}: must not mention the partner before a licence number is issued")

# homepage titles: site name once; /my/ has Organization + BreadcrumbList
for lang in LANGS:
    home = SITE / lang / "index.html"
    if home.exists():
        title = re.search(r"<title>(.*?)</title>", home.read_text(encoding="utf-8"))
        if not title or title.group(1).count("Live &amp; Work Toyama") != 1:
            problems.append(f"{lang}/index.html: homepage title must contain the site name once")
my = SITE / "my" / "index.html"
if my.exists():
    my_html = my.read_text(encoding="utf-8")
    if '"@type":"Organization"' not in my_html or '"@type":"BreadcrumbList"' not in my_html:
        problems.append("my/index.html: missing Organization or BreadcrumbList JSON-LD")
    for key, url in (SITE_CFG.get("social") or {}).items():
        if key in ("facebook", "instagram", "line", "whatsapp") and isinstance(url, str) and url.startswith("http"):
            if f'data-cta="follow_{key}"' not in my_html:
                problems.append(f"my/index.html: missing follow_{key} button")
    for need in ('class="sect share"', 'data-share-net="facebook"', 'data-cta="share_facebook"',
                 'data-share-net="line"', 'data-cta="share_line"', 'data-cta="share_copy"',
                 'data-cta="share_native"', 'ဤစာမျက်နှာကို မျှဝေရန်'):
        if need not in my_html:
            problems.append(f"my/index.html: missing {need}")

partners = SITE / "partners" / "index.html"
if partners.exists():
    partners_html = partners.read_text(encoding="utf-8")
    if 'href="/poster/"' not in partners_html:
        problems.append("partners/index.html: missing poster link")
    for name in ("en", "easy", "ja", "vi", "id", "business-ja"):
        pdf = ROOT / "static" / "cards" / f"lwt-card-{name}.pdf"
        href = f"/cards/lwt-card-{name}.pdf"
        if pdf.exists() and href not in partners_html:
            problems.append(f"partners/index.html: missing contact card {href}")
    for need in (
        'id="intro-kit"',
        'id="print-kit"',
        'data-kit-copy="kit-web"',
        'data-kit-copy="kit-notice"',
        'data-kit-copy="kit-sns"',
        'data-kit-copy="kit-html"',
        'data-kit-copy="kit-html-langs"',
        'data-kit-copy="kit-url"',
        'data-cta="partners_copy_web"',
        'data-cta="partners_copy_notice"',
        'data-cta="partners_copy_sns"',
        'data-cta="partners_copy_html"',
        'data-cta="partners_copy_html_langs"',
        'data-cta="partners_copy_url"',
        'data-cta="partners_card_ja"',
        'data-cta="partners_card_business"',
        'data-cta="partners_jump_kit"',
        'data-cta="partners_jump_print"',
        'data-cta="partners_mail"',
        'data-cta="partners_poster_page"',
        'data-cta="partners_poster_intro"',
        'data-cta="partners_contact"',
        'data-cta="partners_columns"',
        'data-cta="partners_biz"',
        '/business/column/',
        '"@type":"WebPage"',
        '"@type":"BreadcrumbList"',
        '"@type":"Organization"',
        "https://liveworktoyama.com/en/",
        "https://liveworktoyama.com/easy/",
        "https://liveworktoyama.com/ja/",
        "https://liveworktoyama.com/vi/",
        "https://liveworktoyama.com/id/",
        "https://liveworktoyama.com/my/",
        "リンクフリー",
        "事前の連絡は不要",
    ):
        if need not in partners_html:
            problems.append(f"partners/index.html: missing intro kit item {need}")
    for banned in ("ONE NEXUS", "ワンネク", "特定技能支援"):
        if banned in partners_html:
            problems.append(f"partners/index.html: must not mention {banned}")
    if "/business/#ads-perks" not in partners_html:
        problems.append("partners/index.html: missing ads-perks link for shops")
    partners_webpage = next((b for b in jsonld_blocks(partners_html) if b.get("@type") == "WebPage"), None)
    partners_crumbs = next((b for b in jsonld_blocks(partners_html) if b.get("@type") == "BreadcrumbList"), None)
    partners_org = next((b for b in jsonld_blocks(partners_html) if b.get("@type") == "Organization"), None)
    if not partners_webpage or partners_webpage.get("url") != "https://liveworktoyama.com/partners/":
        problems.append("partners/index.html: WebPage JSON-LD is missing or has the wrong URL")
    if not partners_crumbs:
        problems.append("partners/index.html: BreadcrumbList JSON-LD is missing")
    if not partners_org:
        problems.append("partners/index.html: Organization JSON-LD is missing")
    else:
        blob = json.dumps(partners_org, ensure_ascii=False) + json.dumps(partners_webpage or {}, ensure_ascii=False)
        for banned in ("人材紹介", "人材派遣", "特定技能支援", "ONE NEXUS", "ワンネクサス", "許可番号"):
            if banned in blob:
                problems.append(f"partners/index.html: JSON-LD must not mention {banned}")

# perks listing path for shops (5 languages) and business columns
for lang in LANGS:
    perks_page = SITE / lang / "perks" / "index.html"
    if not perks_page.exists():
        problems.append(f"{lang}/perks/index.html: missing")
        continue
    perks_html = perks_page.read_text(encoding="utf-8")
    rel = f"{lang}/perks/index.html"
    for need in (
        'id="for-business"',
        'data-cta="perks_jump_biz"',
        'data-cta="perks_biz_contact"',
        'data-cta="perks_biz_mail"',
        'data-cta="perks_intro_poster"',
        'data-cta="perks_intro_card"',
        'data-cta="perks_intro_partners"',
        'class="sect share"',
        'data-cta="share_facebook"',
        'data-cta="share_line"',
        'data-cta="share_copy"',
        'data-cta="share_native"',
        'data-cta="follow_facebook"',
        "/business/?contact=ads#contact-biz",
        "/poster/",
        f"/cards/lwt-card-{lang}.pdf",
        "/partners/",
        f"/{lang}/guides/phone-and-sim/",
    ):
        if need not in perks_html:
            problems.append(f"{rel}: missing {need}")
    banned_needles = ("ONE NEXUS", "ワンネク", "特定技能支援")
    for banned in banned_needles:
        if banned in perks_html:
            problems.append(f"{rel}: must not mention {banned}")
    if lang == "ja" and "人材紹介・人材派遣・在留資格の手続き" not in perks_html:
        problems.append(f"{rel}: missing banned-industry notice")
    if lang == "en" and "job introduction, staffing (dispatch), visa procedures" not in perks_html:
        problems.append(f"{rel}: missing banned-industry notice")

col_root = SITE / "business" / "column"
if col_root.exists():
    index_html = (col_root / "index.html").read_text(encoding="utf-8") if (col_root / "index.html").exists() else ""
    for need in ('data-cta="column_biz"', 'data-cta="column_partners"', "/partners/",
                 'id="topic-hire"', 'id="topic-onboard"', 'id="topic-retain"', 'id="topic-pr"',
                 'data-cta="column_topic_hire"', 'data-cta="column_topic_onboard"',
                 'data-cta="column_topic_retain"', 'data-cta="column_topic_pr"',
                 'data-cta="column_job"', '/business/?contact=job#contact-biz',
                 '/business/column/2026-12-21-job-posting-for-foreign-workers/',
                 '/business/column/2026-12-21-easy-japanese-safety-instructions/',
                 '/business/column/2026-12-22-residence-renewal-change-company-docs/',
                 '/business/column/2026-12-22-multilingual-menu-pop-google-maps/',
                 '/business/column/2026-12-22-company-housing-rental-management-toyama/',
                 '/business/column/2026-12-22-foreign-staff-exit-checklist-toyama/',
                 '/business/column/2026-12-22-year-end-tax-dependents-social-insurance-toyama/',
                 '/business/column/2026-12-22-workers-comp-disaster-preparedness-toyama/',
                 '/business/#ads-perks', '/ja/perks/', '/business/?contact=ads#contact-biz',
                 '"@type":"CollectionPage"', '"@type":"ItemList"',
                 '採用前・求人準備', '受け入れ準備', '定着・現場の多言語化', '店舗・サービスのPR'):
        if need not in index_html:
            problems.append(f"business/column/index.html: missing {need}")
    col_pages = list(col_root.glob("*/index.html"))
    if len(col_pages) < 14:
        problems.append(f"business/column: expected at least 14 articles, found {len(col_pages)}")
    if index_html:
        blocks = jsonld_blocks(index_html)
        collection = next((b for b in blocks if b.get("@type") == "CollectionPage"), None)
        item_list = next((b for b in blocks if b.get("@type") == "ItemList"), None)
        if not collection:
            problems.append("business/column/index.html: CollectionPage JSON-LD is missing")
        if not item_list:
            problems.append("business/column/index.html: ItemList JSON-LD is missing")
        else:
            listed = [((x.get("url") or "").rstrip("/") + "/") for x in item_list.get("itemListElement") or []]
            expected = sorted("/" + p.relative_to(SITE).as_posix().replace("index.html", "") for p in col_pages)
            got = sorted(u.replace("https://liveworktoyama.com", "") for u in listed)
            if item_list.get("numberOfItems") != len(col_pages) or got != expected:
                problems.append("business/column/index.html: ItemList must include every column article once")
    for page_html in sorted(col_root.glob("*/index.html")):
        text = page_html.read_text(encoding="utf-8")
        rel = page_html.relative_to(SITE).as_posix()
        for need in (
            'data-cta="column_biz"',
            'data-cta="column_plans"',
            'data-cta="column_partners"',
            'data-cta="column_related_biz"',
            'data-cta="column_related_partners"',
            'data-cta="column_prep"',
            'data-cta="column_card"',
            "/business/?contact=hiring#contact-biz",
            "/business/#plan-prep",
            "/partners/",
            "/cards/lwt-card-business-ja.pdf",
            "/ja/guides/rights-at-work/",
            "/ja/guides/first-steps-in-toyama/",
            "/ja/guides/renting-an-apartment/",
            "/ja/guides/bank-account/",
            "/ja/help/",
            '"@type":"FAQPage"',
        ):
            if need not in text:
                problems.append(f"{rel}: missing {need}")
        for banned in ("ONE NEXUS", "ワンネク", "特定技能支援"):
            if banned in text:
                problems.append(f"{rel}: must not mention {banned}")
        if "2026-12-21-job-posting-for-foreign-workers" in rel:
            for need in ("1,119円", "2026年12月21日確認", "/business/?contact=job#contact-biz",
                         "https://jsite.mhlw.go.jp/toyama-roudoukyoku/",
                         "/business/column/2026-12-06-hiring-foreign-workers-procedures/"):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-21-easy-japanese-safety-instructions" in rel:
            for need in ("2026年12月21日確認",
                         "https://www.bunka.go.jp/seisaku/kokugo_nihongo/kyoiku/92484001.html",
                         "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000186714.html",
                         "/ja/guides/working-in-factories/", "/ja/guides/working-in-care/",
                         "/ja/guides/working-in-restaurants/",
                         "/cards/lwt-card-easy.pdf",
                         "/business/column/2026-12-21-first-month-retention-multilingual-rules/"):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-residence-renewal-change-company-docs" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.moj.go.jp/isa/applications/procedures/16-3.html",
                         "https://www.moj.go.jp/isa/applications/procedures/16-2.html",
                         "https://www.moj.go.jp/isa/about/region/nagoya/index.html",
                         "行政書士",
                         "/ja/guides/renewing-your-stay/",
                         "/business/?contact=hiring#contact-biz",
                         "/partners/",
                         "/cards/lwt-card-business-ja.pdf",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-company-housing-rental-management-toyama" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk3_000017.html",
                         "https://www.city.toyama.lg.jp/kurashi/koseki/1010189/1004711.html",
                         "https://www.city.toyama.lg.jp/kurashi/road/1010280/1006938.html",
                         "https://www.city.toyama.lg.jp/kurashi/suido/1018440/1018458/1007713.html",
                         "/ja/guides/renting-an-apartment/",
                         "/ja/guides/winter-clothes-and-heating/",
                         "/ja/guides/garbage-sorting/",
                         "/business/column/2026-12-21-onboarding-life-checklist-toyama/",
                         "/business/?contact=hiring#contact-biz",
                         "/partners/",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-foreign-staff-exit-checklist-toyama" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/gaikokujin/todokede/index.html",
                         "https://www.nenkin.go.jp/service/kounen/tekiyo/hihokensha1/20150407-02.html",
                         "https://www.city.toyama.lg.jp/faq/1008447/1009953/1009407.html",
                         "https://www.moj.go.jp/isa/applications/procedures/nyuukokukanri10_00015.html",
                         "行政書士",
                         "/ja/guides/pension-lump-sum/",
                         "/ja/guides/moving-out/",
                         "/business/column/2026-12-06-hiring-foreign-workers-procedures/",
                         "/business/?contact=hiring#contact-biz",
                         "/partners/",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-year-end-tax-dependents-social-insurance-toyama" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/gensen/kokugai/",
                         "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1180_qa.htm",
                         "https://www.nta.go.jp/taxes/shiraberu/taxanswer/gensen/2875.htm",
                         "https://www.nenkin.go.jp/service/kounen/tekiyo/hihokensha1/kyojuyoken.html",
                         "https://www.city.toyama.lg.jp/kurashi/zei/1010208/1003358.html",
                         "税理士",
                         "社会保険労務士",
                         "/ja/guides/sending-money-abroad/",
                         "/ja/guides/bringing-family-to-japan/",
                         "/ja/guides/resident-tax/",
                         "/business/column/2026-12-21-first-month-retention-multilingual-rules/",
                         "/business/column/2026-12-22-foreign-staff-exit-checklist-toyama/",
                         "/business/?contact=hiring#contact-biz",
                         "/partners/",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-workers-comp-disaster-preparedness-toyama" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/gyousei/rousai/gaikoku-pamphlet.html",
                         "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/zigyonushi/rousai/index.html",
                         "https://jsite.mhlw.go.jp/toyama-roudoukyoku/kantoku/kijun.html",
                         "https://www.pref.toyama.jp/bousaianzen/index.html",
                         "https://www.city.toyama.lg.jp/bosai/bosai/1010655/1010656/1007904.html",
                         "/ja/guides/sick-or-hurt/",
                         "/ja/help/sick/",
                         "/ja/guides/earthquakes-and-heavy-snow/",
                         "/ja/help/snow-disaster/",
                         "/business/column/2026-12-21-easy-japanese-safety-instructions/",
                         "/business/?contact=hiring#contact-biz",
                         "/partners/",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")
        if "2026-12-22-multilingual-menu-pop-google-maps" in rel:
            for need in ("2026年12月22日確認",
                         "https://www.mlit.go.jp/kankocho/seisaku_seido/kihonkeikaku/inbound_kaifuku/ukeire/kankochi/annaihyoji.html",
                         "https://www.caa.go.jp/policies/policy/food_labeling/food_sanitation/allergy/",
                         "/ja/perks/",
                         "/business/?contact=ads#contact-biz",
                         "/business/#ads-perks",
                         "/partners/",
                         "/cards/lwt-card-ja.pdf",
                         '"@type":"FAQPage"'):
                if need not in text:
                    problems.append(f"{rel}: missing {need}")

# ended listings stay as notice pages, without JobPosting
archive_file = ROOT / "content/jobs_auto/archive.json"
if archive_file.exists():
    archive = json.loads(archive_file.read_text(encoding="utf-8"))
    open_ids = set()
    hw = ROOT / "content/jobs_auto/hellowork.json"
    if hw.exists():
        open_ids = {j["id"] for j in json.loads(hw.read_text(encoding="utf-8")).get("jobs", []) if j.get("status", "open") == "open"}
    for jid, job in (archive.get("jobs") or {}).items():
        if jid in open_ids:
            problems.append(f"archive.json: open listing {jid} must not stay in the ended-jobs archive")
            continue
        for lang in ("ja", "en"):
            page = SITE / lang / "jobs" / jid / "index.html"
            if not page.exists():
                problems.append(f"ended job page missing: /{lang}/jobs/{jid}/")
                continue
            html = page.read_text(encoding="utf-8")
            if "JobPosting" in html:
                problems.append(f"/{lang}/jobs/{jid}/: ended listing still has JobPosting")
            if 'content="noindex"' not in html:
                problems.append(f"/{lang}/jobs/{jid}/: ended listing must be noindex")
    live_slugs = set()
    curated_names = set()
    emp_dir = ROOT / "content/employers"
    if emp_dir.exists():
        for ef in emp_dir.glob("*.json"):
            e = json.loads(ef.read_text(encoding="utf-8"))
            name = e["name"].get("ja") if isinstance(e.get("name"), dict) else e.get("name")
            curated_names.add(re.sub(r"[\s\u3000]", "", name or ""))
    if hw.exists():
        import hashlib
        def _slug(name):
            n = re.sub(r"[\s\u3000]", "", name or "")
            return "c-" + hashlib.md5(n.encode("utf-8")).hexdigest()[:10]
        live_slugs = {_slug(j.get("employer_ja")) for j in json.loads(hw.read_text(encoding="utf-8")).get("jobs", [])}
    for slug, rec in (archive.get("companies") or {}).items():
        if slug in live_slugs:
            continue
        if re.sub(r"[\s\u3000]", "", rec.get("name") or "") in curated_names:
            continue
        for lang in LANGS:
            page = SITE / lang / "employers" / slug / "index.html"
            if not page.exists():
                problems.append(f"ended company page missing: /{lang}/employers/{slug}/")

# news reels: a different picture for every point (owner 2026-12-29)
for f in sorted((ROOT / "content" / "news").glob("*/meta.json")):
    if f.parent.name >= "2026-12-29":
        news_meta = json.loads(f.read_text(encoding="utf-8"))
        images, ig = news_meta.get("reel_images") or [], news_meta.get("ig")
        if f.parent.name >= "2027-01-03":  # only strong topics go to Instagram (owner 2027-01-02)
            if not (ig is False or (isinstance(ig, str) and ig.strip())):
                problems.append(f'news/{f.parent.name}: meta.json needs "ig": the reason it is strong for Instagram, or false')
            if not ig:
                continue  # no video, so no pictures for it
        if len(images) != 3 or len(set(images)) != 3:
            problems.append(f"news/{f.parent.name}: meta.json needs reel_images, 3 different picture prompts (one per point)")

# guide reel settings: facts-only JSON used by tools/make_guide_reel.mjs
reels_dir = ROOT / "content" / "reels"
if reels_dir.exists():
    for f in sorted(reels_dir.glob("*.json")):
        try:
            cfg = json.loads(f.read_text(encoding="utf-8"))
        except ValueError as e:
            problems.append(f"reels/{f.name}: invalid JSON ({e})")
            continue
        slug = cfg.get("guide")
        if not cfg.get("map") and slug != f.stem and not ((cfg.get("versus") or cfg.get("talk") or cfg.get("explain") or cfg.get("race") or cfg.get("places") or cfg.get("rank") or cfg.get("cities")) and cfg.get("id") == f.stem):  # versus, talk and map reels can have their own id
            problems.append(f"reels/{f.name}: guide must match the file name")
        if not slug or not (ROOT / "content" / "guides" / slug).is_dir():
            problems.append(f"reels/{f.name}: guide folder content/guides/{slug} is missing")
        if cfg.get("versus"):  # 3D comparison (tools/versus_reel.mjs): no AI pictures, prices from the guide's own table
            v = cfg["versus"]
            if cfg.get("ai") or cfg.get("images") or cfg.get("scenes"):
                problems.append(f"reels/{f.name}: a versus reel must not have ai, images or scenes")
            for key in ("hook_easy", "cta", "points") + (("sources",) if cfg.get("id") else ()):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            now = None
            for s in v.get("shots") or []:
                if s.get("type") == "round":
                    now = s["amounts"]
                    if v.get("fees") == "online-fee" and tuple(now) not in onlinefee.FEES:
                        problems.append(f"reels/{f.name}: {now} is not in tools/onlinefee.py")
                elif s.get("type") == "result" and (not now or abs(s.get("diff", -1) - abs(now[0] - now[1])) > 1e-6 or now[s["win"]] != (max if s.get("more") else min)(now)):
                    problems.append(f"reels/{f.name}: result does not match {now}")
            continue
        if cfg.get("cities"):  # the same pay in several cities (tools/cities_reel.mjs)
            c = cfg["cities"]
            if not c.get("credit", "").startswith("Example") or len(c.get("expect", [])) != len(c["sides"]) or not cfg.get("sources") or any(not s.get("easy") for s in c["shots"]):
                problems.append(f"reels/{f.name}: cities needs a credit that starts with Example, expect for every city, sources, and easy on every shot")
            continue
        if cfg.get("rank"):  # world map and a TOP 10 board (tools/rank_reel.mjs)
            if not cfg["rank"].get("credit") or not cfg["rank"]["board"].get("source") or any(not x.get("easy") for x in cfg["rank"]["board"]["rows"]):
                problems.append(f"reels/{f.name}: a ranking reel needs its credit, the board's source and easy names")
            for key in ("hook_easy", "cta", "cta_lines", "points", "sources"):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            continue
        if cfg.get("places"):  # satellite map, photos and a table of towns (tools/places_reel.mjs)
            for key in ("hook_easy", "cta", "cta_lines", "points", "sources"):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            if not cfg["places"].get("credit") or any(not s.get("easy") or not s.get("lines") for s in cfg["places"].get("shots") or [{}]):
                problems.append(f"reels/{f.name}: a places reel needs its credit, and every shot its easy text and lines")
            continue
        if cfg.get("race"):  # three vehicles and their costs (tools/race_reel.mjs): sums are checked there, sources needed
            for key in ("hook_easy", "cta", "cta_lines", "points", "sources"):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            for s in cfg["race"].get("shots") or []:
                if not (s.get("easy") or s.get("items")) or (s.get("type") == "count" and not s.get("fact")):
                    problems.append(f"reels/{f.name}: every race shot needs easy text, and every count its sums (fact)")
            continue
        if cfg.get("explain"):  # our worker and glowing drawings explain numbers (tools/explain_reel.mjs)
            if not cfg.get("sources"):
                problems.append(f"reels/{f.name}: an explain reel needs its official sources")
            if not cfg["explain"].get("shots") or any(not x.get("easy") for q in cfg["explain"]["shots"] for x in q.get("lines") or [{}]):
                problems.append(f"reels/{f.name}: every line of an explain reel needs its words and easy text")
            continue
        if cfg.get("talk"):  # things that talk (tools/talk_reel.mjs): own 3D models, facts from the guide
            if cfg.get("ai") or cfg.get("images") or cfg.get("scenes"):
                problems.append(f"reels/{f.name}: a talk reel must not have ai, images or scenes")
            for key in ("hook_easy", "cta", "cta_lines", "points", "sources"):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            for s in cfg["talk"].get("shots") or []:
                if any(not x.get(k) for x in s.get("lines") or [{}] for k in ("voice", "title", "easy")):
                    problems.append(f"reels/{f.name}: every line needs voice, title and easy")
            continue
        if cfg.get("map"):  # real terrain (tools/map_reel.mjs): no AI pictures, credit and sources needed
            if cfg.get("id") != f.stem:
                problems.append(f"reels/{f.name}: id must be the file name")
            if cfg.get("ai") or cfg.get("images") or cfg.get("scenes"):
                problems.append(f"reels/{f.name}: a map reel must not have ai, images or scenes")
            for key in ("hook_easy", "cta", "cta_lines", "points", "sources"):
                if not cfg.get(key):
                    problems.append(f"reels/{f.name}: missing '{key}'")
            if not cfg["map"].get("credit"):
                problems.append(f"reels/{f.name}: map.credit (the sources of the maps) is missing")
            ranked = [s["card"] for s in cfg["map"].get("shots") or [] if (s.get("card") or {}).get("v")]  # companies with their pay: right order, same list, not an advertisement
            if ranked:
                up = sorted(ranked, key=lambda c: c["rank"])
                if [c["v"] for c in up] != sorted((c["v"] for c in up), reverse=True):
                    problems.append(f"reels/{f.name}: the ranks do not match the amounts")
                rows = next((s["table"]["rows"] for s in cfg["map"]["shots"] if s.get("table")), [])
                if sorted((r[0], r[1], r[3]) for r in rows) != sorted((str(c["rank"]), c["name"], f"¥{c['v']:,}") for c in up):
                    problems.append(f"reels/{f.name}: the table is not the same as the cards")
                if "Not an advertisement" not in cfg["map"]["credit"]:
                    problems.append(f"reels/{f.name}: the credit must say Not an advertisement")
            hired = [s["card"]["name"] for s in cfg["map"].get("shots") or [] if (s.get("card") or {}).get("need")]  # companies with the Japanese they ask for
            if hired:
                listed = {r[1] for s in cfg["map"]["shots"] if s.get("table") for r in s["table"]["rows"]}
                if set(hired) - listed or "Not an advertisement" not in cfg["map"]["credit"]:
                    problems.append(f"reels/{f.name}: every company card must be in the table, and the credit must say Not an advertisement")
            continue
        if cfg.get("scenes"):  # motion graphics (tools/motion_reel.mjs): no AI footage
            if cfg.get("ai") or cfg.get("video"):
                problems.append(f"reels/{f.name}: a reel with scenes must not have ai or video")
            for s in cfg["scenes"]:
                if s.get("type") not in ("flip", "grid", "amount", "rows", "art", "photo"):
                    problems.append(f"reels/{f.name}: unknown scene type {s.get('type')}")
            for key in ("hook_easy", "cta"):
                if not str(cfg.get(key) or "").strip():
                    problems.append(f"reels/{f.name}: missing '{key}'")
            continue
        for key in ("hook_easy", "cta"):
            if not str(cfg.get(key) or "").strip():
                problems.append(f"reels/{f.name}: missing '{key}'")
        if cfg.get("ai") is not True:
            problems.append(f"reels/{f.name}: ai must be true for fal.ai pictures")
        if not cfg.get("posted"):  # one picture per scene (owner 2026-12-29); older reels used one clip
            images = cfg.get("images") or []
            if len(images) != len(cfg.get("points") or []) + 2 or len(set(images)) != len(images):
                problems.append(f"reels/{f.name}: images needs one different prompt for every scene (hook, each point, end)")
        hook = cfg.get("hook")
        if not isinstance(hook, list) or not (1 <= len(hook) <= 2) or not all(isinstance(x, str) and x.strip() for x in hook):
            problems.append(f"reels/{f.name}: hook must be 1 or 2 non-empty lines")
        elif any(len(x) > 28 for x in hook):
            problems.append(f"reels/{f.name}: each hook line must be 28 characters or fewer")
        points = cfg.get("points")
        if not isinstance(points, list) or len(points) != 3:
            problems.append(f"reels/{f.name}: points must be 3 items")
        else:
            for i, p in enumerate(points, 1):
                if not isinstance(p, dict) or not str(p.get("en") or "").strip() or not str(p.get("easy") or "").strip():
                    problems.append(f"reels/{f.name}: point {i} needs en and easy")
                elif len(str(p.get("en"))) > 110:
                    problems.append(f"reels/{f.name}: point {i} en is too long for the reel card")

# weekly news reel (Sunday): three of our own articles from the last 4 weeks, each with its own real photo
for f in sorted((reels_dir / "weekly").glob("*.json")):
    cfg = json.loads(f.read_text(encoding="utf-8"))
    items = cfg.get("items") or []
    if cfg.get("week") != f.stem or len(items) != 3:
        problems.append(f"reels/weekly/{f.name}: week must match the file name and there must be 3 items")
    if len({x.get("news") for x in items}) != len(items):
        problems.append(f"reels/weekly/{f.name}: the same article is used twice")
    pics = [cfg.get("open_photo")] + [x.get("photo") for x in items]
    if len(set(pics)) != len(pics) or not all(p and (ROOT / "content/photos/tall" / f"{p}.jpg").exists() for p in pics):
        problems.append(f"reels/weekly/{f.name}: every scene needs a different photo from content/photos/tall")
    for x in items:
        nid = str(x.get("news") or "")
        if not (ROOT / "content/news" / nid / "meta.json").exists():
            problems.append(f"reels/weekly/{f.name}: news article {nid} is missing")
        elif not 0 <= (datetime.date.fromisoformat(f.stem) - datetime.date.fromisoformat(nid[:10])).days <= 28:
            problems.append(f"reels/weekly/{f.name}: {nid} is too old for this week's news")
        if not (x.get("title") and x.get("easy") and x.get("en")):
            problems.append(f"reels/weekly/{f.name}: {nid} needs title, easy and en")

for slug in ("pension-lump-sum", "moving-out", "nursery-and-school", "pregnancy-and-birth",
             "owning-a-car", "my-number-card", "bringing-family-to-japan", "dentist-and-pharmacy",
             "permanent-residence", "sending-money-abroad"):
    if not (ROOT / "content" / "reels" / f"{slug}.json").exists():
        problems.append(f"reels/{slug}.json: missing")

# news and guide pages: share, follow and next-help CTAs
for lang in LANGS:
    news_root = SITE / lang / "news"
    if news_root.exists():
        news_list = news_root / "index.html"
        if news_list.exists():
            html = news_list.read_text(encoding="utf-8")
            for need in ('class="sect share"', 'data-cta="share_facebook"', 'data-cta="share_copy"',
                         'data-cta="share_native"', 'data-cta="follow_facebook"'):
                if need not in html:
                    problems.append(f"{lang}/news/index.html: missing {need}")
        for sample in sorted(news_root.glob("*/index.html")):
            html = sample.read_text(encoding="utf-8")
            rel = sample.relative_to(SITE).as_posix()
            for need in ('class="sect share"', 'data-share-net="facebook"', 'data-cta="share_facebook"',
                         'data-cta="share_copy"', 'data-cta="share_native"', 'data-cta="share_line"',
                         'data-cta="follow_facebook"', 'data-cta="news_help"'):
                if need not in html:
                    problems.append(f"{rel}: missing {need}")
    help_root = SITE / lang / "help"
    if help_root.exists():
        for sample in [help_root / "index.html", *sorted(help_root.glob("*/index.html"))]:
            if not sample.exists():
                problems.append(f"{sample.relative_to(SITE).as_posix()}: missing")
                continue
            html = sample.read_text(encoding="utf-8")
            rel = sample.relative_to(SITE).as_posix()
            for need in ('class="sect share"', 'data-cta="share_facebook"', 'data-cta="share_line"',
                         'data-cta="share_copy"', 'data-cta="share_native"', 'data-cta="follow_facebook"'):
                if need not in html:
                    problems.append(f"{rel}: missing {need}")
    for slug in ("driving-in-snow", "tet-2027-in-toyama", "passport-renewal-loss", "heavy-snow-trains-buses-roads",
                 "nursery-and-school", "pregnancy-and-birth", "owning-a-car", "my-number-card",
                 "bringing-family-to-japan", "dentist-and-pharmacy", "permanent-residence", "sending-money-abroad"):
        page = SITE / lang / "guides" / slug / "index.html"
        if not page.exists():
            problems.append(f"/{lang}/guides/{slug}/: missing")
            continue
        html = page.read_text(encoding="utf-8")
        rel = page.relative_to(SITE).as_posix()
        for need in ('class="sect share"', 'data-share-net="line"', 'data-cta="share_line"',
                     'data-cta="share_copy"', 'data-cta="guide_more"', 'data-cta="guide_help"',
                     'data-cta="follow_facebook"'):
            if need not in html:
                problems.append(f"{rel}: missing {need}")
        if 'id="h-share"' in html and "Share this guide" not in html and lang == "en":
            problems.append(f"{rel}: guide share heading must say Share this guide")

# list and Japanese pages that Wave 7 adds share and follow to
for lang in LANGS:
    for rel, heading in (
        (f"{lang}/students/index.html", None),
        (f"{lang}/guides/index.html", None),
        (f"{lang}/jobs/index.html", None),
    ):
        page = SITE / rel
        if not page.exists():
            problems.append(f"{rel}: missing")
            continue
        html = page.read_text(encoding="utf-8")
        for need in ('class="sect share"', 'data-share-net="facebook"', 'data-cta="share_facebook"',
                     'data-share-net="line"', 'data-cta="share_line"', 'data-cta="share_copy"',
                     'data-cta="share_native"', 'data-cta="follow_facebook"'):
            if need not in html:
                problems.append(f"{rel}: missing {need}")
        if lang == "en" and "Share this page" not in html:
            problems.append(f"{rel}: page share heading must say Share this page")

for rel, heading in (
    ("about/index.html", "このページをシェア"),
    ("partners/index.html", "このページをシェア"),
    ("business/index.html", "このページを共有する"),
    ("business/column/index.html", "このページを共有する"),
):
    page = SITE / rel
    if not page.exists():
        problems.append(f"{rel}: missing")
        continue
    html = page.read_text(encoding="utf-8")
    for need in ('class="sect share"', 'data-cta="share_facebook"', 'data-cta="share_line"',
                 'data-cta="share_copy"', 'data-cta="share_native"', 'data-cta="follow_facebook"', heading):
        if need not in html:
            problems.append(f"{rel}: missing {need}")
col_share_root = SITE / "business" / "column"
if col_share_root.exists():
    for sample in sorted(col_share_root.glob("*/index.html")):
        html = sample.read_text(encoding="utf-8")
        rel = sample.relative_to(SITE).as_posix()
        for need in ('class="sect share"', 'data-cta="share_facebook"', 'data-cta="share_line"',
                     'data-cta="share_copy"', 'data-cta="share_native"', 'data-cta="follow_facebook"',
                     "このページを共有する"):
            if need not in html:
                problems.append(f"{rel}: missing {need}")

# first-visit paths from SNS and poster QR: language chips and this season's guides
import datetime
from zoneinfo import ZoneInfo
_month = datetime.datetime.now(ZoneInfo("Asia/Tokyo")).month
if _month in (12, 1, 2):
    _now = ["heavy-snow-trains-buses-roads", "driving-in-snow", "tet-2027-in-toyama",
            "passport-renewal-loss", "moving-out", "pension-lump-sum"]
elif _month in (3, 4):
    _now = ["moving-out", "moving-procedures", "pension-lump-sum", "tax-return",
            "passport-renewal-loss", "garbage-sorting"]
else:
    _now = []
for lang in LANGS:
    home = SITE / lang / "index.html"
    guides = SITE / lang / "guides" / "index.html"
    if home.exists():
        html = home.read_text(encoding="utf-8")
        for need in ('data-cta="home_lang_vi"', 'data-cta="home_guides_list"', 'class="now-guides"'):
            if need not in html:
                problems.append(f"{lang}/index.html: missing {need}")
        for slug in _now:
            if f'href="/{lang}/guides/{slug}/"' not in html or f'data-cta="home_now_{slug.replace("-", "_")}"' not in html:
                problems.append(f"{lang}/index.html: missing now-guide {slug}")
    if guides.exists():
        html = guides.read_text(encoding="utf-8")
        for need in ('data-cta="guides_lang_vi"', 'class="now-guides"', 'data-cta="guides_search"'):
            if need not in html:
                problems.append(f"{lang}/guides/index.html: missing {need}")
        for slug in _now:
            if f'data-cta="guides_now_{slug.replace("-", "_")}"' not in html:
                problems.append(f"{lang}/guides/index.html: missing now-guide {slug}")

# SNS share cards: required OGP on home, life guides, /jobs/, /perks/, /my/, /partners/ and business columns
OG_TITLE_MAX = 110
OG_DESC_MAX = 220
OG_GENERIC = ("/img/og-default.png", "/img/og-guides.png")


def _meta(html, *, prop=None, name=None):
    key = f'property="{prop}"' if prop else f'name="{name}"'
    m = re.search(rf'<meta {key} content="([^"]*)">', html)
    return m.group(1).strip() if m else ""


og_targets = []
for lang in LANGS:
    og_targets.append(SITE / lang / "index.html")
    og_targets.append(SITE / lang / "jobs" / "index.html")
    og_targets.append(SITE / lang / "perks" / "index.html")
    og_targets.append(SITE / lang / "students" / "index.html")
    og_targets.append(SITE / lang / "guides" / "index.html")
    og_targets.append(SITE / lang / "news" / "index.html")
    for slug in ("owning-a-car", "my-number-card", "bringing-family-to-japan", "dentist-and-pharmacy",
                 "permanent-residence", "sending-money-abroad"):
        og_targets.append(SITE / lang / "guides" / slug / "index.html")
    guides_root = SITE / lang / "guides"
    if guides_root.exists():
        og_targets.extend(sorted(p for p in guides_root.glob("*/index.html")))
    og_targets.append(SITE / lang / "help" / "index.html")
    help_root = SITE / lang / "help"
    if help_root.exists():
        og_targets.extend(sorted(p for p in help_root.glob("*/index.html")))
    news_root = SITE / lang / "news"
    if news_root.exists():
        og_targets.extend(sorted(p for p in news_root.glob("*/index.html")))
og_targets += [SITE / "my" / "index.html", SITE / "partners" / "index.html", SITE / "business" / "column" / "index.html",
               SITE / "about" / "index.html", SITE / "business" / "index.html", SITE / "poster" / "index.html",
               SITE / "yado-app" / "index.html"]
col_root = SITE / "business" / "column"
if col_root.exists():
    og_targets.extend(sorted(p for p in col_root.glob("*/index.html")))

for page in og_targets:
    rel = page.relative_to(SITE).as_posix() if page.exists() else str(page)
    if not page.exists():
        problems.append(f"{rel}: OGP target page is missing")
        continue
    html = page.read_text(encoding="utf-8")
    vals = {
        "og:title": _meta(html, prop="og:title"),
        "og:description": _meta(html, prop="og:description"),
        "og:image": _meta(html, prop="og:image"),
        "og:url": _meta(html, prop="og:url"),
        "og:type": _meta(html, prop="og:type"),
        "twitter:card": _meta(html, name="twitter:card"),
        "twitter:title": _meta(html, name="twitter:title"),
        "twitter:description": _meta(html, name="twitter:description"),
        "twitter:image": _meta(html, name="twitter:image"),
    }
    for key, value in vals.items():
        if not value:
            problems.append(f"{rel}: missing or empty {key}")
    if vals["og:title"] and len(vals["og:title"]) > OG_TITLE_MAX:
        problems.append(f"{rel}: og:title is too long ({len(vals['og:title'])} > {OG_TITLE_MAX})")
    if vals["og:description"] and len(vals["og:description"]) > OG_DESC_MAX:
        problems.append(f"{rel}: og:description is too long ({len(vals['og:description'])} > {OG_DESC_MAX})")
    if vals["twitter:title"] and len(vals["twitter:title"]) > OG_TITLE_MAX:
        problems.append(f"{rel}: twitter:title is too long ({len(vals['twitter:title'])} > {OG_TITLE_MAX})")
    if vals["twitter:description"] and len(vals["twitter:description"]) > OG_DESC_MAX:
        problems.append(f"{rel}: twitter:description is too long ({len(vals['twitter:description'])} > {OG_DESC_MAX})")
    if vals["twitter:title"] and vals["og:title"] and vals["twitter:title"] != vals["og:title"]:
        problems.append(f"{rel}: twitter:title must match og:title")
    if vals["twitter:description"] and vals["og:description"] and vals["twitter:description"] != vals["og:description"]:
        problems.append(f"{rel}: twitter:description must match og:description")
    if vals["twitter:image"] and vals["og:image"] and vals["twitter:image"] != vals["og:image"]:
        problems.append(f"{rel}: twitter:image must match og:image")
    if vals["og:title"].endswith(" | Live & Work Toyama"):
        problems.append(f"{rel}: og:title should not repeat the site name")
    img = vals["og:image"]
    if img:
        path = img.split("liveworktoyama.com", 1)[-1] if "liveworktoyama.com" in img else img
        if not path.startswith("/"):
            problems.append(f"{rel}: og:image must be a site path or absolute site URL")
        else:
            local = SITE / path.lstrip("/")
            if not local.is_file():
                problems.append(f"{rel}: og:image file is missing ({path})")
            if any(path.endswith(g) or path == g for g in OG_GENERIC):
                problems.append(f"{rel}: og:image is a generic fallback ({path})")
    if vals["twitter:card"] and vals["twitter:card"] != "summary_large_image":
        problems.append(f"{rel}: twitter:card must be summary_large_image")

# the company PDF must show the same prices as /business/ (run tools/make_service_guide.py after a change)
guide_src = (ROOT / "tools/make_service_guide.py").read_text(encoding="utf-8")
biz_text = re.sub(r"<[^>]+>", "", (ROOT / "content/pages-ja/business.html").read_text(encoding="utf-8"))
for price in set(re.findall(r"\d[\d,]*,000円", guide_src)):
    if price not in biz_text and not (price == "10,000円" and "1万円" in biz_text):
        problems.append(f"tools/make_service_guide.py: {price} is not on /business/")

# one name per language for the prefecture's consultation center (076-441-6330), so it does not look like several offices
OLD_CENTER = re.compile(r"One-Stop Consultation Center|[Tt]rung tâm (?:tư vấn )?một cửa|[Pp]usat (?:Konsultasi )?(?:Satu Atap|Terpadu)")
for f in (ROOT / "content").rglob("*"):
    if f.suffix in (".md", ".json") and "jobs_auto" not in f.parts and OLD_CENTER.search(f.read_text(encoding="utf-8")):
        problems.append(f"{f.relative_to(ROOT)}: use the center's one name (Toyama Foreign Resident Support Center / "
                        "Trung tâm hỗ trợ người nước ngoài tỉnh Toyama / Pusat Dukungan Warga Asing Prefektur Toyama)")

if problems:
    print("\n".join(problems))
    print(f"\nFAILED: {len(problems)} problem(s)")
    sys.exit(1)
print(f"OK: {len(pages)} pages checked")
