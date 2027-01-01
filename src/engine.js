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
      { id: 'saavn:jZzl-8Fi', title: 'Sezen Aksu Ninni', artist: 'Sezen Aksu', duration: '03:06' },
      { id: 'saavn:Kd1gHk24', title: 'La\'l (feat. Sezen Aksu)', artist: 'Fahir Atakoglu, Sezen Aksu', duration: '03:23' },
      { id: 'saavn:Cn4LrNji', title: 'Sevme Gönlüm Sevme | Sezen Aksu Cover', artist: 'Fahir Atakoglu, Sezen Aksu', duration: '03:21' },
      { id: 'saavn:t7FgQeQE', title: 'Mavi', artist: 'Barış Akarsu', duration: '04:25' },
      { id: 'saavn:pv3I0Z5Q', title: 'Gel Gör Beni Aşk Neyledi', artist: 'Barış Akarsu', duration: '03:55' },
      { id: 'saavn:m7xW-SBc', title: 'Amasra', artist: 'Barış Akarsu', duration: '04:16' },
      { id: 'saavn:S2sBLDOt', title: 'Yazdan Kalma', artist: 'Barış Akarsu', duration: '03:35' },
      { id: 'saavn:KAQLObl4', title: 'Yollar', artist: 'Teoman', duration: '04:04' },
      { id: 'saavn:ZACADJ6g', title: 'Ne Ekmek Ne De Su', artist: 'Teoman', duration: '04:01' },
      { id: 'saavn:s_m-Mm3y', title: 'Yarın Olmaz', artist: 'Teoman', duration: '03:53' },
      { id: 'saavn:Zs3ytuEk', title: 'Mat. Teoman Bölükbaşı Maske', artist: 'Teoman Bölükbaşı', duration: '03:23' },
      { id: 'saavn:52COQaoT', title: 'İnce Buz Üstünde  Yürüyorum (feat. Şebnem Ferah)', artist: 'Cem Adrian, Şebnem Ferah', duration: '06:06' },
      { id: 'saavn:xqkOnkmW', title: 'Değirmenler', artist: 'Şebnem Ferah', duration: '04:14' },
      { id: 'saavn:cIM4rakY', title: 'Eski (Yaylı Düzenleme)', artist: 'Şebnem Ferah', duration: '05:05' },
      { id: 'saavn:rbY10LE6', title: 'Gel Ey Seher', artist: 'Polad Bülbüloğlu, Şebnem Ferah', duration: '05:24' },
      { id: 'saavn:0qW8SW2g', title: 'Gel Yeter', artist: 'Candan Erçetin', duration: '05:27' },
      { id: 'saavn:La2-S-7r', title: 'Vakit Varken', artist: 'Candan Erçetin', duration: '03:55' },
      { id: 'saavn:S7HzfsyI', title: 'Uzun Kavak Ne Gidersin Engine', artist: 'Candan Erçetin', duration: '04:21' },
      { id: 'saavn:S1XshPoK', title: 'Sessiz Gemi (Sans Toi Je Suis Seul)', artist: 'Candan Erçetin', duration: '03:58' },
      { id: 'saavn:5j7WQO8f', title: 'İstesen De (Ebru Gündeş Dinliyor)', artist: 'Ceren Tekinarslan, Ebru Gündeş', duration: '04:05' },
      { id: 'saavn:gzgsx1LX', title: 'Gönlümün Efendisi (feat. Ebru Gündeş)', artist: 'Murat Yeter, Ebru Gündeş', duration: '04:21' },
      { id: 'saavn:6jMYBkSm', title: 'Bir Sebebi Var', artist: 'Ebru Gündeş', duration: '03:11' },
      { id: 'saavn:QtOIFbEa', title: 'Kaderimsin', artist: 'Ferdi Tayfur', duration: '03:32' },
      { id: 'saavn:60bru9m7', title: 'Çok Bekledim', artist: 'Ferdi Tayfur', duration: '03:56' },
      { id: 'saavn:HtKPrO6M', title: 'Sanma Sana Dönerim', artist: 'Ferdi Tayfur', duration: '03:42' },
      { id: 'saavn:7MALO7U4', title: 'Sana Ne', artist: 'Ferdi Tayfur', duration: '04:22' },
      { id: 'saavn:oHezZUFR', title: 'Seni Yazdım Kalbime', artist: 'Kibariye', duration: '05:01' },
      { id: 'saavn:s6QsT89d', title: 'Şarkılar Ağlıyor', artist: 'Kibariye', duration: '05:01' },
      { id: 'saavn:LXEVLTrl', title: 'Neden Ağlıyorsunuz Gözlerim', artist: 'Kibariye', duration: '04:52' },
      { id: 'saavn:1Fu8Baqk', title: 'Ne Biçim Aşk Bu', artist: 'Kibariye', duration: '02:49' },
      { id: 'saavn:7kqE3oH1', title: 'Son Dargınlık', artist: 'Müslüm Gürses', duration: '04:34' },
      { id: 'saavn:kZz74Qsd', title: 'Kara Kaş Gözlerin Elmas', artist: 'Müslüm Gürses', duration: '04:02' },
      { id: 'saavn:eY8fFjwk', title: 'Uzun Hava', artist: 'Müslüm Gürses', duration: '04:08' },
      { id: 'saavn:CQouqocy', title: 'Dünya Hali', artist: 'Müslüm Gürses', duration: '05:25' },
      { id: 'saavn:j94ej333', title: 'Namus Belası', artist: 'Cem Karaca', duration: '05:41' },
      { id: 'saavn:3RtSPBOH', title: 'Zeyno', artist: 'Cem Karaca', duration: '03:17' },
      { id: 'saavn:k7Ff00yq', title: 'Kara Yılan', artist: 'Cem Karaca', duration: '04:19' },
      { id: 'saavn:zF5xqBcw', title: 'İhtiyar Oldum', artist: 'Cem Karaca', duration: '04:22' },
      { id: 'saavn:XyHBHMtc', title: 'Feda (Ağlayan Gitar)', artist: 'Feridun Düzağaç', duration: '03:17' },
      { id: 'saavn:cEnMTZXz', title: 'Senin Şarkın', artist: 'Feridun Düzağaç', duration: '04:06' },
    ],
    en: [
      { id: 'saavn:4dEOll-0', title: 'Easy On Me', artist: 'Adele', duration: '03:44' },
      { id: 'saavn:5YkyAlxF', title: 'Easy On Me', artist: 'Adele', duration: '03:44' },
      { id: 'saavn:qEB0GX-R', title: 'Rolling In The Deep (DJ Metawee Unofficial Remix)', artist: 'Adele', duration: '04:43' },
      { id: 'saavn:wkND1a-i', title: 'Can I Get It', artist: 'Adele', duration: '03:30' },
      { id: 'saavn:QcfFd62t', title: 'Tu Mil Jaaye (From &quot;KING&quot;)', artist: 'Sachin-Jigar, Ed Sheeran, Arij', duration: '05:15' },
      { id: 'saavn:ih6sx2X0', title: 'Tu Mil Jaaye (Arabic Version) (From &quot;KING&quo', artist: 'Sachin-Jigar, Ed Sheeran, Arij', duration: '05:15' },
      { id: 'saavn:viCzovX9', title: 'Tu Mil Jaaye', artist: 'Sachin-Jigar, Ed Sheeran, Arij', duration: '05:15' },
      { id: 'saavn:icJam_5l', title: 'Shape of You', artist: 'Ed Sheeran', duration: '03:53' },
      { id: 'saavn:j5-V3BSp', title: 'Hymn for the Weekend', artist: 'Coldplay', duration: '04:18' },
      { id: 'saavn:HvqTQlx4', title: 'A Sky Full of Stars', artist: 'Coldplay', duration: '04:27' },
      { id: 'saavn:CI0JYs8W', title: 'A Sky Full of Stars', artist: 'Coldplay', duration: '04:27' },
      { id: 'saavn:0yCYhNLi', title: 'My Universe', artist: 'Coldplay, BTS', duration: '03:48' },
      { id: 'saavn:yDeAS8Eh', title: 'Bones', artist: 'Imagine Dragons', duration: '02:45' },
      { id: 'saavn:drvhW8ob', title: 'Enemy (from the series Arcane League of Legends)', artist: 'Imagine Dragons, Jid, Arcane, ', duration: '02:53' },
      { id: 'saavn:SdZc6-ST', title: 'Believer', artist: 'Imagine Dragons', duration: '03:39' },
      { id: 'saavn:vXGLrsk-', title: 'lovely', artist: 'Billie Eilish, Khalid', duration: '03:19' },
      { id: 'saavn:foTfmfuC', title: 'WILDFLOWER', artist: 'Billie Eilish', duration: '04:21' },
      { id: 'saavn:JR8ew5Yw', title: 'BIRDS OF A FEATHER', artist: 'Billie Eilish', duration: '03:30' },
      { id: 'saavn:v0OogPk7', title: 'bad guy', artist: 'Billie Eilish, Justin Bieber', duration: '03:14' },
      { id: 'saavn:TcDP-KUl', title: 'Starboy', artist: 'The Weeknd', duration: '03:50' },
      { id: 'saavn:pizXlfUB', title: 'Blinding Lights', artist: 'The Weeknd', duration: '03:24' },
      { id: 'saavn:pW-kkdqr', title: 'Blinding Lights', artist: 'The Weeknd', duration: '03:24' },
      { id: 'saavn:fW-Mxsnu', title: 'Blinding Lights', artist: 'The Weeknd', duration: '03:20' },
      { id: 'saavn:ZdcslMe3', title: 'The Fate of Ophelia', artist: 'Taylor Swift', duration: '03:46' },
      { id: 'saavn:hmKcnFCt', title: 'The Fate of Ophelia', artist: 'Taylor Swift', duration: '03:46' },
      { id: 'saavn:l62KHVb9', title: 'The Fate of Ophelia', artist: 'Taylor Swift', duration: '03:46' },
      { id: 'saavn:VSPqnaAL', title: 'The Fate of Ophelia', artist: 'Taylor Swift', duration: '03:46' },
      { id: 'saavn:VaNhRJHr', title: 'Die With A Smile', artist: 'Lady Gaga, Bruno Mars', duration: '04:10' },
      { id: 'saavn:jDIdaYzX', title: 'Die With A Smile', artist: 'Lady Gaga, Bruno Mars', duration: '04:11' },
      { id: 'saavn:naLcqtDD', title: 'Die With A Smile', artist: 'Lady Gaga, Bruno Mars', duration: '04:10' },
      { id: 'saavn:uNWdki50', title: 'APT.', artist: 'Rose, Bruno Mars', duration: '02:49' },
      { id: 'saavn:FE4Lharm', title: 'In the End', artist: 'Linkin Park', duration: '03:36' },
      { id: 'saavn:-kHTGQQr', title: 'In the End', artist: 'Linkin Park', duration: '03:39' },
      { id: 'saavn:m3pySywl', title: 'Numb', artist: 'Linkin Park', duration: '03:07' },
      { id: 'saavn:r_-wvwKZ', title: 'Numb', artist: 'Linkin Park', duration: '03:08' },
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
      /* önce JioSaavn (oynatması garanti), düşerse Piped (YouTube) */
      return saavnSearch(artistName).then(function (slist) {
        var sf = [];
        for (var sk = 0; sk < slist.length && sf.length < 4; sk++) {
          if (slist[sk].artist.toLowerCase().indexOf(artistName.toLowerCase()) >= 0) { sf.push(slist[sk]); }
        }
        if (sf.length) { return sf; }
        throw new Error('uygun değil');
      }).catch(function () {
        return pipedSearch(artistName);
      }).then(function (list) {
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
