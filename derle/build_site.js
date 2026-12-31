#!/usr/bin/env node
/* OrsayMusic site + widget derleyici.
 * src/index.template.html + style.css + app.js ->
 *   public/index.html       (PLAYER_MODE=audio — site, HTML5 audio)
 *   samsung-widget/index.html (PLAYER_MODE=sef — TV widget, SEF oynatıcı)
 */
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var tpl = fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8');
var css = fs.readFileSync(path.join(ROOT, 'src', 'style.css'), 'utf8');
var js = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function build(mode, sefObject, base) {
  var out = tpl
    .replace('{{CSS}}', css)
    .replace('{{JS}}', js)
    .replace(/'\{\{MODE\}\}'/g, "'" + mode + "'")
    .replace(/'\{\{BASE\}\}'/g, "'" + base + "'")
    .replace('{{SEFOBJECT}}', sefObject ? '<object id="pluginPlayer" border="0" classid="clsid:SAMSUNG-INFOLINK-PLAYER"></object>' : '');
  return out;
}

var site = build('audio', false, '');
fs.writeFileSync(path.join(ROOT, 'public', 'index.html'), site);

/* widget TV'den http ile bağlanır (eski Orsay tarayıcıları https açamaz) */
var WIDGET_BASE = 'http://orsaymusic.akcayemircan-56.workers.dev';
var widget = build('sef', true, WIDGET_BASE);
fs.writeFileSync(path.join(ROOT, 'samsung-widget', 'index.html'), widget);

console.log('public/index.html: ' + site.length + ' bayt');
console.log('samsung-widget/index.html: ' + widget.length + ' bayt');

/* doğrulama: template kalıntısı kalmasın */
['public/index.html', 'samsung-widget/index.html'].forEach(function (f) {
  var c = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (c.indexOf('{{') >= 0) {
    console.error('HATA: ' + f + ' içinde çözülmemiş şablon kalıntısı var!');
    process.exit(1);
  }
});
console.log('DOĞRULAMA: şablon kalıntısı yok ✓');
