#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OrsayMusic TV kurulum paketi üretici.
Çıktı: dist/OrsayMusic-TV-Kurulum-Paketi-v1.0.zip
  içeriği: kurulum.py + ORSAYMUSIC.zip + KURULUM.txt
Kullanıcı paketi açar, python3 kurulum.py çalıştırır, TV'de
sunucu IP'sini girer. Kurulum tamamında widget içerikleri
Cloudflare'deki sabit sunucudan gelir.
"""
import os
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
OUT = os.path.join(DIST, "OrsayMusic-TV-Kurulum-Paketi-v1.0.zip")

README = """ORSAYMUSIC TV KURULUMU
======================
1) Bu klasörde terminal/komut satırı açın
2) python3 kurulum.py
3) Ekranda yazan IP'yi TV'de girin:
   Smart Hub -> develop hesabi -> Gelisme -> Sunucu IP'si
   -> 'Kullanici uygulamalarini senkronla'
4) Widget kurulunca bilgisayari kapatabilirsiniz.

NOT: Widget icerigini Cloudflare'deki sabit sunucudan alir;
telefonunuzun acik olmasi gerekmez.
"""


def main():
    os.makedirs(DIST, exist_ok=True)
    src_zip = os.path.join(ROOT, "public", "widget", "ORSAYMUSIC.zip")
    if not os.path.exists(src_zip):
        raise SystemExit("once derle/build_widget.py calistirilmali")
    if os.path.exists(OUT):
        os.remove(OUT)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(ROOT, "derle", "kurulum.py"), "kurulum.py")
        z.write(src_zip, "ORSAYMUSIC.zip")
        z.writestr("KURULUM.txt", README)
    print("kurulum paketi: %d bayt" % os.path.getsize(OUT))
    with zipfile.ZipFile(OUT) as z:
        print("icerik:", z.namelist())


if __name__ == "__main__":
    main()
