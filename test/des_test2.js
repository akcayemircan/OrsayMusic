/* des.js ile JioSaavn URL çözümü testi */
var des = require('des.js');
var https = require('https');

function get(url, cb) {
  https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, function (res) {
    var ch = [];
    res.on('data', function (c) { ch.push(c); });
    res.on('end', function () { cb(Buffer.concat(ch).toString()); });
  });
}

get('https://www.jiosaavn.com/api.php?__call=song.getDetails&cc=in&_marker=0%3F_marker%3D0&_format=json&pids=rCy4ApR7', function (body) {
  var d = JSON.parse(body);
  var song = d.rCy4ApR7;
  console.log('şarkı:', song.song, '|', song.singers, '|', song.duration, 'sn | 320:', song['320kbps']);
  var buf = Buffer.from(song.encrypted_media_url.trim(), 'base64');
  var key = Buffer.from('38346591', 'utf8');
  var decipher = des.DES.create({ type: 'decrypt', key: key, iv: Buffer.alloc(8), mode: 'ECB' });
  var parts = [];
  parts.push(Buffer.from(decipher.update(buf)));
  parts.push(Buffer.from(decipher.final()));
  var url = Buffer.concat(parts).toString('utf8');
  url = url.replace('_96.mp4', '_320.mp4');
  console.log('ÇÖZÜLEN URL:', url.slice(0, 90));

  /* akış testi */
  https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Range': 'bytes=0-65535' } }, function (res2) {
    var n = 0;
    res2.on('data', function (c) { n += c.length; });
    res2.on('end', function () {
      console.log('AKIŞ: HTTP', res2.statusCode, n, 'bayt', res2.headers['content-type']);
    });
  });
});
