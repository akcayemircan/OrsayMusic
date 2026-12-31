/* OrsayMusic motoru — YouTube Music arama/öneri + ses akışı çözümleme.
 * Evrensel: Cloudflare Worker (ES modülü olarak yan etkilenir) ve
 * Node test sunucusu (require) aynı kodu kullanır.
 * globalThis.ORSEN altına kendini yazar; bağımlılık yok, sadece fetch.
 *
 * İstemci zinciri (OrsayTube ruhunda kaynak rotasyonu):
 *   arama/öneri : WEB_REMIX (YouTube Music) — songs filtresi
 *   ses çözümleme: IOS (imzasız m4a/webm) → ANDROID_VR (yedek + 360p muxed)
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';

  /* ---------------- diller + öneri sorguları ---------------- */

  var LANGS = {
    tr: { code: 'tr', label: 'Türkçe', hl: 'tr', gl: 'TR' },
    en: { code: 'en', label: 'English', hl: 'en', gl: 'US' }
  };

  var REC_QUERIES = {
    tr: [
      'türkçe pop hitleri', 'türkçe pop 2026', 'en çok dinlenen türkçe şarkılar',
      'türkçe rock klasikleri', 'türkçe rap hitleri', 'türkçe slow şarkılar',
      'türkçe arabesk hitler', 'yeni türkçe şarkılar'
    ],
    en: [
      'top hits english', 'english pop hits 2026', 'most viewed english songs',
      'classic rock hits', 'english rap hits', 'english slow songs',
      'best english songs of all time', 'new english songs'
    ]
  };

  /* ---------------- innertube istemcileri ---------------- */

  /* ---------------- öneri havuzları ---------------- */

  /* sanatçı havuzu — Piped ile sanatçı bazlı arama (Türkçe katalog için güvenilir yol) */
  var REC_ARTISTS = {
    tr: [
      'mor ve ötesi',
      'Mavi Işıklar',
      'Barış Akarsu',
      'Teoman',
      'Şebnem Ferah',
      'Cem Karaca',
      'Feridun Düzağaç',
      'Barış Manço',
      'Pilli Bebek',
      'Athena',
      'Kıraç',
      'Destan',
      'Yavuz Burç Plakçılık',
      'Ayna',
      'Metallica',
      'Hayko Cepkin',
      'Ahmet Kaya',
      'Anatolia Sound',
      'Ebru Gündeş',
      'Bergen',
      'Hüseyin Altın',
      'Arabesk Durağı Official',
      'Müslüm Gürses',
      'Kibariye',
      'Ferdi Tayfur',
      'Anatolian Trance',
      'Duman',
    ],
    en: [
      'Eminem',
      'The Weeknd',
      'The Game',
      'Flo Milli',
      'Tyler',
      'Metro Boomin',
      'Cardi B',
      'Pitbull',
      'Keyshia Cole',
      'HUGEL',
      'Drake',
      'LISA',
      'Rihanna',
      'Linkin Park',
      'YO YO HONEY SINGH',
      'The Police',
      'Don Toliver',
      'Imagine Dragons',
      'Akon',
      'Central Cee',
      'Flo Rida',
      '2Pac',
      'Future',
      'Post Malone',
      'Dr. Dre',
      'Ellie Goulding',
      'Ed Sheeran',
      'Sia',
      'Jennifer Lopez',
      'John Legend',
    ]
  };

  /* statik yedek — tüm canlı kaynaklar düşerse ana sayfa yine dolar
   * (saavn: önekli olanlar kendi proxy'mizden her zaman çalar) */
  var STATIC_REC = {
    tr: [
      { id: 'saavn:rCy4ApR7', title: 'Şımarık', artist: 'Tarkan', duration: '03:55' },
      { id: 'saavn:6VEeQ_5s', title: 'Gülü Susuz', artist: 'Sezen Aksu', duration: '02:03' },
      { id: 'TpfTu5l5EyY', title: 'Cambaz', artist: 'mor ve ötesi', duration: '03:51' },
      { id: 'un_SpHUxfq4', title: 'Ankara Rüzgarı', artist: 'Mavi Işıklar', duration: '02:24' },
      { id: '3aGiRHbXOrA', title: 'Islak Islak', artist: 'Barış Akarsu', duration: '04:47' },
      { id: 'tpLHJput8mc', title: 'Bir Derdim Var', artist: 'mor ve ötesi', duration: '03:25' },
      { id: 'Ql8W_4wS9xc', title: 'Bir Sevmek Bin Defa Ölmek Demekmiş', artist: 'Barış Akarsu', duration: '04:08' },
      { id: 'g4aBjmVZRvw', title: 'Kupa Kızı Ve Sinek Valesi', artist: 'Teoman', duration: '04:56' },
      { id: 'xu1TZkxYDiE', title: 'Mayın Tarlası', artist: 'Şebnem Ferah', duration: '05:24' },
      { id: 'khD07C-YDL4', title: 'Ceviz Ağacı', artist: 'Cem Karaca', duration: '05:50' },
      { id: '4L1C5FRIdiw', title: 'Düşler Sokağı', artist: 'Feridun Düzağaç', duration: '04:30' },
      { id: 'aRsi3SHma6c', title: 'Dönence', artist: 'Barış Manço', duration: '06:45' },
      { id: 'FJ5-ttwIBkI', title: 'Dönence', artist: 'Barış Manço', duration: '06:51' },
      { id: 'gRxZo8ZAvWI', title: 'Bırak Kadının Olayım', artist: 'Şebnem Ferah', duration: '04:04' },
      { id: 'UP2E-0-cN_U', title: 'Bak', artist: 'Pilli Bebek', duration: '04:36' },
      { id: 'Oy4escPTna4', title: 'Sigara', artist: 'Şebnem Ferah', duration: '04:55' },
      { id: '1uGfTVzO1ZA', title: 'Deli Kızım Uyan', artist: 'Şebnem Ferah', duration: '04:26' },
      { id: '_OMnH5YeoJk', title: 'Beyoğlu', artist: 'Athena', duration: '03:15' },
      { id: 'TZx4yYzVCK0', title: 'Bu Aşk Fazla Sana', artist: 'Şebnem Ferah', duration: '04:29' },
      { id: '8lwmtuLJMBo', title: 'Islak Islak', artist: 'Cem Karaca', duration: '04:51' },
      { id: 'cTIytynemno', title: 'Gidiyorum', artist: 'Kıraç', duration: '04:02' },
      { id: 'ODRwgf5kINo', title: 'Atabarı', artist: 'Destan', duration: '03:16' },
      { id: 'PdhxBHbfyvw', title: 'Mavi', artist: 'Barış Akarsu', duration: '04:26' },
      { id: 'B4HYJ6GeQB4', title: 'Cem Karaca - Kendim Ettim Kendim Buldum (Official Audio)', artist: 'Yavuz Burç Plakçılık', duration: '04:00' },
      { id: '8uaDjvrC938', title: 'Işığa Doğru', artist: 'Ayna', duration: '04:04' },
      { id: 'pTYIf2pkxzQ', title: 'Nothing Else Matters', artist: 'Metallica', duration: '06:29' },
      { id: 'xbU2REZ8KOU', title: 'Geç Kaldım', artist: 'Hayko Cepkin', duration: '04:50' },
      { id: 'd2CZU-idsFw', title: 'Çiğdem Çiçek', artist: 'Ahmet Kaya', duration: '01:49' },
      { id: 'PMQj3-5YLHg', title: 'Arka Mahalle', artist: 'Ahmet Kaya', duration: '04:22' },
      { id: 'oMOTB3g6D2E', title: 'Kara Yazı', artist: 'Ahmet Kaya', duration: '02:53' },
      { id: 'fcdQh0Y_8pU', title: 'Geceye Sözüm Var (Canlı Konser) | Pop Arabesk | Anatolia Sou', artist: 'Anatolia Sound', duration: '04:38' },
      { id: 'e93teDiOtQg', title: 'Ölümsüz Aşklar', artist: 'Ebru Gündeş', duration: '04:51' },
      { id: 'l4cao5sAkag', title: 'Elimde Fotoğrafın', artist: 'Bergen', duration: '06:56' },
      { id: 'iwSH1c5auv8', title: 'Dargınım', artist: 'Hüseyin Altın', duration: '05:42' },
      { id: 'Zl2aqkY4pbg', title: 'Bu Nasıl Dünya (Ağlatan Damar Arabesk)', artist: 'Arabesk Durağı Official', duration: '05:01' },
      { id: 'XZMiNkHXbKY', title: 'Seni Yazdım', artist: 'Müslüm Gürses', duration: '04:37' },
      { id: 'IVJlNRMailw', title: 'Kurşun Adres Sormaz Ki', artist: 'Ebru Gündeş', duration: '05:29' },
      { id: '88DyR5ZQipE', title: 'Lafı Mı Olur (Remix)', artist: 'Kibariye', duration: '03:05' },
    ],
    en: [
      { id: 'MBJFPq2Llps', title: 'Rap God', artist: 'Eminem', duration: '06:04' },
      { id: '3_g2un5M350', title: 'Starboy (feat. Daft Punk)', artist: 'The Weeknd', duration: '03:51' },
      { id: 'B_1moEBS4TE', title: 'Hate It Or Love It (feat. 50 Cent)', artist: 'The Game', duration: '03:27' },
      { id: 'hp-LaDjrNOc', title: 'Never Lose Me', artist: 'Flo Milli', duration: '02:06' },
      { id: 'EZE62LpaqHg', title: 'See You Again (feat. Kali Uchis)', artist: 'Tyler, The Creator', duration: '03:01' },
      { id: 'CmSRd6S9Gx4', title: 'Too Many Nights (feat. Don Toliver)', artist: 'Metro Boomin', duration: '03:20' },
      { id: 'vkGp69seHcc', title: 'Bodak Yellow', artist: 'Cardi B', duration: '03:44' },
      { id: 'E2lX1ZovtcA', title: 'Give Me Everything (feat. Nayer)', artist: 'Pitbull', duration: '04:13' },
      { id: 'wZaotY2V3gY', title: 'Love', artist: 'Keyshia Cole', duration: '04:16' },
      { id: 'i34pFNr42mc', title: 'Jamaican (Bam Bam)', artist: 'HUGEL', duration: '02:37' },
      { id: 'COz9lDCFHjw', title: 'Passionfruit', artist: 'Drake', duration: '04:59' },
      { id: 'zASBUGhofHk', title: 'Rockstar', artist: 'LISA', duration: '02:19' },
      { id: 'C75J03JXz24', title: 'Don\'t Stop The Music', artist: 'Rihanna', duration: '04:28' },
      { id: 'BLZWkjBXfN8', title: 'In the End', artist: 'Linkin Park', duration: '03:37' },
      { id: 'R7JjuceJzFY', title: 'BLUE EYES', artist: 'YO YO HONEY SINGH', duration: '03:41' },
      { id: '-SaUrDhp034', title: 'Every Breath You Take', artist: 'The Police', duration: '04:14' },
      { id: 'AVN7SJkNOR0', title: 'Lose My Mind [From F1® The Movie] (feat. Doja Cat)', artist: 'Don Toliver', duration: '03:30' },
      { id: 'FrsOnNxIrg8', title: 'God\'s Plan', artist: 'Drake', duration: '03:19' },
      { id: 'Kx7B-XvmFtE', title: 'Believer', artist: 'Imagine Dragons', duration: '03:25' },
      { id: 'sek92Vt_Awc', title: 'Lonely', artist: 'Akon', duration: '03:56' },
      { id: 'Txnqzr_DZYg', title: 'Doja', artist: 'Central Cee', duration: '01:38' },
      { id: 'uUL8a7eJCk8', title: 'Low (feat. T-Pain)', artist: 'Flo Rida', duration: '03:52' },
      { id: 'zgZ52M4a_R0', title: 'All Eyez On Me (feat. Big Syke)', artist: '2Pac', duration: '05:08' },
      { id: '5HZ7QBnMX34', title: 'Smack That (feat. Eminem)', artist: 'Akon', duration: '03:33' },
      { id: '6f8gDL-wPN8', title: 'Life Is Good (feat. Drake)', artist: 'Future', duration: '03:58' },
      { id: 'r7Rn4ryE_w8', title: 'Sunflower (Spider-Man: Into the Spider-Verse)', artist: 'Post Malone', duration: '02:39' },
      { id: 'Qeem6ZVr8Ic', title: 'Still D.R.E. (feat. Snoop Dogg)', artist: 'Dr. Dre', duration: '04:31' },
      { id: '6eW99oNNRvI', title: 'Love Me Like You Do (From "Fifty Shades Of Grey")', artist: 'Ellie Goulding', duration: '04:13' },
      { id: 'xTvyyoF_LZY', title: 'Shape of You', artist: 'Ed Sheeran', duration: '03:54' },
      { id: 'cfhwSpSDA9c', title: 'Unstoppable', artist: 'Sia', duration: '03:38' },
      { id: 'gDRL47NzG5o', title: 'On The Floor (Radio Edit)', artist: 'Jennifer Lopez', duration: '03:51' },
      { id: 'J7p4bzqLvCw', title: 'Blinding Lights', artist: 'The Weeknd', duration: '03:22' },
      { id: 'ORrFJ63nlcA', title: 'Perfect', artist: 'Ed Sheeran', duration: '04:24' },
      { id: 'sQtnhwU2R9Y', title: 'All of Me', artist: 'John Legend', duration: '04:30' },
      { id: 'Kcj5-jWxgKs', title: 'Let Me Down Slowly', artist: 'Alec Benjamin', duration: '02:50' },
      { id: 'v_Xn0sS_fOs', title: 'Goodness Of God (Live)', artist: 'CeCe Winans', duration: '04:58' },
      { id: 'kIft-LUHHVA', title: 'Espresso', artist: 'Sabrina Carpenter', duration: '02:56' },
      { id: 'x_XS5q0EUQs', title: 'Another Day in Paradise', artist: 'Phil Collins', duration: '05:24' },
      { id: 'qRkYkbJywlQ', title: 'OPM HITS CLASSIC OPM ALL TIME FAVORITES LOVE SONGS', artist: 'Rai sounds R', duration: '09:38' },
      { id: '-5qqrMu_AZc', title: 'Gangsta\'s Paradise', artist: 'Coolio', duration: '04:01' },
    ]
  };

  var YT_WEB_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';

  /* Piped örnekleri — Cloudflare çıkış IP'lerinden erişilebilen
   * arama/öneri kaynağı (YouTube arama uçları CF'de HTML bot sayfası
   * döndürür; çözümleme/player uçları ise çalışır — roller ayrılmıştır) */
  var PIPED_INSTANCES = [
    'https://pipedapi.ducks.party',
    'https://pipedapi.reallyaweso.me',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de'
  ];

  var CLIENTS = {
    WEB_REMIX: {
      host: 'music.youtube.com',
      path: '/youtubei/v1/search?prettyPrint=false&key=' + YT_WEB_KEY,
      name: 'WEB_REMIX', ver: '1.20240403.01.00',
      ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    },
    IOS: {
      host: 'www.youtube.com',
      path: '/youtubei/v1/player?prettyPrint=false',
      name: 'IOS', ver: '21.03.2',
      ua: 'com.google.ios.youtube/21.03.2(iPhone16,2; U; CPU iOS 18_7_2 like Mac OS X)',
      extra: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.7.2.22H124' }
    },
    ANDROID_VR: {
      host: 'www.youtube.com',
      path: '/youtubei/v1/player?prettyPrint=false',
      name: 'ANDROID_VR', ver: '1.61.48',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      extra: { androidSdkVersion: 32, osName: 'Android', osVersion: '12L', androidClientVersion: '1.61.48' }
    }
  };

  /* songs filtresi (YouTube Music arama) */
  var SONGS_FILTER = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';

  /* ---------------- bellek içi önbellek ---------------- */

  var MEM = {
    rec: new Map(),     /* lang|seed -> {t, v} */
    search: new Map(),  /* lang|q -> {t, v} */
    resolve: new Map(), /* videoId -> {t, v} */
    max: 300
  };

  function memGet(map, key, ttlMs) {
    var e = map.get(key);
    if (!e) { return null; }
    if (Date.now() - e.t > ttlMs) { map.delete(key); return null; }
    return e.v;
  }
  function memPut(map, key, val) {
    if (map.size > MEM.max) {
      var first = map.keys().next().value;
      map.delete(first);
    }
    map.set(key, { t: Date.now(), v: val });
  }

  /* ---------------- innertube çağrısı ---------------- */

  function innertube(client, body, lang) {
    var lg = LANGS[lang] || LANGS.tr;
    var ctx = {
      clientName: client.name,
      clientVersion: client.ver,
      hl: lg.hl,
      gl: lg.gl,
      userAgent: client.ua
    };
    if (client.extra) {
      for (var k in client.extra) { ctx[k] = client.extra[k]; }
    }
    var payload = { context: { client: ctx } };
    for (var k2 in body) { payload[k2] = body[k2]; }
    return fetch('https://' + client.host + client.path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': client.ua,
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    });
  }

  /* ---------------- yanıt ayrıştırma ---------------- */

  function textOf(col) {
    /* musicResponsiveListItemFlexColumnRenderer -> düz metin */
    try {
      var r = col.musicResponsiveListItemFlexColumnRenderer;
      if (!r) { return ''; }
      var runs = (r.text && r.text.runs) || [];
      var out = [];
      for (var i = 0; i < runs.length; i++) { out.push(runs[i].text || ''); }
      return out.join('');
    } catch (e) { return ''; }
  }

  function thumbOf(item) {
    try {
      var th = item.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
      return th[th.length - 1].url;
    } catch (e) { return ''; }
  }

  var DUR_RE = /^(\d{1,2}:)?\d{1,2}:\d{2}$/;

  function parseSongItem(item) {
    try {
      var cols = item.flexColumns || [];
      var title = textOf(cols[0]);
      var artist = '';
      var duration = '';
      for (var i = 1; i < cols.length; i++) {
        var t = textOf(cols[i]);
        if (!t) { continue; }
        if (DUR_RE.test(t.trim())) { duration = t.trim(); }
        else if (!artist) { artist = t.split(' • ')[0].split(' - ')[0]; }
      }
      var id = '';
      try { id = item.playlistItemData.videoId; } catch (e1) {}
      if (!id) {
        try { id = item.navigationEndpoint.watchEndpoint.videoId; } catch (e2) {}
      }
      if (!id) { return null; }
      if (!title) { return null; }
      return {
        id: id,
        title: title,
        artist: artist || '—',
        duration: duration || '',
        thumb: '/api/cover/' + id
      };
    } catch (e) { return null; }
  }

  function collectSongs(data) {
    var out = [];
    var seen = {};
    try {
      var tabs = (data.contents.tabbedSearchResultsRenderer || {}).tabs || [];
      var contents = [];
      var i;
      for (i = 0; i < tabs.length; i++) {
        try {
          var sl = tabs[i].tabRenderer.content.sectionListRenderer;
          if (sl && sl.contents) { contents = sl.contents; break; }
        } catch (e) {}
      }
      for (i = 0; i < contents.length; i++) {
        var shelf = contents[i].musicShelfRenderer;
        if (!shelf || !shelf.contents) { continue; }
        for (var j = 0; j < shelf.contents.length; j++) {
          var it = shelf.contents[j].musicResponsiveListItemRenderer;
          if (!it) { continue; }
          var song = parseSongItem(it);
          if (song && !seen[song.id]) { seen[song.id] = 1; out.push(song); }
        }
      }
    } catch (e2) {}
    return out;
  }

  /* ---------------- JioSaavn köprüsü (kendi proxy'miz) ---------------- */

  var SAAVN_MIRRORS = [
    'https://orsaymusic-saavn.akcayemircan-56.workers.dev',
    'https://jiosavan-api-with-playlist.vercel.app'
  ];
  var saavnIdx = 0;
  var SAAVN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36';

  function saavnGet(path, tries) {
    tries = tries == null ? SAAVN_MIRRORS.length : tries;
    if (tries <= 0) { return Promise.reject(new Error('müzik servisi yanıt vermiyor')); }
    var inst = SAAVN_MIRRORS[saavnIdx % SAAVN_MIRRORS.length];
    saavnIdx++;
    return fetch(inst + path, {
      headers: { 'User-Agent': SAAVN_UA },
      signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined
    }).then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    }).catch(function () { return saavnGet(path, tries - 1); });
  }

  function parseSaavnSong(s) {
    try {
      if (!s || !s.id || !s.name) { return null; }
      var singers = [];
      var seenA = {};
      var arts = (s.artists && s.artists.all) || [];
      for (var i = 0; i < arts.length; i++) {
        var a = arts[i];
        if (!a || !a.name) { continue; }
        if (a.role === 'singer' || a.role === 'primary' || arts.length <= 2) {
          if (!seenA[a.name]) { seenA[a.name] = 1; singers.push(a.name); }
        }
      }
      var artist = singers.join(', ') || '—';
      var dur = parseInt(s.duration, 10) || 0;
      var name = String(s.name || '')
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      return {
        id: 'saavn:' + s.id,
        title: name,
        artist: artist,
        duration: dur ? fmtDur(dur) : '',
        thumb: '/api/cover/saavn:' + s.id
      };
    } catch (e) { return null; }
  }

  function saavnSearch(q) {
    return saavnGet('/api/search/songs?query=' + encodeURIComponent(q) + '&limit=20').then(function (d) {
      var raw = (d && d.data && (d.data.results || d.data)) || [];
      if (!Array.isArray(raw)) { raw = []; }
      var out = [], seen = {};
      for (var i = 0; i < raw.length; i++) {
        var s = parseSaavnSong(raw[i]);
        if (s && !seen[s.id]) { seen[s.id] = 1; out.push(s); }
      }
      if (!out.length) { throw new Error('sonuç yok'); }
      return out;
    });
  }

  function saavnCover(sid) {
    return saavnGet('/api/songs/' + encodeURIComponent(sid)).then(function (d) {
      var arr = (d && d.data) || [];
      var s = Array.isArray(arr) ? arr[0] : arr;
      var img = (s && s.image) || [];
      return img.length ? img[img.length - 1].url : '';
    });
  }

  /* ---------------- Piped arama/öneri ---------------- */

  var pipedIdx = 0;

  function pipedSearchOnce(inst, q) {
    return fetch(inst + '/search?q=' + encodeURIComponent(q) + '&filter=music_songs', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
    }).then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    });
  }

  function parsePipedItem(it) {
    try {
      if (!it || it.type !== 'stream') { return null; }
      /* videoId alanı yok olabilir — /watch?v=ID adresinden çıkar */
      var id = it.videoId || '';
      if (!id && it.url) {
        var m = /[?&]v=([\w-]{6,20})/.exec(it.url);
        if (m) { id = m[1]; }
      }
      if (!id) { return null; }
      var artist = it.uploaderName || '';
      artist = artist.replace(/\s*-\s*Topic\s*$/i, '');   /* "Tarkan - Topic" -> "Tarkan" */
      return {
        id: id,
        title: it.title || '',
        artist: artist || '—',
        duration: it.durationStr || (it.duration ? fmtDur(it.duration) : ''),
        thumb: '/api/cover/' + id
      };
    } catch (e) { return null; }
  }

  function fmtDur(sec) {
    sec = parseInt(sec, 10) || 0;
    var m = Math.floor(sec / 60), r = sec - m * 60;
    return (m < 10 ? '0' + m : m) + ':' + (r < 10 ? '0' + r : r);
  }

  /* sıradaki canlı Piped örneğiyle arama (birkaç örnek döner) */
  function pipedSearch(q, tries) {
    tries = tries == null ? PIPED_INSTANCES.length : tries;
    if (tries <= 0) { return Promise.reject(new Error('piped örnekleri yanıt vermiyor')); }
    var inst = PIPED_INSTANCES[pipedIdx % PIPED_INSTANCES.length];
    pipedIdx++;
    return pipedSearchOnce(inst, q)
      .then(function (d) {
        var raw = (d && d.items) || [];
        var out = [], seen = {};
        for (var i = 0; i < raw.length; i++) {
          var s = parsePipedItem(raw[i]);
          if (s && !seen[s.id]) { seen[s.id] = 1; out.push(s); }
        }
        if (!out.length) { throw new Error('sonuç yok'); }
        return out;
      })
      .catch(function () { return pipedSearch(q, tries - 1); });
  }

  /* ---------------- arama ---------------- */

  function search(q, lang) {
    lang = LANGS[lang] ? lang : 'tr';
    var ck = lang + '|' + q.toLowerCase();
    var hit = memGet(MEM.search, ck, 6 * 60 * 60 * 1000);
    if (hit) { return Promise.resolve(hit); }
    return pipedSearch(q).then(function (items) {
      var res = { ok: true, items: items.slice(0, 24), lang: lang };
      memPut(MEM.search, ck, res);
      return res;
    }).catch(function () {
      /* yedek: YouTube Music innertube (bazı bölgelerde çalışabilir) */
      return innertube(CLIENTS.WEB_REMIX, { query: q, params: SONGS_FILTER }, lang)
        .then(function (data) {
          var items2 = collectSongs(data);
          if (!items2.length) { throw new Error('sonuç yok'); }
          var res2 = { ok: true, items: items2.slice(0, 24), lang: lang };
          memPut(MEM.search, ck, res2);
          return res2;
        });
    }).catch(function (e) {
      return { ok: false, error: 'Arama yapılamadı: ' + (e.message || 'bilinmeyen hata') };
    });
  }

  /* ---------------- öneriler ---------------- */

  function recommend(lang, seed) {
    lang = LANGS[lang] ? lang : 'tr';
    seed = parseInt(seed, 10) || 0;
    var ck = lang + '|' + seed;
    var hit = memGet(MEM.rec, ck, 3 * 60 * 60 * 1000);
    if (hit) { return Promise.resolve(hit); }

    /* sanatçı havuzundan 5 sanatçı seç, Piped ile her sanatçıdan şarkı topla */
    var arts = REC_ARTISTS[lang] || REC_ARTISTS.tr;
    var picked = [];
    var i;
    for (i = 0; i < 5; i++) {
      var art = arts[(seed * 5 + i) % arts.length];
      if (picked.indexOf(art) < 0) { picked.push(art); }
    }

    function artistSongs(artistName) {
      return pipedSearch(artistName).then(function (list) {
        var filtered = [];
        for (var k = 0; k < list.length && filtered.length < 4; k++) {
          if (list[k].artist.toLowerCase().indexOf(artistName.toLowerCase()) >= 0) {
            filtered.push(list[k]);
          }
        }
        return filtered;
      }).catch(function () { return []; });
    }

    return Promise.all(picked.map(artistSongs)).then(function (lists) {
      var seen = {};
      var seenTitle = {};
      var items = [];
      var a, b;
      for (a = 0; a < lists.length; a++) {
        for (b = 0; b < lists[a].length; b++) {
          var s = lists[a][b];
          var tk = s.title.toLowerCase().replace(/\s*\(.*?\)\s*/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
          if (!seen[s.id] && !seenTitle[tk]) {
            seen[s.id] = 1;
            seenTitle[tk] = 1;
            items.push(s);
          }
        }
      }
      /* az geldiyse 5 sanatçı daha */
      if (items.length < 10) {
        var extra = [];
        for (var e = 0; e < 5; e++) {
          var art2 = arts[(seed * 5 + 5 + e) % arts.length];
          if (picked.indexOf(art2) < 0 && extra.indexOf(art2) < 0) { extra.push(art2); }
        }
        return Promise.all(extra.map(artistSongs)).then(function (more) {
          return lists.concat(more);
        }).then(mergeLists);
      }
      return mergeLists(lists);

      function mergeLists(all) {
        var seen2 = {}, seenT2 = {}, items2 = [];
        for (var x = 0; x < all.length; x++) {
          for (var y = 0; y < all[x].length; y++) {
            var s2 = all[x][y];
            var tk2 = s2.title.toLowerCase().replace(/\s*\(.*?\)\s*/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
            if (!seen2[s2.id] && !seenT2[tk2]) { seen2[s2.id] = 1; seenT2[tk2] = 1; items2.push(s2); }
          }
        }
        return items2;
      }
    }).then(function (items) {
      if (!items.length) { throw new Error('öneri alınamadı'); }
      var res = { ok: true, items: items.slice(0, 30), lang: lang, seed: seed };
      memPut(MEM.rec, ck, res);
      return res;
    }).catch(function (e) {
      /* canlı öneriler düşerse statik yedek (saavn tohumları her zaman çalar) */
      var st = (STATIC_REC[lang] || STATIC_REC.tr).slice();
      var rot = seed % st.length;
      var mixed = st.slice(rot).concat(st.slice(0, rot));
      var out = [], m;
      for (m = 0; m < mixed.length; m++) {
        out.push({
          id: mixed[m].id,
          title: mixed[m].title,
          artist: mixed[m].artist,
          duration: mixed[m].duration,
          thumb: '/api/cover/' + mixed[m].id
        });
      }
      var resf = { ok: true, items: out, lang: lang, seed: seed, fallback: true };
      memPut(MEM.rec, ck, resf);
      return resf;
    });
  }

  /* ---------------- Piped ses yedeği ---------------- */

  function pipedStreams(videoId, tries) {
    tries = tries == null ? 2 : tries;
    if (tries <= 0) { return Promise.reject(new Error('piped ses akışı yok')); }
    var inst = PIPED_INSTANCES[0];
    return fetch(inst + '/streams/' + videoId, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined
    }).then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status); }
      return r.json();
    }).then(function (d) {
      var out = [];
      var list = (d && d.audioStreams) || [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (!a || !a.url) { continue; }
        out.push({
          itag: a.itag || 140,
          kind: 'audio',
          mime: (a.mimeType || 'audio/mp4').split(';')[0],
          bitrate: a.bitrate || 0,
          url: a.url,
          ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'
        });
      }
      /* m4a (140) önce — TV uyumluluğu */
      out.sort(function (x, y) {
        var ox = x.itag === 140 ? 0 : (x.itag === 251 ? 1 : 2);
        var oy = y.itag === 140 ? 0 : (y.itag === 251 ? 1 : 2);
        return ox - oy;
      });
      if (!out.length) { throw new Error('piped ses yok'); }
      return {
        ok: true,
        id: videoId,
        title: (d && d.title) || '',
        artist: (d && (d.uploaderName || d.uploader)) || '',
        duration: (d && d.duration) || 0,
        streams: out,
        via: 'piped'
      };
    }).catch(function () { return pipedStreams(videoId, tries - 1); });
  }

  /* ---------------- ses çözümleme ---------------- */

  var AUDIO_ITAGS = [140, 251, 139];   /* m4a 128k, webm opus, m4a 48k */
  var VIDEO_ITAG = 18;                  /* 360p muxed — SEF yedeği */

  function pickStreams(data, ua, kind) {
    var out = [];
    var sd = data.streamingData || {};
    var all = (sd.formats || []).concat(sd.adaptiveFormats || []);
    var i, f;
    for (i = 0; i < all.length; i++) {
      f = all[i];
      if (!f || !f.url) { continue; }
      if (AUDIO_ITAGS.indexOf(f.itag) >= 0) {
        out.push({
          itag: f.itag, kind: 'audio',
          mime: (f.mimeType || 'audio/mp4').split(';')[0],
          bitrate: f.bitrate || 0,
          url: f.url, ua: ua
        });
      } else if (f.itag === VIDEO_ITAG && kind !== 'audio') {
        out.push({
          itag: f.itag, kind: 'video',
          mime: (f.mimeType || 'video/mp4').split(';')[0],
          bitrate: f.bitrate || 0,
          url: f.url, ua: ua
        });
      }
    }
    /* TV önceliği: 140 (m4a) her şeyden önce — eski TV'ler webm/opus çalamaz.
     * Sıra: m4a 128k → webm opus → m4a 48k → (varsa) 360p görüntülü yedek */
    var order = { 140: 0, 251: 1, 139: 2 };
    out.sort(function (a, b) {
      var oa = a.kind === 'video' ? 9 : (order[a.itag] != null ? order[a.itag] : 5);
      var ob = b.kind === 'video' ? 9 : (order[b.itag] != null ? order[b.itag] : 5);
      return oa - ob;
    });
    return out;
  }

  function resolve(videoId, title, artist) {
    var hit = memGet(MEM.resolve, videoId, 50 * 60 * 1000);
    if (hit) { return Promise.resolve(hit); }

    /* JioSaavn şarkısı — kendi proxy'mizden doğrudan CDN (her zaman çalar) */
    if (videoId.indexOf('saavn:') === 0) {
      var sid = videoId.slice(6);
      return saavnGet('/api/songs/' + encodeURIComponent(sid)).then(function (d) {
        var arr = (d && d.data) || [];
        var s = Array.isArray(arr) ? arr[0] : arr;
        var dl = (s && s.downloadUrl) || [];
        var streams = [];
        for (var i = 0; i < dl.length; i++) {
          if (!dl[i] || !dl[i].url) { continue; }
          var kb = parseInt(dl[i].quality, 10) || 160;
          streams.push({ itag: kb, kind: 'audio', mime: 'audio/mp4', bitrate: kb * 1000, url: dl[i].url, ua: SAAVN_UA });
        }
        streams.sort(function (a, b) { return b.itag - a.itag; });
        if (!streams.length) { throw new Error('akış yok'); }
        var parsed = parseSaavnSong(s);
        var res = {
          ok: true, id: videoId,
          title: (parsed && parsed.title) || title || '',
          artist: (parsed && parsed.artist) || artist || '',
          duration: parseInt(s.duration, 10) || 0,
          streams: streams, via: 'saavn'
        };
        memPut(MEM.resolve, videoId, res);
        return res;
      }).catch(function (e) {
        return { ok: false, error: 'Şarkı çözümlenemedi: ' + (e.message || 'bilinmeyen hata') };
      });
    }

    function tryClient(clientName) {
      return innertube(CLIENTS[clientName], {
        videoId: videoId, contentCheckOk: true, racyCheckOk: true
      }, 'tr').then(function (data) {
        var st = (data.playabilityStatus || {}).status;
        if (st !== 'OK') { throw new Error(st || 'oynatılamaz'); }
        var streams = pickStreams(data, CLIENTS[clientName].ua, clientName === 'IOS' ? 'audio' : 'any');
        if (!streams.length) { throw new Error('ses akışı yok'); }
        var artist = ((data.videoDetails || {}).author) || '';
        artist = artist.replace(/\s*-\s*Topic\s*$/i, '');   /* "Sezen Aksu - Topic" -> "Sezen Aksu" */
        return {
          ok: true,
          id: videoId,
          title: ((data.videoDetails || {}).title) || '',
          artist: artist,
          duration: parseInt(((data.videoDetails || {}).lengthSeconds) || '0', 10) || 0,
          streams: streams,
          via: clientName
        };
      });
    }

    function resolveOnce() {
      return tryClient('IOS').catch(function () { return tryClient('ANDROID_VR'); });
    }
    function delay(ms) {
      return new Promise(function (res) { setTimeout(res, ms); });
    }

    /* YouTube bot kontrolü veri merkezi IP'lerinde OLASILKSALDIR —
     * aynı istek bazen geçer. 4 denemeli zincir; hepsi düşerse Piped
     * ses yedeği (bot kontrolünü bypass eden vekil akışlar). */
    function saavnTitleMatch() {
      if (!title) { return Promise.reject(new Error('başlık yok')); }
      var q = title + (artist && artist !== '—' ? ' ' + artist : '');
      return saavnSearch(q).then(function (items) {
        if (!items.length) { throw new Error('eşleşme yok'); }
        return resolve(items[0].id);
      });
    }

    return resolveOnce()
      .catch(function () { return delay(200).then(resolveOnce); })
      .catch(function () { return delay(500).then(resolveOnce); })
      .catch(function () { return delay(1200).then(resolveOnce); })
      .catch(function () { return pipedStreams(videoId); })
      .catch(function () { return saavnTitleMatch(); })
      .then(function (res) {
        memPut(MEM.resolve, videoId, res);
        return res;
      })
      .catch(function (e) {
        return { ok: false, error: 'Şarkı çözümlenemedi: ' + (e.message || 'bilinmeyen hata') };
      });
  }

  /* ---------------- dışa açılan ---------------- */

  root.ORSEN = {
    VERSION: VERSION,
    LANGS: LANGS,
    REC_QUERIES: REC_QUERIES,
    search: search,
    recommend: recommend,
    resolve: resolve,
    saavnCover: saavnCover
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
