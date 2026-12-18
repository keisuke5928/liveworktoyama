"""Draws the LINE rich menu picture (static/img/line-richmenu.png, 2500x843).
Six buttons in the order of workers/line-bot/src/richmenu.js. Run: python3 tools/make_line_richmenu.py"""
from PIL import Image, ImageDraw, ImageFont

W, H, CW, CH = 2500, 843, 833, 421
LATIN = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
LATIN_B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
JA = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
BG, CARD, LINE, TEXT, SUB, ACCENT = "#00255f", "#0c2f68", "#33599a", "#ffffff", "#c9d6ee", "#ffcc4d"

BUTTONS = [
    ("Guides", "くらしの ガイド", "Hướng dẫn · Panduan"),
    ("Jobs", "しごと", "Việc làm · Lowongan"),
    ("News", "ニュース", "Tin tức · Berita"),
    ("Help", "そうだん", "Tư vấn · Bantuan"),
    ("119 / 110", "きゅうきゅう・けいさつ", "Khẩn cấp · Darurat"),
    ("Language", "ことば", "Ngôn ngữ · Bahasa"),
]

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
big, ja, sub = ImageFont.truetype(LATIN_B, 112), ImageFont.truetype(JA, 64), ImageFont.truetype(LATIN, 54)

def center(y, text, font, fill, x0, w):
    tw = d.textlength(text, font=font)
    d.text((x0 + (w - tw) / 2, y), text, font=font, fill=fill)

for i, (title, jp, vi_id) in enumerate(BUTTONS):
    col, row = i % 3, i // 3
    x, y = col * CW, row * CH
    w = W - 2 * CW if col == 2 else CW
    h = H - CH if row == 1 else CH
    d.rounded_rectangle((x + 14, y + 14, x + w - 14, y + h - 14), radius=36, fill=CARD, outline=LINE, width=4)
    center(y + 82, title, big, ACCENT if i == 4 else TEXT, x, w)
    center(y + 222, jp, ja, SUB, x, w)
    center(y + 306, vi_id, sub, SUB, x, w)

img.save("static/img/line-richmenu.png", optimize=True)
print("static/img/line-richmenu.png", img.size)
