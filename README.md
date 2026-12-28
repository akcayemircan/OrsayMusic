# OrsayMusic

**TV'de ve tarayıcıda müzik** — seçtiğin dile göre müzik önerileri, şarkı arama ve
dinleme. OrsayTube'un müzik kardeşi; telefon sunucusu yerine **Cloudflare'de sabit
bir sunucu** çalışır, uygulama her yerden aynı adrese bağlanır.

```
   Samsung Orsay TV widget'ı ─┐
   Eski/yeni tarayıcılar     ─┼──►  Cloudflare Worker (sabit sunucu)
                                 │      ├─ /api/recommend  (dil bazlı öneriler)
                                 │      ├─ /api/search     (şarkı arama)
                                 │      ├─ /api/stream     (ses akışı vekili)
                                 │      └─ kapak + widget dağıtımı
                                 └──►  YouTube Music (arama/öneri kaynağı)
```

## Özellikler

- **Dil bazlı öneriler** — Türkçe veya English seçimi, her dile özel hit listeleri
- **Arama** — ekranda Türkçe QWERTY klavye (ĞÜŞİÖÇ satırı) + fiziksel klavye
- **Dinleme** — şarkı bitince sıradakine otomatik geçer; açılamayan şarkı atlanır
- **Samsung Orsay TV widget'ı** — kumandayla tam kullanım, TV'nin kendi oynatıcısı (SEF)
- **Eski tarayıcı uyumlu site** — ES5, sabit 1280×720 sahne, kayma yok
- **Sabit sunucu** — Cloudflare Worker; telefon şarjı, IP değişimi, yerel ağ derdi yok

## Hızlı başlangıç

1. **Site:** Cloudflare'deki OrsayMusic adresini tarayıcıda aç (deploy sonrası
   `https://<adres>.workers.dev`).
2. **TV widget'ı:** `KURULUM-OKU.txt` içindeki adımlarla — TV'de "develop" hesabı →
   widget senkronizasyonu. Widget kurulunca sunucu adresini kendisi bilir.

## Geliştirme

Gerekenler: Node 18+, Python 3 (yalnız widget paketi ve ikonlar için).

```bash
npm run build     # site + widget + ikonları derle
npm run dev       # yerel test sunucusu (http://localhost:8787)
npm test          # motor testi (arama/öneri/çözümleme)
```

Önemli dosyalar:

| Dosya | Ne yapar |
| --- | --- |
| `src/engine.js` | YouTube Music arama/öneri + ses çözümleme (IOS → ANDROID_VR zinciri) |
| `src/router.js` | API yönlendirici + akış/kapak vekili (Worker ve Node testte ortak) |
| `src/worker.js` | Cloudflare Worker girişi |
| `src/app.js` | ES5 arayüz çekirdeği (site + widget aynı kodu kullanır) |
| `src/index.template.html` | Arayüz şablonu (derleme sırasında CSS/JS gömülür) |
| `derle/build_site.js` | Şablonu site + widget olarak derler |
| `derle/build_widget.py` | `ORSAYMUSIC.zip` widget paketini üretir |
| `derle/make_icons.py` | Widget/site ikonları (koyu zemin + sarı nota) |
| `public/` | Derlenen statik varlıklar (Worker bunları sunar) |

## Deploy (Cloudflare)

```bash
npx wrangler login      # veya CLOUDFLARE_API_TOKEN ortam değişkeni
npx wrangler deploy
```

İlk deploy sonrası adres: `https://orsaymusic.<hesabın>.workers.dev`.
Widget kurulum paketi için `KURULUM-OKU.txt` dosyasına bak.

## Krediler

- [diekaiju/localtube](https://github.com/diekaiju/localtube) (GPLv3) — mimari ilham
- [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (GPLv3) — motor geleneği
- OrsayTube — bu projenin video kardeşi

## Lisans

GPLv3 ruhuyla, yerel ağda ve bulutta özgürce.
