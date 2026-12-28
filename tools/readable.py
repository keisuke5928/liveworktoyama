"""Makes article text easier to scan, the same way on every news article, guide and employer column (2026-12-22).

The source text in content/ stays as it is. When a page is built:
1. "label: text" at the start of a list item -> the label is bold
2. a paragraph with many sentences -> short paragraphs of two sentences
3. "Who this is for: ... First: ..." (rule 5-10) -> two labelled rows on top of the summary
4. "3 Japanese words" -> its own card, after "What this means for you"
5. outings with a facts box at the top (at_a_glance): the same facts are not repeated in the text
"""
import html
import re

LABEL_JA = re.compile(r"^([^:：。！？!?\[\]<>*]{1,30})：(?=\S)")
LABEL = re.compile(r"^([^:：.。!?\[\]<>*]{1,48}): (?=\S)")
WORD = re.compile(r"^([^\s—]*[ぁ-んァ-ヶ一-龥][^—<>*\[\]]{0,70}?)\s*— ")
WHO = re.compile(r"^(対象|だれ|Who this is for|Dành cho|Untuk siapa)[:：]\s*(.+?)\s*(まず|First|Việc làm trước|Langkah pertama)[:：]\s*(.+)$")
GLANCE_H = re.compile(r"^(?:At a glance|ひと目で ?わかる|かんたんに|Thông tin nhanh|Tóm tắt nhanh|Info singkat|Ringkasan|Sekilas)$")
WORDS_H = re.compile(r"3 Japanese words|きょうの ことば|今日の3語|3 từ tiếng Nhật|3 kata")
ABBR = re.compile(r"(?:\b(?:No|Mr|Ms|Mrs|Dr|St|vs|etc|approx|Jl|Rp|a\.m|p\.m|e\.g|i\.e)\.|\b\d+\.)$", re.I)


def is_label(x):
    """A real label: no web address, no half-open bracket or quote, not "... (e.g.:"."""
    pairs = ("（）", "()", "「」", "『』")
    return ("http" not in x and "—" not in x and x.count('"') % 2 == 0 and not re.search(r"(?:例|れい)$", x)
            and all(x.count(a) == x.count(b) for a, b in pairs))


def bold_label(s):
    """"Deadline: March 31" -> "**Deadline**: March 31". Leaves items that already start bold."""
    for rx in (WORD, LABEL_JA, LABEL):
        m = rx.match(s)
        if m and is_label(m.group(1)):
            return f"**{m.group(1)}**{s[m.end(1):]}"
    return s


def split_sentences(s):
    """Sentences of plain or inline-HTML text; never cuts inside brackets, links or tags."""
    out, cur, depth, i = [], "", 0, 0
    while i < len(s):
        c = s[i]
        cur += c
        if c in "（(「『[<":
            depth += 1
        elif c in "）)」』]>":
            depth = max(0, depth - 1)
        end = c in "。！？" or (c in ".!?" and re.match(r"\s+[\"“]?[A-ZÀ-ỸĐ\[]", s[i + 1:]) and not ABBR.search(cur))
        if end and depth == 0 and cur.count("<a ") == cur.count("</a>") and cur.count("<strong>") == cur.count("</strong>") and cur.count("**") % 2 == 0:
            out.append(cur.strip())
            cur = ""
        i += 1
    if cur.strip():
        out.append(cur.strip())
    return out


def short_paragraphs(s, cjk):
    """[paragraph] or, when it is long, groups of two sentences."""
    visible = re.sub(r"<[^>]+>|\]\([^)]*\)", "", s)
    parts = split_sentences(s)
    if len(visible) <= (90 if cjk else 230) or len(parts) < 3:
        return [s]
    groups = [parts[i:i + 2] for i in range(0, len(parts), 2)]
    return [("" if cjk else " ").join(g) for g in groups]


def blocks(bl, lang):
    out = []
    for kind, val in bl:
        if kind in ("ol", "ul"):
            out.append((kind, [bold_label(x) for x in val]))
        elif kind == "p":
            out.extend(("p", x) for x in short_paragraphs(val, lang == "ja"))
        else:
            out.append((kind, val))
    return out


def take_words(bl):
    """(blocks without the "3 words" section, that section's blocks or [])"""
    for i, (kind, val) in enumerate(bl):
        if kind == "h2" and WORDS_H.search(val):
            j = next((k for k in range(i + 1, len(bl)) if bl[k][0] == "h2"), len(bl))
            return bl[:i] + bl[j:], bl[i:j]
    return bl, []


def drop_glance(bl):
    """Outings: the first section repeats the facts box at the top of the page, so it is left out."""
    if bl and bl[0][0] == "h2" and GLANCE_H.match(bl[0][1]):
        j = next((k for k in range(1, len(bl)) if bl[k][0] == "h2"), len(bl))
        return bl[j:]
    return bl


def take_who(bl):
    """(rows for "who" and "first", the other blocks)"""
    if bl and bl[0][0] == "ol" and bl[0][1]:
        m = WHO.match(bl[0][1][0])
        if m:
            rest = [("ol", bl[0][1][1:])] if len(bl[0][1]) > 1 else []
            return [(m.group(1), m.group(2)), (m.group(3), m.group(4))], rest + bl[1:]
    return [], bl


def who_html(rows, inline):
    return '<dl class="who">' + "".join(f"<div><dt>{inline(k)}</dt><dd>{inline(v)}</dd></div>" for k, v in rows) + "</dl>" if rows else ""


def column(body):
    """Employer columns are written in HTML. Returns (html, [(id, heading)]). The text itself does not change."""
    faq_i = body.find("<h2>よくある質問</h2>")
    src_i = body.rfind("<h2>出典")
    note_i = body.rfind('<p class="note">')
    end = src_i if src_i > 0 else len(body)
    faq = body[faq_i:end] if 0 < faq_i < end else ""
    main = body[:faq_i] if faq else body[:end]
    src = body[src_i:note_i if note_i > src_i else len(body)] if src_i > 0 else ""
    note = body[note_i:] if src and note_i > src_i else ""
    m = re.match(r"\s*<p>対象：(.+?。)まず：(.+?。)(.*?)</p>", main, re.S)
    if m:
        extra = f"<p>{m.group(3)}</p>" if m.group(3).strip() else ""
        main = ('<div class="box short">' + who_html([("対象", m.group(1)), ("まず", m.group(2))], lambda x: x) + extra + "</div>" + main[m.end():])
    main = re.sub(r"<p>(.+?)</p>", lambda p: "\n".join(f"<p>{x}</p>" for x in short_paragraphs(p.group(1), True)), main, flags=re.S)
    main = re.sub(r"<li>([^：。<>]{1,30})：(?=[^<\s])", lambda x: f"<li><strong>{x.group(1)}</strong>：" if is_label(x.group(1)) else x.group(0), main)
    toc = []

    def head(h):
        toc.append((f"c{len(toc) + 1}", html.unescape(re.sub(r"<[^>]+>", "", h.group(1)))))
        return f'<h2 id="{toc[-1][0]}" tabindex="-1">{h.group(1)}</h2>'
    main = re.sub(r"<h2>(.*?)</h2>", head, main)
    if faq:
        qa = re.findall(r"<h2>(.*?)</h2>(.*?)(?=<h2>|$)", faq, re.S)[1:]
        toc.append(("faq", "よくある質問"))
        faq = ('<h2 id="faq" tabindex="-1">よくある質問</h2>'
               + "".join(f'<details class="faq"><summary>{q}</summary>{a.strip()}</details>' for q, a in qa))
    if src:
        src = f'<section class="src">{src}</section>'
    return f'<div class="prose">{main}{faq}</div>{src}{note}', toc
