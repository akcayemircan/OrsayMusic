/* Çözümleme başarı oranı ölçimi */
require('../src/engine.js');
var E = globalThis.ORSEN;

(async function () {
  var r = await E.recommend('tr', 7);
  var ids = r.items.slice(0, 12);
  var ok = 0, fail = 0;
  for (var i = 0; i < ids.length; i++) {
    var v = await E.resolve(ids[i].id);
    if (v.ok) {
      ok++;
      var a = v.streams.filter(function (x) { return x.kind === 'audio'; })[0];
      console.log('OK   ' + ids[i].id + ' via=' + v.via + ' itag=' + (a ? a.itag : '?') + ' ' + ids[i].artist + ' - ' + ids[i].title);
    } else {
      fail++;
      console.log('FAIL ' + ids[i].id + ' ' + v.error.slice(0, 60) + ' | ' + ids[i].title);
    }
  }
  console.log('--- ' + ok + '/' + (ok + fail) + ' başarı');
})();
