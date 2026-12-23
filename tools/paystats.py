"""Pay in Toyama, counted from our own open Hello Work listings, for the guide pay-in-toyama. 2026-12-23

Rebuilt with every build, so the numbers follow the morning job update. {words} in the guide text are filled by fill().
"middle" = median: half of the listings are higher, half are lower.
"""
import statistics as st

import paycalc

HEAD = {
    "en": ("Job", "Listings", "Pay from", "Pay up to"),
    "easy": ("しごと", "かず", "ひくい ほう", "たかい ほう"),
    "ja": ("職種", "求人数", "下限のまん中", "上限のまん中"),
    "vi": ("Công việc", "Số tin", "Từ", "Đến"),
    "id": ("Pekerjaan", "Lowongan", "Mulai", "Sampai"),
}
MIN_N = 15  # fewer listings than this do not show a typical amount


def _rows(jobs, per):
    g = {}
    for j in jobs:
        p = j.get("pay") or {}
        if p.get("per") == per and p.get("min"):
            g.setdefault(j.get("category", "other"), []).append((p["min"], p.get("max") or p["min"]))
    return g


def _mid(v):
    return int(round(st.median(v)))


def fill(jobs, details):
    """Replace {name} words in the guide text."""
    month, hour = _rows(jobs, "month"), _rows(jobs, "hour")
    m = [x[0] for v in month.values() for x in v]
    h = [x[0] for v in hour.values() for x in v]
    d = [details[j["id"]] for j in jobs if j["id"] in details]
    bonus = [x["bonus"] for x in d if x.get("bonus")]
    hol = [x["holidays"] for x in d if x.get("holidays")]
    f = lambda n: f"{n:,}"
    mid = _mid(m)
    words = {"n": f(len(jobs)), "month_n": f(len(m)), "hour_n": f(len(h)), "month_mid": f(mid), "hour_mid": f(_mid(h)),
             "net": f(round(paycalc.compute(mid)["net"], -3)), "housing_n": f(sum("あり" in (x.get("housing") or "") for x in d)),
             "bonus_n": f(len(bonus)), "bonus_mid": f"{st.median(bonus):g}", "holidays_mid": f(_mid(hol))}

    def one(s):
        for k, v in words.items():
            s = s.replace("{" + k + "}", v)
        return s
    return one


def table(jobs, per, lang, name):
    h = HEAD[lang]
    rows = ""
    for cat, v in sorted(_rows(jobs, per).items(), key=lambda x: -len(x[1])):
        if len(v) < MIN_N or cat == "other":
            continue
        rows += (f'<tr><th scope="row"><a href="/{lang}/jobs/search/?cat={cat}">{name(cat)}</a></th><td>{len(v):,}</td>'
                 f"<td><b>¥{_mid([x[0] for x in v]):,}</b></td><td>¥{_mid([x[1] for x in v]):,}</td></tr>")
    return ('<div class="tscroll"><table class="paytable minwage"><thead><tr>'
            + "".join(f'<th scope="col">{x}</th>' for x in h) + f"</tr></thead><tbody>{rows}</tbody></table></div>")


# "How much is the pay?" in the guides about one kind of job (working-in-…). 2026-12-23
# Most Indonesian and Vietnamese pages people choose in Google answer this first.
JOB_PAY = {
    "en": ("## How much is the pay?", "Monthly pay: half of the {n} listings start at {lo} yen or more. The middle of the highest amounts is {hi} yen.",
           "Hourly pay (part-time): half of the {n} listings start at {lo} yen or more.",
           "These numbers come from the open listings in Toyama on this site. They are before tax and insurance, and change every morning. Compare with [other jobs](/en/guides/pay-in-toyama/), or see your [take-home pay](/en/take-home-pay/)."),
    "easy": ("## きゅうりょうは いくら？", "げっきゅう：はんぶんの しごと（{n}けん）が {lo}えん いじょうからです。",
             "じきゅう（パート）：はんぶんの しごと（{n}けん）が {lo}えん いじょうからです。",
             "とやまの しごとの かずです。ぜいきんと ほけんを ひく まえの おかねです。[ほかの しごとの きゅうりょう](/easy/guides/pay-in-toyama/)"),
    "ja": ("## 給料はいくらですか？", "月給：半分の求人が{lo}円以上から（{n}件）。上限のまん中は{hi}円です。",
           "時給（パート・アルバイト）：半分の求人が{lo}円以上から（{n}件）。",
           "このサイトに載せている富山の募集中の求人から数えた、税金や保険料を引く前の金額です。毎朝変わります。[ほかの職種の給料](/ja/guides/pay-in-toyama/)、[手取りの計算](/ja/take-home-pay/)も見てください。"),
    "vi": ("## Lương bao nhiêu?", "Lương tháng: một nửa trong {n} tin bắt đầu từ {lo} yên trở lên. Mức cao nhất ở giữa là {hi} yên.",
           "Lương giờ (làm thêm): một nửa trong {n} tin bắt đầu từ {lo} yên trở lên.",
           "Số liệu tính từ các tin đang mở ở Toyama trên trang này, trước thuế và bảo hiểm, thay đổi mỗi sáng. Xem [lương của việc khác](/vi/guides/pay-in-toyama/) hoặc [tính lương thực nhận](/vi/take-home-pay/)."),
    "id": ("## Berapa gajinya?", "Gaji bulanan: setengah dari {n} lowongan mulai dari {lo} yen atau lebih. Nilai tengah gaji tertinggi {hi} yen.",
           "Gaji per jam (paruh waktu): setengah dari {n} lowongan mulai dari {lo} yen atau lebih.",
           "Angka ini dihitung dari lowongan yang masih buka di Toyama di situs ini, sebelum pajak dan asuransi, dan berubah setiap pagi. Lihat [gaji pekerjaan lain](/id/guides/pay-in-toyama/) atau [hitung gaji bersih](/id/take-home-pay/)."),
}


def job_pay(jobs, cat, lang):
    """Markdown section with the pay of one kind of job; "" when there are too few listings."""
    head, month, hour, note = JOB_PAY[lang]
    num = lambda n: f"{n:,}".replace(",", "." if lang in ("vi", "id") else ",")
    lines = []
    for per, text in (("month", month), ("hour", hour)):
        v = _rows(jobs, per).get(cat, [])
        if len(v) >= MIN_N:
            lines.append(f"{len(lines) + 1}. " + text.format(n=num(len(v)), lo=num(_mid([x[0] for x in v])), hi=num(_mid([x[1] for x in v]))))
    return head + "\n" + "\n".join(lines) + "\n\n" + note + "\n" if lines else ""
