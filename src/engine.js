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
    var qs = REC_QUERIES[lang] || REC_QUERIES.tr;
    /* tohum bazlı rotasyon: tohumdan başlayarak 3 sorgu seç */
    var picked = [];
    var i;
    for (i = 0; i < 3; i++) {
      picked.push(qs[(seed * 3 + i) % qs.length]);
    }
    return Promise.all(picked.map(function (q) {
      return pipedSearch(q).catch(function () { return []; });
    })).then(function (lists) {
      var seen = {};
      var items = [];
      var a, b;
      for (a = 0; a < lists.length; a++) {
        for (b = 0; b < lists[a].length; b++) {
          var s = lists[a][b];
          if (!seen[s.id]) { seen[s.id] = 1; items.push(s); }
        }
      }
      if (!items.length) { throw new Error('öneri alınamadı'); }
      var res = { ok: true, items: items.slice(0, 30), lang: lang, seed: seed };
      memPut(MEM.rec, ck, res);
      return res;
    }).catch(function (e) {
      return { ok: false, error: 'Öneriler alınamadı: ' + (e.message || 'bilinmeyen hata') };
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

  function resolve(videoId) {
    var hit = memGet(MEM.resolve, videoId, 50 * 60 * 1000);
    if (hit) { return Promise.resolve(hit); }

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
    return resolveOnce()
      .catch(function () { return delay(200).then(resolveOnce); })
      .catch(function () { return delay(500).then(resolveOnce); })
      .catch(function () { return delay(1200).then(resolveOnce); })
      .catch(function () { return pipedStreams(videoId); })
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
    resolve: resolve
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
