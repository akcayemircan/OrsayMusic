#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OrsayMusic ikonları — koyu zemin + sarı çift nota (♫).
Üretimler: samsung-widget/icon/*.png (4 Orsay boyutu) + public/icon-512.png
Tasarım: OrsayTube'daki gibi nokta yok; keskin ve okunaklı silüet.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BG = (13, 18, 28, 255)        # koyu lacivert
EDGE = (255, 210, 77, 255)    # sarı vurgu
NOTE = (255, 210, 77, 255)


def rounded(draw, w, h, r, fill):
    draw.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=fill)


def draw_note(draw, w, h, color):
    """Çift sekizlik nota (♫): iki telek + saplar + üst kiriş."""
    s = min(w, h) / 100.0
    # telekler (alt iki oval)
    r1 = [w * 0.20, h * 0.62, w * 0.42, h * 0.84]
    r2 = [w * 0.52, h * 0.56, w * 0.74, h * 0.78]
    draw.ellipse(r1, fill=color)
    draw.ellipse(r2, fill=color)
    # saplar (telek sağ kenarından yukarı)
    sw = max(2, int(7 * s))
    draw.rectangle([r1[2] - sw, h * 0.22, r1[2], r1[3] - sw // 2], fill=color)
    draw.rectangle([r2[2] - sw, h * 0.16, r2[2], r2[3] - sw // 2], fill=color)
    # üst kiriş (paralelkenar — sağa doğru yükselir)
    beam = [
        (r1[2] - sw, h * 0.30),
        (r2[2], h * 0.20),
        (r2[2], h * 0.33),
        (r1[2] - sw, h * 0.43),
    ]
    draw.polygon(beam, fill=color)


def make(size, out, radius_ratio=0.18, border=True):
    w, h = size
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rounded(d, w, h, int(min(w, h) * radius_ratio), BG)
    if border:
        d.rounded_rectangle(
            [0, 0, w - 1, h - 1],
            radius=int(min(w, h) * radius_ratio),
            outline=EDGE, width=max(1, w // 60),
        )
    draw_note(d, w, h, NOTE)
    img.save(out)
    print("%s: %dx%d" % (os.path.basename(out), w, h))


def main():
    icons = os.path.join(ROOT, "samsung-widget", "icon")
    os.makedirs(icons, exist_ok=True)
    make((106, 87), os.path.join(icons, "icon_106_87.png"))
    make((115, 95), os.path.join(icons, "icon_115_95.png"))
    make((95, 78), os.path.join(icons, "icon_95_78.png"))
    make((85, 70), os.path.join(icons, "icon_85_70.png"))
    make((512, 512), os.path.join(ROOT, "public", "icon-512.png"), 0.16, False)
    print("DOĞRULAMA: ikonlar üretildi ✓")


if __name__ == "__main__":
    main()
