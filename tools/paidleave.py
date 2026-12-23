"""Paid leave (yukyu) calculator: /<lang>/paid-leave/ (2026-12-23). Texts and the table of days: content/paidleave.json.

compute() is the same calculation as static/assets/paidleave.js (tools/paidleave_test.mjs compares them).
The table is in the HTML, so the page is useful without JavaScript. The date the visitor types never leaves the browser.
"""
import datetime as dt
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
D = json.loads((ROOT / "content/paidleave.json").read_text(encoding="utf-8"))
DAY = dt.timedelta(days=1)


def add_months(d, n):
    """The day after n full months; the 1st of the next month when that month has no such day (Aug 31 + 6 = Mar 1)."""
    y, m = divmod(d.year * 12 + d.month - 1 + n, 12)
    try:
        return dt.date(y, m + 1, d.day)
    except ValueError:
        return dt.date(y + (m == 11), (m + 1) % 12 + 1, 1)


def compute(start, week, today):
    row = D["days"][str(week)]
    n = 0
    while add_months(start, 6 + 12 * n) <= today:
        n += 1
    grant = lambda i: (add_months(start, 6 + 12 * i), row[min(i, 6)])
    out = {"max": 0, "next": grant(n), "got": None, "exp": None, "must": None}
    if n:
        out["got"] = grant(n - 1)
        out["max"] = grant(n - 1)[1] + (grant(n - 2)[1] if n > 1 else 0)
        out["exp"] = add_months(start, 6 + 12 * (max(n - 2, 0) + 2)) - DAY
        if grant(n - 1)[1] >= 10:
            out["must"] = add_months(start, 6 + 12 * n) - DAY
    return out


def build(b, lang):
    """b = the build.py namespace (helpers)."""
    esc, t = b["esc"], b["t"]
    x = D["text"][lang]
    path = f"/{lang}/paid-leave/"
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (x["crumb"], path)]
    date = lambda d: b["fmt_date"](d.isoformat(), lang)
    days = lambda n: x["n1" if n == 1 else "n"].format(n=n)
    on = lambda g: x["on"].format(date=date(g[0]), days=days(g[1]))
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    start = dt.date(today.year - 1, 4, 1)  # an example: started on April 1 last year
    r = compute(start, 5, today)
    row = lambda tag, k, v, cls="": f'<div class="prow{cls}"><span>{esc(x[k])}</span><{tag}>{esc(v)}</{tag}></div>'
    first = row("strong", "max", days(r["max"]), " net") + row("span", "got", on(r["got"])) + row("span", "next", on(r["next"])) + row("span", "exp", date(r["exp"])) + row("span", "must", date(r["must"]))
    labels = {k: x[k] for k in ("max", "got", "next", "exp", "must", "n1", "n", "on")} | {"months": t(lang, "months"), "date": b["UI"][lang]["date_format"]}
    js = lambda o: json.dumps(o, ensure_ascii=False).replace("<", "\\u003c")
    form = (
        f'<form class="sform card paycalc" id="paidleave" aria-label="{esc(x["h1"])}">'
        f'<label>{esc(x["start"])}<input name="start" type="date" min="1990-01-01" max="2099-12-31" value="{start.isoformat()}"></label>'
        f'<label>{esc(x["week"])}<select name="week">' + "".join(f'<option value="{n}">{esc(x[f"w{n}"])}</option>' for n in (5, 4, 3, 2, 1)) + '</select></label></form>'
        f'<div class="card payout" id="leaveout" role="status" aria-live="polite">{first}</div>'
        f'<script type="application/json" id="leave-data">{js({"days": D["days"], "text": labels})}</script>'
        f'<noscript><style>#paidleave,#leaveout{{display:none}}</style><p class="note">{esc(x["noscript"])}</p></noscript>')
    rows = "".join(f'<tr><th scope="row">{esc(y)}</th>' + "".join(f'<td>{D["days"][str(w)][i]}</td>' for w in (5, 4, 3, 2, 1)) + "</tr>" for i, y in enumerate(x["years"]))
    links = "".join(f'<li><a href="/{lang}{u}">{esc(n)}</a></li>' for u, n in x["links"])
    src = "".join(f'<li>{b["web_link"](u, esc(n.get(lang) or n["en"]))}</li>' for n, u in D["sources"])
    parts = [
        b["crumbs_html"](crumbs, lang), f'<h1>{esc(x["h1"])}</h1>', f'<p class="lead">{esc(x["lead"])}</p>', form,
        f'<p class="note">{esc(x["privacy"])}</p>',
        f'<section class="sect" aria-labelledby="h-table"><h2 id="h-table">{esc(x["table_h"])}</h2><p>{esc(x["table_lead"])}</p>'
        f'<div class="tscroll" tabindex="0" role="region" aria-labelledby="h-table"><table class="paytable"><thead><tr><th scope="col">{esc(x["col"])}</th>'
        + "".join(f'<th scope="col">{esc(h)}</th>' for h in x["cols"]) + f'</tr></thead><tbody>{rows}</tbody></table></div><p class="note">{esc(x["cols_note"])}</p></section>',
        f'<section class="sect" aria-labelledby="h-faq"><h2 id="h-faq">{esc(t(lang, "help_faq_h"))}</h2>'
        + "".join(f'<details class="faq"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in x["faq"]) + '</section>',
        f'<section class="sect" aria-labelledby="h-note"><h2 id="h-note">{esc(x["note_h"])}</h2><ol>' + "".join(f"<li>{esc(n)}</li>" for n in x["notes"]) + '</ol></section>',
        f'<section class="sect" aria-labelledby="h-next"><h2 id="h-next">{esc(x["next_h"])}</h2><ul class="links">{links}</ul></section>',
        f'<section class="src" aria-labelledby="h-src"><h2 id="h-src">{esc(t(lang, "help_sources_h"))}</h2><ul>{src}</ul>'
        f'<p class="note">{esc(t(lang, "help_checked"))}: {b["fmt_date"](D["checked"], lang)}</p></section>',
        b["share_block"](lang, path, x["h1"], kind="page"),
        f'<script src="/assets/paidleave.js?v={b["LEAVE_V"]}" defer></script>',
    ]
    hl = b["UI"][lang]["hreflang"]
    ld = [b["crumbs_ld"](crumbs),
          {"@context": "https://schema.org", "@type": "WebApplication", "name": x["h1"], "url": b["BASE"] + path, "inLanguage": hl,
           "applicationCategory": "BusinessApplication", "operatingSystem": "Any", "browserRequirements": "Requires JavaScript",
           "isAccessibleForFree": True, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"}, "publisher": b["org_ld"]()},
          {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": hl,
           "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in x["faq"]]}]
    b["page"](lang, path, x["title"], x["desc"], b["band"]("\n".join(parts), narrow=True), section="guides",
              alternates=b["alts"](lambda l: f"/{l}/paid-leave/"), jsonld=ld, og_image=b["og_for"](lang, "paid-leave"),
              lastmod=D["checked"], og_title=x["h1"], og_desc=x["desc"])
