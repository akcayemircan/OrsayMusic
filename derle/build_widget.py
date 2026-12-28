#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OrsayMusic Samsung Orsay widget paketi üretici.

Üretilenler:
  public/widget/ORSAYMUSIC.zip — TV'nin develop hesabından kurulacak paket
  (dosyalar kökte, ZIP_DEFLATED — Orsay standardı; zip adı = widget ID)
Girdi: samsung-widget/ klasörü (config.xml, index.html, widget.info, icon/)
"""
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "samsung-widget")
OUTDIR = os.path.join(ROOT, "public", "widget")
OUT = os.path.join(OUTDIR, "ORSAYMUSIC.zip")

FILES = [
    "config.xml",
    "index.html",
    "widget.info",
    "icon/icon_85_70.png",
    "icon/icon_95_78.png",
    "icon/icon_106_87.png",
    "icon/icon_115_95.png",
]


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    for f in FILES:
        if not os.path.exists(os.path.join(SRC, f)):
            raise SystemExit("eksik dosya: " + f)
    if os.path.exists(OUT):
        os.remove(OUT)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for f in FILES:
            z.write(os.path.join(SRC, f), f)
    size = os.path.getsize(OUT)
    print("ORSAYMUSIC.zip: %d bayt" % size)

    # doğrulama
    with zipfile.ZipFile(OUT) as z:
        names = z.namelist()
        assert "config.xml" in names and "widget.info" in names
        cfg = z.read("config.xml").decode("utf-8")
        assert "OrsayMusic" in cfg, "config.xml adı yok!"
        wi = z.read("widget.info").decode("utf-8")
        assert "Alpha Blending" in wi
        html = z.read("index.html").decode("utf-8")
        assert "PLAYER_MODE = 'sef'" in html, "widget sef modunda değil!"
    print("DOĞRULAMA: widget paketi Orsay biçiminde ✓")


if __name__ == "__main__":
    main()
