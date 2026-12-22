#!/usr/bin/env python3
"""Make the public-holiday calendar files (.ics) in 5 languages: static/calendar/japan-holidays-<year>-<lang>.ics

Dates come from the Cabinet Office list (https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html).
Every February the Cabinet Office publishes the next year: add it to HOLIDAYS, then update the guide
content/guides/public-holidays-in-japan/ (keep the same URL every year).
Usage: python3 tools/make_calendar.py
"""
import datetime
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "static" / "calendar"
NAMES = {  # key: en, easy, ja, vi, id
    "newyear": ("New Year's Day", "がんじつ", "元日", "Tết Dương lịch", "Tahun Baru"),
    "adult": ("Coming of Age Day", "せいじんの ひ", "成人の日", "Lễ Thành nhân", "Hari Kedewasaan"),
    "foundation": ("National Foundation Day", "けんこく きねんの ひ", "建国記念の日", "Ngày Lập quốc", "Hari Pendirian Negara"),
    "emperor": ("Emperor's Birthday", "てんのう たんじょうび", "天皇誕生日", "Sinh nhật Thiên hoàng", "Ulang Tahun Kaisar"),
    "spring": ("Vernal Equinox Day", "しゅんぶんの ひ", "春分の日", "Ngày Xuân phân", "Hari Ekuinoks Musim Semi"),
    "sub": ("Holiday (substitute)", "ふりかえ きゅうじつ", "休日（振替休日）", "Ngày nghỉ bù", "Libur pengganti"),
    "showa": ("Showa Day", "しょうわの ひ", "昭和の日", "Ngày Showa", "Hari Showa"),
    "constitution": ("Constitution Day", "けんぽう きねんび", "憲法記念日", "Ngày Hiến pháp", "Hari Konstitusi"),
    "greenery": ("Greenery Day", "みどりの ひ", "みどりの日", "Ngày Cây xanh", "Hari Hijau"),
    "children": ("Children's Day", "こどもの ひ", "こどもの日", "Ngày Trẻ em", "Hari Anak"),
    "marine": ("Marine Day", "うみの ひ", "海の日", "Ngày của Biển", "Hari Laut"),
    "mountain": ("Mountain Day", "やまの ひ", "山の日", "Ngày của Núi", "Hari Gunung"),
    "aged": ("Respect for the Aged Day", "けいろうの ひ", "敬老の日", "Ngày Kính lão", "Hari Penghormatan Lansia"),
    "autumn": ("Autumnal Equinox Day", "しゅうぶんの ひ", "秋分の日", "Ngày Thu phân", "Hari Ekuinoks Musim Gugur"),
    "sports": ("Sports Day", "スポーツの ひ", "スポーツの日", "Ngày Thể thao", "Hari Olahraga"),
    "culture": ("Culture Day", "ぶんかの ひ", "文化の日", "Ngày Văn hóa", "Hari Kebudayaan"),
    "labor": ("Labor Thanksgiving Day", "きんろう かんしゃの ひ", "勤労感謝の日", "Ngày Tạ ơn lao động", "Hari Terima Kasih kepada Pekerja"),
}
HOLIDAYS = {2027: [("01-01", "newyear"), ("01-11", "adult"), ("02-11", "foundation"), ("02-23", "emperor"), ("03-21", "spring"),
                   ("03-22", "sub"), ("04-29", "showa"), ("05-03", "constitution"), ("05-04", "greenery"), ("05-05", "children"),
                   ("07-19", "marine"), ("08-11", "mountain"), ("09-20", "aged"), ("09-23", "autumn"), ("10-11", "sports"),
                   ("11-03", "culture"), ("11-23", "labor")]}
CAL = ("Japan public holidays", "にほんの しゅくじつ", "日本の祝日", "Ngày lễ Nhật Bản", "Hari libur Jepang")
LANGS = ("en", "easy", "ja", "vi", "id")


def fold(line):
    """RFC 5545: lines are at most 75 bytes; a continuation starts with a space."""
    out, cur = [], ""
    for ch in line:
        if len((cur + ch).encode()) > (75 if not out else 74):
            out.append(cur)
            cur = ""
        cur += ch
    return "\r\n ".join(out + [cur])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for year, days in HOLIDAYS.items():
        for i, lang in enumerate(LANGS):
            lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Live & Work Toyama//Japan holidays//EN", "CALSCALE:GREGORIAN",
                     f"X-WR-CALNAME:{CAL[i]} {year}"]
            for md, key in days:
                d = datetime.date.fromisoformat(f"{year}-{md}")
                end = d + datetime.timedelta(days=1)
                ja = NAMES[key][2]
                name = NAMES[key][i] if lang in ("ja", "easy") else f"{NAMES[key][i]} ({ja})"
                lines += ["BEGIN:VEVENT", f"UID:{d:%Y%m%d}-jp-holiday@liveworktoyama.com", "DTSTAMP:20261222T000000Z",
                          f"DTSTART;VALUE=DATE:{d:%Y%m%d}", f"DTEND;VALUE=DATE:{end:%Y%m%d}", f"SUMMARY:{name}", "TRANSP:TRANSPARENT",
                          f"URL:https://liveworktoyama.com/{lang}/guides/public-holidays-in-japan/", "END:VEVENT"]
            lines.append("END:VCALENDAR")
            f = OUT / f"japan-holidays-{year}-{lang}.ics"
            f.write_bytes(("\r\n".join(fold(x) for x in lines) + "\r\n").encode())
            print("saved", f.relative_to(OUT.parent.parent))


if __name__ == "__main__":
    main()
