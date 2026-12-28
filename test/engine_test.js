/* Motor testi: arama + öneri + çözümleme + akış (node) */
require('../src/engine.js');
var E = globalThis.ORSEN;

(async function () {
  console.log('== ARAMA ==');
  var s = await E.search('tarkan', 'tr');
  console.log('arama: ok=' + s.ok + ' adet=' + s.items.length);
  console.log('  ilk:', JSON.stringify(s.items[0]));
  console.log('  son:', JSON.stringify(s.items[s.items.length - 1]));

  console.log('== ÖNERİ (tr, seed=3) ==');
  var r = await E.recommend('tr', 3);
  console.log('öneri: ok=' + r.ok + ' adet=' + r.items.length);
  for (var i = 0; i < Math.min(4, r.items.length); i++) {
    console.log('  -', r.items[i].artist, '-', r.items[i].title, '(' + r.items[i].duration + ')');
  }
  console.log('== ÖNERİ (en, seed=1) ==');
  var r2 = await E.recommend('en', 1);
  console.log('öneri en: ok=' + r2.ok + ' adet=' + r2.items.length);
  console.log('  ilk:', r2.items[0].artist, '-', r2.items[0].title);

  if (s.items.length) {
    console.log('== ÇÖZÜMLEME ==');
    var v = await E.resolve(s.items[0].id);
    console.log('çözümleme: ok=' + v.ok + ' via=' + v.via + ' başlık=' + v.title + ' süre=' + v.duration);
    (v.streams || []).forEach(function (st) {
      console.log('  itag' + st.itag + ' ' + st.kind + ' ' + st.mime + ' ' + Math.round((st.bitrate || 0) / 1000) + 'kbps');
    });
    var a = (v.streams || []).filter(function (x) { return x.kind === 'audio'; })[0];
    if (a) {
      console.log('== AKIŞ TESTİ ==');
      var res = await fetch(a.url, { headers: { 'User-Agent': a.ua, 'Range': 'bytes=0-65535' } });
      var buf = await res.arrayBuffer();
      console.log('akış: HTTP ' + res.status + ' ' + buf.byteLength + ' bayt ' + (res.headers.get('content-type') || ''));
    }
  }
})().catch(function (e) { console.error('HATA:', e); process.exit(1); });
