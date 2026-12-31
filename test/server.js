/* Node test sunucusu — Worker ile aynı router kodunu yerelde çalıştırır.
 * Kullanım: node test/server.js [port]
 */
require('../src/engine.js');
require('../src/router.js');
var http = require('http');
var fs = require('fs');
var path = require('path');
var { Readable } = require('stream');

var PORT = parseInt(process.argv[2] || '8787', 10);
var PUB = path.join(__dirname, '..', 'public');

/* statik varlık sunucusu (env.ASSETS.fetch uyumlu) */
var ASSETS = {
  fetch: function (req) {
    var u = new URL(req.url);
    var fp = path.join(PUB, u.pathname === '/' ? '/index.html' : u.pathname);
    if (fp.indexOf(PUB) !== 0) {
      return Promise.resolve(new Response('forbidden', { status: 403 }));
    }
    return new Promise(function (resolve) {
      fs.readFile(fp, function (err, buf) {
        if (err) { return resolve(new Response('not found: ' + u.pathname, { status: 404 })); }
        var ext = path.extname(fp).toLowerCase();
        var ct = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
          '.js': 'application/javascript; charset=utf-8', '.png': 'image/png',
          '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.zip': 'application/zip',
          '.xml': 'application/xml; charset=utf-8' }[ext] || 'application/octet-stream';
        resolve(new Response(buf, { status: 200, headers: { 'Content-Type': ct } }));
      });
    });
  }
};

function nodeToWebRequest(req) {
  var headers = {};
  for (var i = 0; i < req.rawHeaders.length; i += 2) {
    headers[req.rawHeaders[i].toLowerCase()] = req.rawHeaders[i + 1];
  }
  return new Request('http://' + (req.headers.host || 'localhost') + req.url, {
    method: req.method,
    headers: headers
  });
}

var server = http.createServer(function (req, res) {
  var webReq = nodeToWebRequest(req);
  globalThis.ORSEN_ROUTER.handle(webReq, { ASSETS: ASSETS }, {})
    .then(function (webRes) {
      res.statusCode = webRes.status;
      webRes.headers.forEach(function (v, k) { res.setHeader(k, v); });
      if (!webRes.body) { res.end(); return; }
      Readable.fromWeb(webRes.body).pipe(res);
    })
    .catch(function (e) {
      res.statusCode = 500;
      res.end('hata: ' + e.message);
    });
});

server.listen(PORT, function () {
  console.log('OrsayMusic test sunucusu: http://localhost:' + PORT);
});
