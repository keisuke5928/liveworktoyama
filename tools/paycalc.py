"""Take-home pay calculator: /<lang>/take-home-pay/ (2026-12-22, owner: "learn from high-traffic sites to get more visitors").

compute() is the same calculation as static/assets/paycalc.js (tools/paycalc_test.mjs compares them). The page shows
pre-computed examples, so it is useful without JavaScript. What the visitor types never leaves the browser.
Every year update content/paycalc.json: rates (Kyokai Kenpo, from March), employment insurance (from April) and the
income-tax formula (National Tax Agency, "電算機計算の特例", from January).
"""
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
D = json.loads((ROOT / "content/paycalc.json").read_text(encoding="utf-8"))
R = D["rates"]
CITY = json.loads((ROOT / "content/citycost.json").read_text(encoding="utf-8"))


def _sum(x):
    """A sum written as text ("10098*25/3.3"), to whole yen."""
    if not re.fullmatch(r"[\d+*/().\s-]+", x):
        raise ValueError(f"not a sum: {x}")
    return int(math.floor(eval(x) + 0.5))  # digits and + - * / only, checked above


def half(x):
    """Employee share: a fraction of 0.50 yen or less is cut, more is rounded up."""
    return math.ceil(round(x - 0.5, 6))


def grade(pay, lo, hi):
    g = R["grades"]
    out = g[0][0]
    for std, start in g:
        if pay >= start:
            out = std
    return max(lo, min(hi, out))


def income_tax(after, dep):
    ded = next(d for d in R["pay_deduction"] if d[0] is None or after <= d[0])
    b = after - math.ceil(round(after * ded[1] + ded[2], 6)) - R["dep_deduction"] * dep
    basic = next(x for x in R["basic_deduction"] if x[0] is None or after <= x[0])
    b -= basic[1]
    if b <= 0:
        return 0
    row = next(x for x in R["tax"] if x[0] is None or b <= x[0])
    return int(math.floor(round((b * row[1] - row[2]) / 10, 6) + 0.5)) * 10


def resident_tax(pay, social, dep):
    """Rough monthly amount if last year's pay was the same every month (no bonus)."""
    y = pay * 12
    ded = next(d for d in R["resident_deduction"] if d[0] is None or y <= d[0])
    income = y - (y * ded[1] + ded[2])
    if income <= 450000 + (350000 * dep + 320000 if dep else 0):
        return 0
    taxable = max(0, income - social * 12 - 430000 - 330000 * dep)
    return int(round(max(0, taxable * 0.10 - 2500) + 5500) / 12 / 100 + 0.5) * 100


def compute(pay, pref="toyama", care=False, dep=0, insured=True, work="general", resident=False):
    out = {"health": 0, "pension": 0, "resident": 0}
    if insured:
        out["health"] = half(grade(pay, 58000, 1390000) * (R["health"][pref] + R["child"] + (R["care"] if care else 0)) / 200)
        out["pension"] = half(grade(pay, 88000, 650000) * R["pension"] / 200)
    out["employment"] = half(pay * R["employment"][work] / 1000)
    social = out["health"] + out["pension"] + out["employment"]
    out["income"] = income_tax(pay - social, dep)
    if resident:
        out["resident"] = resident_tax(pay, social, dep)
    out["net"] = pay - social - out["income"] - out["resident"]
    return out


COST = [{"id": c["id"], "pref": c["pref"], **{k: _sum(c[k]) for k in ("rent", "go", "life")}} for c in CITY["cities"]]


def city_left(pay):
    """[(what is left, city)], the most first: one person under 40, living alone, resident tax paid."""
    return sorted(((compute(pay, pref=c["pref"], resident=True)["net"] - c["rent"] - c["go"] - c["life"], c) for c in COST), key=lambda x: -x[0])


_left = {c["id"]: n for n, c in city_left(CITY["pay"])}
if any(_left[k] != n for k, n in CITY["expect"].items()):
    raise SystemExit(f"content/citycost.json: the sums changed, now {_left}")


def round100(n):
    return int(math.floor(n / 100 + 0.5)) * 100


def city_block(b, lang, pay):
    """Same pay, seven lives: what is left in each city. paycalc.js writes it again when the pay changes."""
    esc, x = b["esc"], CITY["text"][lang]
    yen = lambda n: f"{'−' if n < 0 else ''}¥{abs(round100(n)):,}"
    names = {c["id"]: c["name"][lang] for c in CITY["cities"]}
    rows = "".join(f'<tr{" class=on" if c["id"].startswith("toyama") else ""}><th scope="row">{esc(names[c["id"]])}</th><td>{yen(c["rent"])}</td><td>{yen(c["go"])}</td><td><b>{yen(n)}</b></td></tr>'
                   for n, c in city_left(pay))
    data = json.dumps([{**c, "name": names[c["id"]]} for c in COST], ensure_ascii=False).replace("<", "\\u003c")
    return (f'<section class="sect" id="city" aria-labelledby="h-city"><h2 id="h-city">{esc(x["h"])}</h2>'
            f'<p>{esc(x["lead"]).replace("{pay}", f"<b id=citypay>¥{pay:,}</b>")}</p>'
            f'<div class="tscroll" tabindex="0" role="region" aria-labelledby="h-city"><table class="paytable citytable"><thead><tr>'
            + "".join(f'<th scope="col">{esc(c)}</th>' for c in x["cols"]) + f'</tr></thead><tbody id="cityrows">{rows}</tbody></table></div>'
            + "<ol>" + "".join(f"<li>{esc(n)}</li>" for n in x["notes"]) + "</ol>"
            f'<script type="application/json" id="citycost">{data}</script></section>')


def job_link(j, lang, esc):
    """Small link on a job listing: the calculator opened with the lowest pay of that listing (kept after #, not sent)."""
    p = j.get("pay") or {}
    if p.get("per") not in ("month", "hour") or not p.get("min"):
        return ""
    return (f' <a class="thp" href="/{lang}/take-home-pay/#per={p["per"]}&amp;pay={int(p["min"])}" data-cta="job_paycalc">'
            f'{esc(D["text"][lang]["job_link"])}</a>')


def build(b, lang):
    """b = the build.py namespace (helpers)."""
    esc, t = b["esc"], b["t"]
    pick = lambda o: o.get(lang) or o["en"]
    x = D["text"][lang]
    path = f"/{lang}/take-home-pay/"
    yen = lambda n: f"¥{n:,}"
    crumbs = [(t(lang, "nav_home"), f"/{lang}/"), (x["crumb"], path)]
    prefs = "".join(f'<option value="{k}"{" selected" if k == "toyama" else ""}>{esc(D["pref_names"][k][1 if lang in ("ja", "easy") else 0])}</option>' for k in R["health"])
    deps = "".join(f'<option value="{n}">{n}</option>' for n in range(0, 8))
    chk = lambda n, label, on=False: f'<label class="chk"><input type="checkbox" name="{n}" value="1"{" checked" if on else ""}> {esc(label)}</label>'
    # the first answer is already in the HTML, so the page does not jump when the script starts (same rows as paycalc.js)
    d0 = compute(pay=220000)
    row = lambda tag, label, v, cls="": f'<div class="prow{cls}"><span>{esc(label)}</span><{tag}>{"−" if v < 0 else ""}¥{abs(v):,}</{tag}></div>'
    first = (row("strong", x["net"], d0["net"], " net") + row("span", x["total"], 220000)
             + "".join(row("span", x[k], -d0[k]) for k in ("health", "pension", "employment", "income")) + row("span", x["year"], d0["net"] * 12))
    labels = json.dumps({k: x[k] for k in ("net", "health", "pension", "employment", "income", "resident", "rent", "total", "year")}, ensure_ascii=False).replace("<", "\\u003c")
    form = (
        f'<form class="sform card paycalc" id="paycalc" aria-label="{esc(x["h1"])}">'
        f'<label>{esc(x["mode"])}<select name="mode"><option value="month">{esc(x["mode_month"])}</option><option value="hour">{esc(x["mode_hour"])}</option></select></label>'
        f'<label>{esc(x["pay"])}<input name="pay" type="number" inputmode="numeric" min="0" max="2000000" step="1" value="220000"></label>'
        f'<label class="hours" hidden>{esc(x["hours"])}<input name="hours" type="number" inputmode="numeric" min="0" max="300" step="1" value="168"></label>'
        f'<label>{esc(x["pref"])}<select name="pref">{prefs}</select></label>'
        f'<label>{esc(x["dep"])}<select name="dep">{deps}</select></label>'
        f'<label>{esc(x["work"])}<select name="work"><option value="general">{esc(x["work_general"])}</option><option value="special">{esc(x["work_special"])}</option></select></label>'
        f'<label>{esc(x["rent_in"])}<input name="rent" type="number" inputmode="numeric" min="0" max="500000" step="1" value="0"></label>'
        f'<div class="chks">{chk("insured", x["insured"], True)}{chk("care", x["care"])}{chk("resident", x["resident_in"])}</div></form>'
        f'<div class="card payout" id="payout" role="status" aria-live="polite">{first}</div>'
        f'<script type="application/json" id="paycalc-rates">{json.dumps(R)}</script><script type="application/json" id="paycalc-labels">{labels}</script>'
        f'<noscript><style>#paycalc,#payout{{display:none}}</style><p class="note">{esc(x["noscript"])}</p></noscript>')
    rows = ""
    for pay in (180000, 200000, 220000, 250000, 300000, 350000):
        a, c = compute(pay), compute(pay, resident=True)
        rows += (f'<tr><th scope="row">{yen(pay)}</th><td>{yen(a["health"] + a["pension"] + a["employment"])}</td><td>{yen(a["income"])}</td>'
                 f'<td><b>{yen(a["net"])}</b></td><td>{yen(c["net"])}</td></tr>')
    ex = compute(220000)
    ex2 = compute(220000, resident=True)
    fill = lambda s: s.format(net=yen(ex["net"]), cut=yen(220000 - ex["net"]), social=yen(ex["health"] + ex["pension"] + ex["employment"]),
                              tax=yen(ex["income"]), net2=yen(ex2["net"]), res=yen(ex2["resident"]))
    cx = CITY["text"][lang]
    faq = [(q, fill(a)) for q, a in x["faq"]] + [(cx["q"], cx["a"].format(**{k: f"¥{round100(n):,}" for k, n in _left.items()}))]
    links = "".join(f'<li><a href="/{lang}{u}">{esc(n)}</a></li>' for u, n in x["links"])
    src = "".join(f'<li>{b["web_link"](u, esc(pick(n)))}</li>' for n, u in D["sources"] + CITY["sources"])
    parts = [
        b["crumbs_html"](crumbs, lang), f'<h1>{esc(x["h1"])}</h1>', f'<p class="lead">{esc(x["lead"])}</p>', form,
        f'<p class="note">{esc(x["privacy"])}</p>',
        city_block(b, lang, 220000),
        f'<section class="sect" aria-labelledby="h-ex"><h2 id="h-ex">{esc(x["ex_h"])}</h2><p>{esc(x["ex_lead"])}</p>'
        f'<div class="tscroll" tabindex="0" role="region" aria-labelledby="h-ex"><table class="paytable"><thead><tr>'
        + "".join(f'<th scope="col">{esc(h)}</th>' for h in x["ex_cols"]) + f'</tr></thead><tbody>{rows}</tbody></table></div></section>',
        f'<section class="sect" aria-labelledby="h-faq"><h2 id="h-faq">{esc(t(lang, "help_faq_h"))}</h2>'
        + "".join(f'<details class="faq"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in faq) + '</section>',
        f'<section class="sect" aria-labelledby="h-note"><h2 id="h-note">{esc(x["note_h"])}</h2><ol>' + "".join(f"<li>{esc(n)}</li>" for n in x["notes"]) + '</ol></section>',
        f'<section class="sect" aria-labelledby="h-next"><h2 id="h-next">{esc(x["next_h"])}</h2><ul class="links">{links}</ul></section>',
        f'<section class="src" aria-labelledby="h-src"><h2 id="h-src">{esc(t(lang, "help_sources_h"))}</h2><ul>{src}</ul>'
        f'<p class="note">{esc(t(lang, "help_checked"))}: {b["fmt_date"](D["checked"], lang)}</p></section>',
        b["share_block"](lang, path, x["h1"], kind="page"),
        f'<script src="/assets/paycalc.js?v={b["PAY_V"]}" defer></script>',
    ]
    hl = b["UI"][lang]["hreflang"]
    ld = [b["crumbs_ld"](crumbs),
          {"@context": "https://schema.org", "@type": "WebApplication", "name": x["h1"], "url": b["BASE"] + path, "inLanguage": hl,
           "applicationCategory": "FinanceApplication", "operatingSystem": "Any", "browserRequirements": "Requires JavaScript",
           "isAccessibleForFree": True, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "JPY"}, "publisher": b["org_ld"]()},
          {"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": hl,
           "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}]
    b["page"](lang, path, x["title"], x["desc"], b["band"]("\n".join(parts), narrow=True), section="guides",
              alternates=b["alts"](lambda l: f"/{l}/take-home-pay/"), jsonld=ld, og_image=b["og_for"](lang, "take-home-pay"),
              lastmod=max(D["checked"], "2027-01-02"), og_title=x["h1"], og_desc=x["desc"])
