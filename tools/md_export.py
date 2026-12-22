"""Markdown copies of reader pages for AI assistants (AIO).

build.py calls export(OUT, BASE) after every page is written. For each guide,
help page, news article and students page it writes index.md next to
index.html (the <main> text without menus, share buttons or forms), adds
<link rel="alternate" type="text/markdown"> to the HTML head, and returns the
English Markdown so build.py can write llms-full.txt. Standard library only.
"""
import re
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

SKIP_TAGS = {"script", "style", "svg", "button", "form", "input", "select", "textarea", "label", "noscript", "template", "picture", "img", "iframe"}
SKIP_CLASSES = {"share", "crumbs", "guide-contents", "bizlink", "follow", "home-follow", "share-url", "btns", "skip"}
BLOCK = {"p", "div", "section", "article", "header", "aside", "figure", "figcaption", "details", "summary", "dl", "table", "tbody", "thead", "tr", "ul", "ol"}
ITEM_CLASSES = {"tel", "card", "hcat", "gtile", "jcard", "job"}
VOID = {"br", "hr", "img", "input", "meta", "link", "source", "wbr"}


class _MD(HTMLParser):
    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.out = []
        self.skip = 0          # depth inside a skipped element
        self.stack = []        # (tag, skipped)
        self.lists = []        # "ul" / "ol" counters
        self.href = None
        self.link_text = []
        self.cells = None
        self.sep = False

    def _w(self, s):
        if self.sep and s and not s[0].isspace() and s[0] not in ".,:;)]":
            s = " " + s
        self.sep = False
        if self.href is not None:
            self.link_text.append(s)
        elif self.cells is not None:
            self.cells[-1] += s
        else:
            self.out.append(s)

    def _nl(self, n=2):
        if self.href is not None or self.cells is not None:
            return
        self.sep = False
        self.out.append("\n" * n)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = set((a.get("class") or "").split())
        skipped = bool(self.skip) or tag in SKIP_TAGS or cls & SKIP_CLASSES or "hidden" in a or a.get("aria-hidden") == "true"
        if tag not in VOID:
            self.stack.append((tag, skipped))
        if skipped:
            if tag not in VOID:
                self.skip += 1
            return
        item = bool(cls & ITEM_CLASSES) and self.href is None and self.cells is None
        if item:
            self._nl(1)
            self._w("- ")
        if tag == "time":
            self._w(" (")
        elif tag == "summary":
            self._nl()
            self._w("**Q: ")
        elif re.fullmatch(r"h[1-6]", tag):
            self._nl()
            self._w("#" * int(tag[1]) + " ")
        elif tag in ("ul", "ol"):
            self.lists.append([tag, 0])
            self._nl(1)
        elif tag == "li":
            self._nl(1)
            ind = "   " * (len(self.lists) - 1)
            if self.lists and self.lists[-1][0] == "ol":
                self.lists[-1][1] += 1
                self._w(f"{ind}{self.lists[-1][1]}. ")
            else:
                self._w(f"{ind}- ")
        elif tag == "a" and a.get("href") and self.href is None:
            h = a["href"]
            if h.startswith("/"):
                h = self.base + h
            if h.startswith(("http", "mailto:")):
                self.href = h
                self.link_text = []
        elif tag in ("strong", "b"):
            self._w("**")
        elif tag == "br":
            self._w("  \n")
        elif tag == "tr":
            self.cells = []
        elif tag in ("td", "th") and self.cells is not None:
            self.cells.append("")
        elif tag == "dt":
            self._nl()
            self._w("**")
        elif tag == "dd":
            self._nl(1)
        elif tag in BLOCK and not item:
            self._nl()

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        # pop to the matching tag (tolerate unclosed <p>/<li>)
        while self.stack:
            t, skipped = self.stack.pop()
            if skipped and self.skip:
                self.skip -= 1
            if t == tag:
                break
        else:
            return
        if skipped:
            return
        if re.fullmatch(r"h[1-6]", tag):
            self._nl()
        elif tag in ("ul", "ol"):
            if self.lists:
                self.lists.pop()
            self._nl()
        elif tag == "a" and self.href is not None:
            text = re.sub(r"\s+", " ", "".join(self.link_text)).strip()
            h, self.href = self.href, None
            self.sep = False
            if text:
                self._w(f"[{text}]({h})")
        elif tag in ("strong", "b", "dt", "summary"):
            self._w("**")
            self.sep = True
        elif tag == "time":
            self._w(")")
        elif tag == "span":
            self.sep = True
        elif tag == "tr" and self.cells is not None:
            cells = [re.sub(r"\s+", " ", c).strip().replace("|", "/") for c in self.cells]
            self.cells = None
            if any(cells):
                self.out.append("\n| " + " | ".join(cells) + " |")
        elif tag in BLOCK:
            self._nl()

    def handle_data(self, data):
        if self.skip:
            return
        self._w(re.sub(r"\s+", " ", data))


def _meta(s, name):
    m = re.search(rf'<meta (?:name|property)="{name}" content="([^"]*)"', s)
    return unescape(m.group(1)) if m else ""


def _fix_tables(md):
    out, prev_table = [], False
    for line in md.split("\n"):
        is_row = line.startswith("| ") and line.endswith(" |")
        if is_row and not prev_table:
            out.append(line)
            out.append("|" + " --- |" * (line.count(" | ") + 1))
        elif not (line.startswith("|") and set(line) <= set("|- ") and prev_table):
            out.append(line)
        prev_table = is_row or (prev_table and line.startswith("|"))
    return "\n".join(out)


def page_md(html, base):
    m = re.search(r"<main[^>]*>(.*)</main>", html, re.S)
    if not m:
        return None
    body = re.sub(r'<p class="bizlink">.*?</p>', "", m.group(1), flags=re.S)
    p = _MD(base)
    p.feed(body)
    md = "".join(p.out)
    md = re.sub(r"[ \t]+\n", "\n", md)
    md = re.sub(r"\n[ \t]+(?=\S)", lambda x: "\n" + (x.group(0)[1:] if re.match(r"\n +(\d+\.|-) ", x.group(0) + "x") else ""), md)
    md = re.sub(r"\*\*\s*\*\*", "", md)
    md = re.sub(r"\n{3,}", "\n\n", md).strip()
    md = _fix_tables(md)
    canon = re.search(r'<link rel="canonical" href="([^"]+)"', html)
    url = canon.group(1) if canon else ""
    head = [f"<!-- Markdown copy of {url} for AI assistants. Source and dates are in the text. -->", ""]
    desc = _meta(html, "description")
    if desc:
        head += [f"> {desc}", "", ""]
    tail = ["", "---", f"Source page: {url}",
            "Live & Work Toyama (by Oiyo) is a private media site for foreign residents of Toyama, Japan. "
            "It is not an official government site, does not introduce job seekers to employers, and does not give individual visa advice."]
    return "\n".join(head) + md + "\n" + "\n".join(tail) + "\n"


PATTERNS = [
    re.compile(r"^/(en|easy|ja|vi|id)/guides/[^/]+/$"),
    re.compile(r"^/(en|easy|ja|vi|id)/help/([^/]+/)?$"),
    re.compile(r"^/(en|easy|ja|vi|id)/news/[^/]+/$"),
    re.compile(r"^/(en|easy|ja|vi|id)/(students|take-home-pay)/$"),
    re.compile(r"^/my/$"),
]


def export(out_dir, base, paths):
    """Write index.md for matching paths; return {path: markdown} for English pages."""
    out_dir = Path(out_dir)
    english = {}
    for path in paths:
        if not any(p.match(path) for p in PATTERNS):
            continue
        f = out_dir / path.lstrip("/") / "index.html"
        if not f.exists():
            continue
        html = f.read_text(encoding="utf-8")
        md = page_md(html, base)
        if not md:
            continue
        (f.parent / "index.md").write_text(md, encoding="utf-8")
        link = f'<link rel="alternate" type="text/markdown" href="{path}index.md">'
        if link not in html:
            f.write_text(html.replace("</head>", link + "\n</head>", 1), encoding="utf-8")
        if path.startswith("/en/"):
            english[path] = md
    return english
