/* OrsayMusic yönlendiricisi — Worker ve Node test sunucusunda ortak.
 * Rotalar:
 *   GET /api/info                     → sunucu kimliği + diller
 *   GET /api/recommend?lang=tr&seed=N → dil bazlı müzik önerileri
 *   GET /api/search?q=...&lang=tr     → şarkı arama
 *   GET /api/resolve/VIDEOID          → başlık/süre/akış listesi (vekıl URL'lerle)
 *   GET /api/stream/VIDEOID?itag=140  → ses akışı vekili (Range geçişli)
 *   GET /api/cover/VIDEOID[.jpg]      → kapak vekili (önbellekli)
 *   GET /api/health                   → motor + çözümleme öz testi
 *   GET /widgetlist.xml               → Orsay widget kurulum listesi
 *   GET /widget/ORSAYMUSIC.zip        → widget paketi (statik)
 *   diğer                             → statik varlık (site)
 */

var E = globalThis.ORSEN;

var JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*'
};

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: JSON_HEADERS
  });
}

function originOf(request) {
  var u = new URL(request.url);
  return u.protocol + '//' + u.host;
}

/* ---- önbellek (yalnızca Worker'da caches.default var) ---- */

function cacheApi() {
  try {
    if (typeof caches !== 'undefined' && caches.default) { return caches.default; }
  } catch (e) {}
  return null;
}

function cachedJson(request, ttlSec, producer) {
  var c = cacheApi();
  if (!c) { return producer(); }
  return c.match(request).then(function (hit) {
    if (hit) { return hit; }
    return producer().then(function (res) {
      if (res.status === 200) {
        try {
          var cloned = new Response(res.clone().body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=' + ttlSec,
              'Access-Control-Allow-Origin': '*'
            }
          });
          /* önbelleğe koymayı yanıtın akışını engellemeyecek şekilde yap */
          setTimeout(function () {
            try { c.put(request, cloned); } catch (e) {}
          }, 0);
        } catch (e2) {}
      }
      return res;
    });
  });
}

/* ---- akış vekili ---- */

function proxyStream(request, stream) {
  var h = {
    'User-Agent': stream.ua,
    'Accept': '*/*'
  };
  var range = request.headers.get('range');
  /* DASH-optimize googlevideo URL'leri yalnız KAPALI aralıklara cevap
   * verir; açık uçlu (bytes=X-) veya Range'siz istekler 403 yiyor.
   * Oynatıcıların rahat çalışması için her isteği kapalı aralığa çevir. */
  var CHUNK = 104857600;
  if (!range) {
    range = 'bytes=0-' + (CHUNK - 1);
  } else {
    var m = /^bytes=(\d+)-$/.exec(range.trim());
    if (m) {
      var start = parseInt(m[1], 10);
      range = 'bytes=' + start + '-' + (start + CHUNK - 1);
    }
  }
  h.Range = range;
  var init = {
    method: 'GET',
    headers: h,
    redirect: 'follow'
  };
  return fetch(stream.url, init).then(function (up) {
    var out = new Headers();
    var pass = ['content-type', 'content-length', 'content-range', 'last-modified', 'etag'];
    for (var i = 0; i < pass.length; i++) {
      var v = up.headers.get(pass[i]);
      if (v) { out.set(pass[i], v); }
    }
    out.set('Accept-Ranges', 'bytes');
    out.set('Access-Control-Allow-Origin', '*');
    out.set('Cache-Control', 'no-store');
    var body = request.method === 'HEAD' ? null : up.body;
    return new Response(body, { status: up.status, headers: out });
  });
}

/* ---- JioSaavn kapak vekili ---- */

function proxySaavnCover(request, sid) {
  var c = cacheApi();
  var producer = function () {
    return E.saavnCover(sid).then(function (imgUrl) {
      if (!imgUrl) { throw new Error('kapak yok'); }
      return fetch(imgUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36' }
      });
    }).then(function (up) {
      if (!up.ok) { throw new Error('HTTP ' + up.status); }
      return new Response(up.body, {
        status: 200,
        headers: {
          'Content-Type': up.headers.get('content-type') || 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }).catch(function () {
      var gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0x21, 0xF9, 4, 1, 0, 0, 0, 0, 0x2C, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3B]);
      return new Response(gif, {
        status: 200,
        headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' }
      });
    });
  };
  if (!c) { return producer(); }
  return c.match(request).then(function (hit) {
    if (hit) { return hit; }
    return producer().then(function (res) {
      try {
        var cloned = new Response(res.clone().body, { status: 200, headers: res.headers });
        setTimeout(function () { try { c.put(request, cloned); } catch (e) {} }, 0);
      } catch (e2) {}
      return res;
    });
  });
}

/* ---- kapak vekili ---- */

function proxyCover(request, videoId, size) {
  var c = cacheApi();
  if (c) {
    var hit = c.match(request).then(function (r) { return r; });
    /* not: async — aşağıda producer zincirine sarılıyor */
  }
  var img = size === 'hq' ? 'hqdefault' : 'mqdefault';
  var target = 'https://i.ytimg.com/vi/' + videoId + '/' + img + '.jpg';
  var producer = function () {
    return fetch(target, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36' }
    }).then(function (up) {
      if (!up.ok) { throw new Error('HTTP ' + up.status); }
      return new Response(up.body, {
        status: 200,
        headers: {
          'Content-Type': up.headers.get('content-type') || 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }).catch(function () {
      /* 1×1 şeffaf GIF — kapak yokken kart bozulmasın */
      var gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0x21, 0xF9, 4, 1, 0, 0, 0, 0, 0x2C, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3B]);
      return new Response(gif, {
        status: 200,
        headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' }
      });
    });
  };
  if (!c) { return producer(); }
  return c.match(request).then(function (hit2) {
    if (hit2) { return hit2; }
    return producer().then(function (res) {
      try {
        var cloned = new Response(res.clone().body, { status: 200, headers: res.headers });
        setTimeout(function () { try { c.put(request, cloned); } catch (e) {} }, 0);
      } catch (e2) {}
      return res;
    });
  });
}

/* ---- widgetlist.xml ---- */

function widgetlistXml(request, zipSize) {
  var o = originOf(request);
  var xml = '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<rsp stat="ok">\n' +
    '<list>\n' +
    '<widget id="ORSAYMUSIC">\n' +
    '    <title>OrsayMusic</title>\n' +
    '    <compression size="' + zipSize + '" type="zip" />\n' +
    '    <description>OrsayMusic - Samsung Orsay TV muzik uygulamasi (v1.0)</description>\n' +
    '    <download>' + o + '/widget/ORSAYMUSIC.zip</download>\n' +
    '</widget>\n' +
    '</list>\n' +
    '</rsp>\n';
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

/* ---- paylaşılan çözümleme önbelleği (ham sonuç; iki uç da kullanır) ---- */

async function resolveShared(request, vid) {
  var c = cacheApi();
  var key = new Request(originOf(request) + '/__rawresolve/' + vid);
  if (c) {
    try {
      var hit = await c.match(key);
      if (hit) {
        var cached = await hit.json();
        if (cached && cached.ok) { return cached; }
      }
    } catch (e) {}
  }
  var u = new URL(request.url);
  var r = await E.resolve(vid, u.searchParams.get('t') || '', u.searchParams.get('a') || '');
  if (c && r && r.ok) {
    try {
      c.put(key, new Response(JSON.stringify(r), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=7200'
        }
      })).catch(function () {});
    } catch (e2) {}
  }
  return r;
}

/* ---- ana yönlendirici ---- */

async function handle(request, env, ctx) {
  var url = new URL(request.url);
  var p = url.pathname;
  var method = request.method;
  var q = url.searchParams;

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
        'Access-Control-Allow-Headers': 'Range, Content-Type'
      }
    });
  }

  try {
    /* --- API --- */
    if (p === '/api/info') {
      return json({
        ok: true,
        name: 'OrsayMusic',
        version: E.VERSION,
        langs: Object.keys(E.LANGS).map(function (k) { return E.LANGS[k]; })
      });
    }

    if (p === '/api/recommend') {
      var lang = q.get('lang') || 'tr';
      var seed = q.get('seed') || String(Math.floor(Date.now() / 21600000));
      return cachedJson(request, 10800, function () {
        return E.recommend(lang, seed).then(function (r) { return json(r); })
          .catch(function (e) { return json({ ok: false, error: 'Öneriler alınamadı: ' + e.message }, 502); });
      });
    }

    if (p === '/api/search') {
      var sq = (q.get('q') || '').trim();
      var slang = q.get('lang') || 'tr';
      if (!sq) { return json({ ok: false, error: 'Arama boş olamaz' }, 400); }
      return cachedJson(request, 21600, function () {
        return E.search(sq, slang).then(function (r) { return json(r); })
          .catch(function (e) { return json({ ok: false, error: 'Arama yapılamadı: ' + e.message }, 502); });
      });
    }

    if (p.indexOf('/api/resolve/') === 0) {
      var vid = p.split('/').pop();
      if (!/^(saavn:)?[\w-]{4,20}$/.test(vid)) { return json({ ok: false, error: 'Geçersiz kimlik' }, 400); }
      var o = originOf(request);
      var produceResolve = function () {
        return resolveShared(request, vid).then(function (r) {
          if (!r.ok) { return json(r, 502); }
          /* dış dünyaya yalnız vekil URL'leri aç */
          function b64url(str) {
            return btoa(unescape(encodeURIComponent(str)))
              .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          }
          var out = {
            ok: true,
            id: r.id,
            title: r.title,
            artist: r.artist,
            duration: r.duration,
            via: r.via,
            streams: r.streams.map(function (s) {
              return {
                itag: s.itag,
                kind: s.kind,
                mime: s.mime,
                bitrate: s.bitrate,
                url: o + '/api/stream/' + r.id + '?itag=' + s.itag +
                     '&u=' + b64url(s.url) + '&ua=' + b64url(s.ua || '')
              };
            })
          };
          return json(out);
        });
      };
      /* başarılı çözümlemeler 2 saat önbellek (URL'ler ~6 saat geçerli;
       * bot kontrolü olasılıksal olduğundan başarılı sonucu paylaşmak kritik) */
      var rc = cacheApi();
      if (!rc) { return produceResolve(); }
      var rhit = await rc.match(request);
      if (rhit) { return rhit; }
      var rres = await produceResolve();
      if (rres.status === 200) {
        try {
          var rclone = new Response(rres.clone().body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=7200',
              'Access-Control-Allow-Origin': '*'
            }
          });
          rc.put(request, rclone).catch(function () {});
        } catch (e) {}
      }
      return rres;
    }

    if (p.indexOf('/api/stream/') === 0) {
      var svid = p.split('/').pop();
      if (!/^(saavn:)?[\w-]{4,20}$/.test(svid)) { return json({ ok: false, error: 'Geçersiz kimlik' }, 400); }
      /* gömülü upstream adresi varsa yeniden çözümleme YOK */
      var uParam = q.get('u');
      if (uParam) {
        var uaParam = q.get('ua') || '';
        var upstreamUrl, upstreamUa;
        try {
          upstreamUrl = decodeURIComponent(escape(atob(uParam.replace(/-/g, '+').replace(/_/g, '/'))));
          upstreamUa = uaParam ? decodeURIComponent(escape(atob(uaParam.replace(/-/g, '+').replace(/_/g, '/')))) : 'Mozilla/5.0';
        } catch (e) { return json({ ok: false, error: 'bozuk akış adresi' }, 400); }
        if (upstreamUrl.indexOf('http') !== 0) { return json({ ok: false, error: 'geçersiz akış' }, 400); }
        return proxyStream(request, { url: upstreamUrl, ua: upstreamUa });
      }
      var rs = await resolveShared(request, svid);
      if (!rs.ok) { return json(rs, 502); }
      var wantItag = parseInt(q.get('itag') || '0', 10);
      var chosen = null;
      var i;
      for (i = 0; i < rs.streams.length; i++) {
        if (wantItag && rs.streams[i].itag === wantItag) { chosen = rs.streams[i]; break; }
      }
      if (!chosen) {
        for (i = 0; i < rs.streams.length; i++) {
          if (rs.streams[i].kind === 'audio') { chosen = rs.streams[i]; break; }
        }
      }
      if (!chosen) { chosen = rs.streams[0]; }
      return proxyStream(request, chosen);
    }

    if (p.indexOf('/api/cover/') === 0) {
      var csegs = p.split('/').filter(function (x) { return x; });
      var ccid = (csegs[2] || '').replace(/\.jpg$/, '');
      if (ccid.indexOf('saavn:') === 0) {
        var csid = ccid.slice(6).replace(/[^\w-]/g, '');
        if (!csid) { return new Response('', { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }); }
        return proxySaavnCover(request, csid);
      }
      /* /api/cover/ID  |  /api/cover/ID.jpg  |  /api/cover/ID/hq */
      var segs = p.split('/').filter(function (x) { return x; });
      /* ['api','cover', ID, ('hq')?] */
      var cvid = (segs[2] || '').replace(/\.jpg$/, '').replace(/[^-\w]/g, '');
      var csize = segs[3] === 'hq' ? 'hq' : 'mq';
      if (!/^[\w-]{6,20}$/.test(cvid)) {
        return new Response('', { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      return proxyCover(request, cvid, csize);
    }

    if (p === '/api/health') {
      var probe = q.get('v') || 'dQw4w9WgXcQ';
      var t0 = Date.now();
      var hr = await E.resolve(probe);
      return json({
        ok: true,
        version: E.VERSION,
        engine: 'piped+innertube',
        probeVideo: probe,
        resolveOk: hr.ok,
        resolveVia: hr.ok ? hr.via : null,
        streams: hr.ok ? hr.streams.map(function (s) { return s.itag + ':' + s.kind; }) : [],
        error: hr.ok ? null : hr.error,
        ms: Date.now() - t0
      });
    }

    /* --- widget kurulumu --- */
    if (p === '/widgetlist.xml' || p === '/widget/widgetlist.xml') {
      var zres = await env.ASSETS.fetch(new Request(originOf(request) + '/widget/ORSAYMUSIC.zip', { method: 'GET' }));
      var zsize = parseInt(zres.headers.get('content-length') || '0', 10) || 0;
      if (!zsize) {
        try {
          var zbuf = await zres.arrayBuffer();
          zsize = zbuf.byteLength;
        } catch (e) {}
      }
      return widgetlistXml(request, zsize);
    }

    if (p === '/ORSAYMUSIC.zip') {
      return env.ASSETS.fetch(new Request(originOf(request) + '/widget/ORSAYMUSIC.zip', { method: 'GET' }));
    }

    /* --- statik --- */
    if (p === '/') { p = '/index.html'; }
    var assetRes = env.ASSETS.fetch(new Request(originOf(request) + p, { method: method }));
    if (p === '/index.html') {
      return assetRes.then(function (r) {
        var h = new Headers(r.headers);
        h.set('Cache-Control', 'no-cache, must-revalidate');
        return new Response(r.body, { status: r.status, headers: h });
      });
    }
    return assetRes;
  } catch (e) {
    return json({ ok: false, error: 'Sunucu hatası: ' + (e.message || e) }, 500);
  }
}

globalThis.ORSEN_ROUTER = { handle: handle };
