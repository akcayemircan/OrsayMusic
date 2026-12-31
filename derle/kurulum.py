#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OrsayMusic TV kurulum sunucusu.
Bu klasörü TV ile aynı ağdaki bilgisayarda çalıştırın:
    python3 kurulum.py
Adım adım:
 1) Bilgisayarınızın yerel IP'sini bulur
 2) widgetlist.xml üretir (indirme adresi bu bilgisayar)
 3) 8090 portundan küçük bir HTTP sunucusu başlatır
 4) TV'de: Smart Hub -> develop hesabı -> Gelişme -> Sunucu IP'si
    = ekranda yazan IP -> "Kullanıcı uygulamalarını senkronla"
"""
import http.server
import os
import socket
import sys

PORT = 8090
HERE = os.path.dirname(os.path.abspath(__file__))
ZIP = os.path.join(HERE, "ORSAYMUSIC.zip")


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        try:
            return socket.gethostbyname(socket.gethostname())
        except Exception:
            return "127.0.0.1"


def write_widgetlist(ip, size):
    xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<rsp stat="ok">\n'
        '<list>\n'
        '<widget id="ORSAYMUSIC">\n'
        '    <title>OrsayMusic</title>\n'
        '    <compression size="%d" type="zip" />\n'
        '    <description>OrsayMusic - TV muzik uygulamasi (v1.0)</description>\n'
        '    <download>http://%s:%d/ORSAYMUSIC.zip</download>\n'
        '</widget>\n'
        '</list>\n'
        '</rsp>\n' % (size, ip, PORT)
    )
    path = os.path.join(HERE, "widgetlist.xml")
    with open(path, "w", encoding="utf-8") as f:
        f.write(xml)
    return path


def main():
    if not os.path.exists(ZIP):
        print("HATA: ORSAYMUSIC.zip bu klasörde yok!")
        sys.exit(1)
    size = os.path.getsize(ZIP)
    ip = lan_ip()
    wl = write_widgetlist(ip, size)
    print("=" * 52)
    print(" ORSAYMUSIC TV KURULUM SUNUCUSU")
    print("=" * 52)
    print(" Bilgisayar IP : %s   (port: %d)" % (ip, PORT))
    print(" Widget boyutu : %d bayt" % size)
    print(" Kurulum listesi: %s" % wl)
    print("-" * 52)
    print(" TV'DE YAPILACAKLAR:")
    print("  1) Smart Hub -> develop hesabiyla giris")
    print("  2) Gelisme -> Sunucu IP'si = %s" % ip)
    print("  3) 'Kullanici uygulamalarini senkronla'")
    print("  4) Kurulum bitince bu pencereyi kapatabilirsiniz")
    print("     (widget icerigi Cloudflare'deki sabit sunucudan gelir)")
    print("=" * 52)
    print(" Sunucu basladi: http://%s:%d/widgetlist.xml" % (ip, PORT))
    print(" Durdurmak için: Ctrl+C")
    try:
        os.chdir(HERE)
        http.server.HTTPServer(("0.0.0.0", PORT), http.server.SimpleHTTPRequestHandler).serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu durduruldu.")


if __name__ == "__main__":
    main()
