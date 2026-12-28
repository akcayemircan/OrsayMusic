/* Geçici probe ucu: router'a /api/probe ekler (deploy sonrası test için) */
var PROBE = async function (q) {
  var out = {};
  var KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';

  function itube(host, path, client, body) {
    var payload = { context: { client: Object.assign({
      clientName: client.name, clientVersion: client.ver, hl: 'tr', gl: 'TR'
    }, client.extra || {}) } };
    for (var k in body) { payload[k] = body[k]; }
    return fetch('https://' + host + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': client.ua },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json().then(function (d) { return { st: r.status, d: d }; }); })
      .catch(function (e) { return { st: 0, err: e.message }; });
  }

  var UA_WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

  /* A: arama varyantları */
  var ytq = { query: q, params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D' };
  var a1 = await itube('music.youtube.com', '/youtubei/v1/search?prettyPrint=false&key=' + KEY,
    { name: 'WEB_REMIX', ver: '1.20240403.01.00', ua: UA_WEB, extra: {} }, ytq);
  out.searchYTM = { st: a1.st, hasItems: !!(a1.d && a1.d.contents), err: a1.err };

  var a2 = await itube('www.youtube.com', '/youtubei/v1/search?prettyPrint=false&key=' + KEY,
    { name: 'WEB_REMIX', ver: '1.20240403.01.00', ua: UA_WEB, extra: {} }, ytq);
  out.searchYTM_www = { st: a2.st, hasItems: !!(a2.d && a2.d.contents), err: a2.err };

  var a3 = await itube('www.youtube.com', '/youtubei/v1/search?prettyPrint=false&key=' + KEY,
    { name: 'WEB', ver: '2.20240403.01.00', ua: UA_WEB, extra: {} }, { query: q });
  out.searchWeb = { st: a3.st, hasItems: !!(a3.d && a3.d.contents), err: a3.err };

  /* B: çözümleme varyantları */
  var b1 = await itube('www.youtube.com', '/youtubei/v1/player?prettyPrint=false',
    { name: 'IOS', ver: '21.03.2', ua: 'com.google.ios.youtube/21.03.2(iPhone16,2; U; CPU iOS 18_7_2 like Mac OS X)',
      extra: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.7.2.22H124' } },
    { videoId: 'dQw4w9WgXcQ', contentCheckOk: true, racyCheckOk: true });
  out.resolveIOS = { st: b1.st, play: b1.d && b1.d.playabilityStatus ? b1.d.playabilityStatus.status : null };

  var b2 = await itube('www.youtube.com', '/youtubei/v1/player?prettyPrint=false',
    { name: 'ANDROID_VR', ver: '1.61.48', ua: 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      extra: { androidSdkVersion: 32, osName: 'Android', osVersion: '12L', androidClientVersion: '1.61.48' } },
    { videoId: 'dQw4w9WgXcQ', contentCheckOk: true, racyCheckOk: true });
  out.resolveVR = { st: b2.st, play: b2.d && b2.d.playabilityStatus ? b2.d.playabilityStatus.status : null };

  /* C: Piped erişimi (CF egress) */
  try {
    var pr = await fetch('https://pipedapi.kavin.rocks/search?q=' + encodeURIComponent(q) + '&filter=music_songs',
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
    var pd = await pr.json();
    out.pipedSearch = { st: pr.status, items: (pd.items || []).length };
  } catch (e1) { out.pipedSearch = { err: e1.message }; }

  try {
    var ps = await fetch('https://pipedapi.kavin.rocks/streams/dQw4w9WgXcQ',
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
    var psd = await ps.json();
    out.pipedStream = { st: ps.status, audio: (psd.audioStreams || []).length };
  } catch (e2) { out.pipedStream = { err: e2.message }; }

  return out;
};
