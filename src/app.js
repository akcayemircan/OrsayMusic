/* OrsayMusic arayüz çekirdeği — ES5 (Orsay TV + eski tarayıcı uyumlu).
 * PLAYER_MODE: 'audio' (site — HTML5 audio) | 'sef' (widget — SEF oynatıcı)
 * Tüm metinler Türkçe; dil seçimi yalnız öneri/arama içeriğini etkiler.
 */
var PLAYER_MODE = '{{MODE}}';
/* API kök: site için boş (aynı origin), widget için mutlak http adresi */
var BASE = '{{BASE}}';

function apiUrl(path) { return BASE + path; }

var S = {
  view: 'home',          /* home | search | player */
  lang: 'tr',
  list: [],              /* aktif şarkı listesi (öneri veya arama) */
  pos: -1,               /* listedeki konum */
  focus: 0,              /* grid odak indexi */
  kbFocus: -1,           /* ekran klavyesi odak indexi (-1 = kapalı) */
  query: '',
  searching: false,
  cur: null,             /* çözümlenen şarkı {id,title,artist,duration,streams} */
  streamIdx: 0,
  sef: false,
  sefPaused: false,
  sefDurMs: 0,
  sefPosMs: 0,
  errs: 0,
  ready: false
};

var COLS = 5;

/* ---------------- yardımcılar ---------------- */

function $(id) { return document.getElementById(id); }

function show(el) { if (el) { el.style.display = 'block'; } }
function hide(el) { if (el) { el.style.display = 'none'; } }

function toast(msg, ms) {
  var t = $('toast');
  setText(t, msg);
  show(t);
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { hide(t); }, ms || 2600);
}

function XHR(method, url, cb) {
  var x = new XMLHttpRequest();
  x.open(method, url, true);
  x.onreadystatechange = function () {
    if (x.readyState !== 4) { return; }
    if (x.status === 200) {
      try {
        cb(200, JSON.parse(x.responseText));
      } catch (e) { cb(500, { ok: false, error: 'Bozuk yanıt' }); }
    } else {
      var d = null;
      try { d = JSON.parse(x.responseText); } catch (e2) {}
      cb(x.status, d || { ok: false, error: 'HTTP ' + x.status });
    }
  };
  x.send(null);
}

function fmtSec(s) {
  s = Math.max(0, Math.floor(s || 0));
  var m = Math.floor(s / 60);
  var r = s - m * 60;
  return (m < 10 ? '0' + m : '' + m) + ':' + (r < 10 ? '0' + r : '' + r);
}

function absUrl(u) {
  if (u.indexOf('http') === 0) { return u; }
  if (BASE) { return BASE + u; }
  return location.protocol + '//' + location.host + u;
}

function setText(el, txt) {
  while (el.firstChild) { el.removeChild(el.firstChild); }
  el.appendChild(document.createTextNode(txt));
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------------- ölçekleme (1280x720 sahne) ---------------- */

function fitStage() {
  var s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  if (!isFinite(s) || s <= 0) { s = 1; }
  var st = $('stage');
  st.style.MozTransform = 'scale(' + s + ')';
  st.style.webkitTransform = 'scale(' + s + ')';
  st.style.OTransform = 'scale(' + s + ')';
  st.style.msTransform = 'scale(' + s + ')';
  st.style.transform = 'scale(' + s + ')';
  st.style.transformOrigin = '0 0';
}

/* ---------------- görünüm geçişi ---------------- */

function showView(v) {
  S.view = v;
  var views = ['home', 'search', 'player'];
  for (var i = 0; i < views.length; i++) {
    var el = $(views[i]);
    if (views[i] === v) { show(el); } else { hide(el); }
  }
  if (v === 'home') {
    setText($('footHelp'), 
      'OK: Şarkıyı çal  ·  Geri: —  ·  Mavi: Arama  ·  Sarı: Yardım');
  } else if (v === 'search') {
    setText($('footHelp'), 
      'OK: Harf seç / Şarkıyı çal  ·  Geri: Kapat  ·  Klavye: yaz  ·  Enter: Ara');
  } else {
    setText($('footHelp'), 
      'OK: Duraklat / Devam  ·  ◄ ►: ±10 sn  ·  Geri: Listeye dön');
  }
}

/* ---------------- kart grid ---------------- */

function clearGrid(grid) {
  while (grid.firstChild) { grid.removeChild(grid.firstChild); }
}

function makeCard(item, idx, onClick) {
  var d = document.createElement('div');
  d.className = 'card';
  d.id = 'card-' + idx;

  var img = document.createElement('img');
  img.className = 'card-img';
  img.src = BASE + item.thumb;
  img.alt = '';
  d.appendChild(img);

  var t = document.createElement('div');
  t.className = 'card-title';
  t.appendChild(document.createTextNode(item.title));
  d.appendChild(t);

  var a = document.createElement('div');
  a.className = 'card-artist';
  a.appendChild(document.createTextNode(item.artist));
  d.appendChild(a);

  d.onclick = function () { onClick(idx); };
  return d;
}

function renderGrid(grid, items, onClick) {
  clearGrid(grid);
  for (var i = 0; i < items.length; i++) {
    grid.appendChild(makeCard(items[i], i, onClick));
  }
}

function focusCard(grid, idx, scrollEl) {
  var cards = grid.childNodes;
  if (!cards.length) { return; }
  if (idx < 0) { idx = 0; }
  if (idx > cards.length - 1) { idx = cards.length - 1; }
  for (var i = 0; i < cards.length; i++) {
    cards[i].className = 'card' + (i === idx ? ' focused' : '');
  }
  S.focus = idx;
  var el = cards[idx];
  /* eski WebKit güvenli kaydırma: odaklı öğe görünür alanda kalsın */
  if (scrollEl) {
    var top = el.offsetTop;
    var bot = top + el.offsetHeight;
    var view = scrollEl.scrollTop + scrollEl.clientHeight;
    if (top < scrollEl.scrollTop + 20) { scrollEl.scrollTop = Math.max(0, top - 20); }
    else if (bot > view - 10) { scrollEl.scrollTop = bot - scrollEl.clientHeight + 10; }
  }
}

/* ---------------- ana sayfa: öneriler ---------------- */

function loadHome() {
  var grid = $('homeGrid');
  clearGrid(grid);
  var info = $('homeInfo');
  setText(info, 'Öneriler yükleniyor…');

  var seed = Math.floor(Date.now() / 21600000); /* 6 saatlik tazeleme */
  XHR('GET', apiUrl('/api/recommend?lang=' + S.lang + '&seed=' + seed), function (st, d) {
    if (st !== 200 || !d.ok) {
      setText(info, 'Öneriler alınamadı — ' + (d.error || '') + ' · OK: yeniden dene');
      S.ready = false;
      return;
    }
    S.list = d.items;
    S.pos = -1;
    S.focus = 0;
    setText(info, '');
    renderGrid(grid, d.items, function (idx) { startSong(idx); });
    focusCard(grid, 0, $('homeScroll'));
    S.ready = true;
  });
}

function setLang(lang) {
  var changed = S.lang !== lang;
  S.lang = lang;
  var bTr = $('langTr'), bEn = $('langEn');
  bTr.className = 'langbtn' + (lang === 'tr' ? ' on' : '');
  bEn.className = 'langbtn' + (lang === 'en' ? ' on' : '');
  if (changed) { loadHome(); }
}

/* ---------------- arama ---------------- */

var KB_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', 'Ğ'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ş', 'İ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Ö', 'Ç', 'Ü'],
  ['SPC', 'DEL', 'CLR', 'SRC', 'CLOSE']
];
var KB_FLAT = [];
var kbRowStart = [];
(function () {
  var n = 0;
  for (var r = 0; r < KB_ROWS.length; r++) {
    kbRowStart.push(n);
    for (var c = 0; c < KB_ROWS[r].length; c++) {
      KB_FLAT.push({ key: KB_ROWS[r][c], row: r, col: c });
      n++;
    }
  }
})();

function buildKeyboard() {
  var kb = $('kb');
  clearGrid(kb);
  for (var r = 0; r < KB_ROWS.length; r++) {
    var row = document.createElement('div');
    row.className = 'kb-row';
    var x = 0;
    for (var c = 0; c < KB_ROWS[r].length; c++) {
      var b = document.createElement('div');
      var k = KB_ROWS[r][c];
      b.className = 'kb-key' + (k.length > 1 ? ' kb-wide' : '');
      b.id = 'kbk-' + r + '-' + c;
      b.style.left = x + 'px';
      x += (k.length > 1 ? 118 : 50) + 8;
      var label = k;
      if (k === 'SPC') { label = 'Boşluk'; }
      else if (k === 'DEL') { label = '⌫ Sil'; }
      else if (k === 'CLR') { label = 'Temizle'; }
      else if (k === 'SRC') { label = 'ARA'; }
      else if (k === 'CLOSE') { label = 'Kapat'; }
      b.appendChild(document.createTextNode(label));
      b.onclick = (function (kk) {
        return function () { pressKey(kk); };
      })(k);
      row.appendChild(b);
    }
    kb.appendChild(row);
  }
}

function pressKey(k) {
  if (k === 'SPC') { S.query += ' '; }
  else if (k === 'DEL') { S.query = S.query.slice(0, -1); }
  else if (k === 'CLR') { S.query = ''; }
  else if (k === 'SRC') { doSearch(); return; }
  else if (k === 'CLOSE') { closeSearch(); return; }
  else { S.query += k; }
  updateQueryBox();
}

function updateQueryBox() {
  var q = $('query');
  setText(q, S.query || '…');
}

function doSearch() {
  var q = S.query.replace(/^\s+|\s+$/g, '');
  if (!q) { toast('Önce bir şey yazın'); return; }
  S.searching = true;
  var res = $('searchGrid');
  clearGrid(res);
  var info = $('searchInfo');
  setText(info, '"' + q + '" aranıyor…');
  XHR('GET', apiUrl('/api/search?q=' + encodeURIComponent(q) + '&lang=' + S.lang), function (st, d) {
    S.searching = false;
    if (st !== 200 || !d.ok) {
      setText(info, 'Arama başarısız — ' + (d.error || ''));
      return;
    }
    S.list = d.items;
    S.pos = -1;
    S.focus = 0;
    setText(info, d.items.length + ' sonuç — OK ile çal');
    renderGrid(res, d.items, function (idx) { startSong(idx); });
    focusCard(res, 0, $('searchScroll'));
    S.kbFocus = -1; /* sonuç odaklı */
  });
}

function openSearch() {
  showView('search');
  S.kbFocus = 0;
  focusKb(0);
  updateQueryBox();
}

function closeSearch() {
  showView('home');
  S.kbFocus = -1;
  loadHome();
}

function focusKb(idx) {
  if (idx < 0) { idx = 0; }
  if (idx > KB_FLAT.length - 1) { idx = KB_FLAT.length - 1; }
  var last = S.kbFocus;
  S.kbFocus = idx;
  var el = $('kbk-' + KB_FLAT[idx].row + '-' + KB_FLAT[idx].col);
  /* temizle */
  for (var i = 0; i < KB_FLAT.length; i++) {
    var e = $('kbk-' + KB_FLAT[i].row + '-' + KB_FLAT[i].col);
    if (e) { e.className = e.className.replace(' focused', ''); }
  }
  if (el) { el.className = el.className + ' focused'; }
}

/* ---------------- oynatıcı ---------------- */

function startSong(idx) {
  S.pos = idx;
  var item = S.list[idx];
  if (!item) { return; }
  var isRetry = (S.retryOf === idx);
  if (!isRetry) { S.retryOf = -1; }
  S.cur = null;
  S.streamIdx = 0;
  showView('player');
  var pi = $('pinfo');
  setText(pi, 'Çözümleniyor…');
  setText($('ptitle'), item.title);
  setText($('partist'), item.artist);
  $('pcover').src = BASE + '/api/cover/' + item.id + '/hq';
  $('pcur').style.width = '0%';
  $('pbuf').style.width = '0%';
  setText($('ptime'), '00:00');
  setText($('pdur'), '00:00');
  stopPlayback();

  XHR('GET', apiUrl('/api/resolve/' + item.id + '?t=' + encodeURIComponent(item.title) + '&a=' + encodeURIComponent(item.artist)), function (st, d) {
    if (st !== 200 || !d.ok) {
      /* çözümleme olasılıksal — aynı şarkıyı bir kez otomatik yeniden dene */
      if (!isRetry) {
        S.retryOf = idx;
        setTimeout(function () { startSong(idx); }, 700);
        return;
      }
      songFailed((d && d.error) || 'çözümleme başarısız');
      return;
    }
    S.retryOf = -1;
    S.cur = d;
    if (d.title) { setText($('ptitle'), d.title); }
    if (d.artist) { setText($('partist'), d.artist); }
    applyStream(0, true);
  });
}

function songFailed(msg) {
  /* ses zaten çalıyorsa (geciken/paralel bir hata) arayüzü bozma */
  var auNow = $('audio');
  if (auNow && !auNow.paused && auNow.currentTime > 0) { return; }
  S.errs++;
  toast('Atlandı: ' + msg, 2200);
  if (S.errs < 3 && S.pos < S.list.length - 1) {
    setText($('pinfo'), 'Kaynak sorunu — sonraki şarkı deneniyor…');
    setTimeout(function () { startSong(S.pos + 1); }, 900);
  } else {
    setText($('pinfo'), 'Kaynak sorunu — OK: yeniden dene · Geri: liste');
  }
}

function audioStreamIdx(kind) {
  if (!S.cur) { return -1; }
  for (var i = 0; i < S.cur.streams.length; i++) {
    if (S.cur.streams[i].kind === kind) { return i; }
  }
  return -1;
}

function applyStream(idx, autoplay) {
  if (!S.cur || !S.cur.streams[idx]) { return; }
  S.streamIdx = idx;
  var st = S.cur.streams[idx];
  var u = absUrl(st.url);
  var info = $('pinfo');
  setText(info, 'Yükleniyor… (' + (st.kind === 'video' ? 'görüntülü yedek' : 'ses') + ')');

  if (PLAYER_MODE === 'sef' && S.sef) {
    try { S.sef.Stop(); } catch (e) {}
    S.sefDurMs = 0;
    S.sefPosMs = 0;
    S.sefPaused = false;
    S.useSef = true;
    try {
      S.sef.Play(u);
      setText(info, '');
      return;
    } catch (e2) {
      S.useSef = false;
      /* <audio> yoluna düş */
    }
  }

  var au = $('audio');
  try {
    au.pause();
    au.src = u;
    au.load();
    if (autoplay) { au.play(); }
  } catch (e3) {}
  setText(info, '');
}

function stopPlayback() {
  if (S.sef && S.useSef) {
    try { S.sef.Stop(); } catch (e) {}
    S.useSef = false;
  }
  var au = $('audio');
  try { au.pause(); au.removeAttribute('src'); au.load(); } catch (e2) {}
}

function setPlayLabel(playing) {
  setText($('pPlay'), playing ? 'Duraklat' : 'Oynat');
}

function togglePause() {
  if (PLAYER_MODE === 'sef' && S.useSef && S.sef) {
    if (S.sefPaused) {
      try { S.sef.Resume(); S.sefPaused = false; setPlayLabel(true); } catch (e) {}
    } else {
      try { S.sef.Pause(); S.sefPaused = true; setPlayLabel(false); } catch (e2) {}
    }
    return;
  }
  var au = $('audio');
  if (au.paused) { try { au.play(); setPlayLabel(true); } catch (e3) {} }
  else { try { au.pause(); setPlayLabel(false); } catch (e4) {} }
}

function seekBy(delta) {
  if (PLAYER_MODE === 'sef' && S.useSef && S.sef) {
    try {
      if (delta >= 0) { S.sef.JumpForward(delta); }
      else { S.sef.JumpBackward(-delta); }
    } catch (e) {}
    return;
  }
  var au = $('audio');
  if (!au.duration || !isFinite(au.duration)) { return; }
  var t = au.currentTime + delta;
  if (t < 0) { t = 0; }
  if (t > au.duration - 1) { t = au.duration - 1; }
  try { au.currentTime = t; } catch (e2) {}
}

function nextSong() {
  if (S.pos < S.list.length - 1) { startSong(S.pos + 1); }
  else { toast('Liste sonu'); }
}

function prevSong() {
  if (S.pos > 0) { startSong(S.pos - 1); }
  else { startSong(0); }
}

function closePlayer() {
  stopPlayback();
  showView('home');
}

/* ---------------- SEF (widget modu) ---------------- */

function initSef() {
  if (PLAYER_MODE !== 'sef') { return; }
  try {
    var sef = document.getElementById('pluginPlayer');
    if (sef && typeof sef.Play === 'function') {
      S.sef = sef;
      try { sef.OnCurrentPlayTime = 'OMSefTime'; } catch (e) {}
      try { sef.OnBufferingStart = 'OMSefBufStart'; } catch (e1) {}
      try { sef.OnBufferingProgress = 'OMSefBufProgress'; } catch (e2) {}
      try { sef.OnBufferingComplete = 'OMSefBufComplete'; } catch (e3) {}
      try { sef.OnStreamInfoReady = 'OMSefInfoReady'; } catch (e4) {}
      try { sef.OnRenderingComplete = 'OMSefComplete'; } catch (e5) {}
      try { sef.OnStreamNotFound = 'OMSefError'; } catch (e6) {}
      try { sef.OnConnectionFailed = 'OMSefError'; } catch (e7) {}
      try { sef.OnNetworkDisconnected = 'OMSefError'; } catch (e8) {}
      try { sef.OnRenderError = 'OMSefError'; } catch (e9) {}
      try { sef.OnAuthenticationFailed = 'OMSefError'; } catch (e10) {}
    }
  } catch (e11) {}
}

window.OMSefTime = function (ms) {
  S.errs = 0;
  S.sefPosMs = parseInt(ms, 10) || 0;
  var d = S.sefDurMs;
  if (d > 0) {
    setText($('ptime'), fmtSec(S.sefPosMs / 1000));
    $('pcur').style.width = Math.min(100, (S.sefPosMs / d) * 100) + '%';
  }
  S.sefPaused = false;
};
window.OMSefBufStart = function () {
  setText($('pinfo'), 'Tamponlanıyor…');
};
window.OMSefBufProgress = function (p) {
  setText($('pinfo'), 'Tamponlanıyor… %' + (parseInt(p, 10) || 0));
};
window.OMSefBufComplete = function () {
  setText($('pinfo'), '');
};
window.OMSefInfoReady = function () {
  var d = 0;
  try { d = parseInt(S.sef.GetDuration(), 10) || 0; } catch (e) {}
  if (d > 0 && d < 100000) { d = d * 1000; } /* bazı modeller sn döndürür */
  S.sefDurMs = d;
  if (d > 0) {
    setText($('pdur'), fmtSec(d / 1000));
  }
};
window.OMSefComplete = function () {
  S.sefPaused = true;
  nextSong();
};
window.OMSefError = function () {
  if (S.view !== 'player') { return; }
  /* ses SEF'te çalmadıysa görüntülü yedeğe geç */
  var vIdx = audioStreamIdx('video');
  if (S.streamIdx !== vIdx && vIdx >= 0) {
    applyStream(vIdx, true);
    return;
  }
  songFailed('SEF kaynak hatası');
};

/* ---------------- audio etiketi olayları ---------------- */

function bindAudio() {
  var au = $('audio');
  au.addEventListener('timeupdate', function () {
    if (S.sef && S.useSef) { return; }
    setText($('ptime'), fmtSec(au.currentTime));
    if (au.duration && isFinite(au.duration)) {
      $('pcur').style.width = Math.min(100, (au.currentTime / au.duration) * 100) + '%';
      setText($('pdur'), fmtSec(au.duration));
    }
  });
  au.addEventListener('progress', function () {
    try {
      if (au.buffered && au.buffered.length && au.duration) {
        $('pbuf').style.width = Math.min(100, (au.buffered.end(au.buffered.length - 1) / au.duration) * 100) + '%';
      }
    } catch (e) {}
  });
  au.addEventListener('ended', function () { nextSong(); });
  au.addEventListener('playing', function () { S.errs = 0; setPlayLabel(true); });
  au.addEventListener('pause', function () { setPlayLabel(false); });
  au.addEventListener('error', function () {
    if (S.view !== 'player') { return; }
    if (PLAYER_MODE === 'sef') { songFailed('Ses kaynağı açılamadı'); }
    else {
      /* site: görüntülü yedek yok — hatayı bildir */
      songFailed('Ses kaynağı açılamadı');
    }
  });
}

/* ---------------- tuş yönetimi ---------------- */

function keyOf(code) {
  switch (code) {
    case 37: case 29461: return 'left';
    case 38: case 29462: return 'up';
    case 39: case 29459: return 'right';
    case 40: case 29460: return 'down';
    case 13: case 29443: return 'ok';
    case 8: case 27: case 88: case 461: case 10009: case 10135: return 'back';
    case 403: return 'red';
    case 404: return 'green';
    case 405: case 457: return 'yellow';
    case 406: return 'blue';
    case 415: case 71: return 'play';
    case 19: case 72: return 'pause';
    default: return '';
  }
}

function onKey(e) {
  var code = e.keyCode || 0;
  var k = keyOf(code);

  /* fiziksel klavye: arama görünümünde yazım */
  if (S.view === 'search' && !k) {
    if (code === 8) { S.query = S.query.slice(0, -1); updateQueryBox(); return; }
    if (code === 13) { doSearch(); return; }
    if (code >= 65 && code <= 90) {
      var ch = String.fromCharCode(code);
      S.query += e.shiftKey ? ch : ch.toLowerCase();
      updateQueryBox();
      return;
    }
    if (code === 32) { S.query += ' '; updateQueryBox(); return; }
    if (code >= 48 && code <= 57) { S.query += String.fromCharCode(code); updateQueryBox(); return; }
  }

  if (k === 'back') {
    if (S.view === 'player') { closePlayer(); }
    else if (S.view === 'search') { closeSearch(); }
    return;
  }
  if (k === 'blue') { openSearch(); return; }
  if (k === 'yellow') { toggleHelp(); return; }
  if (k === 'red') { if (S.view === 'player') { nextSong(); } return; }

  if (S.view === 'home') {
    if (k === 'left') { focusCard($('homeGrid'), S.focus - 1, $('homeScroll')); }
    else if (k === 'right') { focusCard($('homeGrid'), S.focus + 1, $('homeScroll')); }
    else if (k === 'up') { focusCard($('homeGrid'), S.focus - COLS, $('homeScroll')); }
    else if (k === 'down') { focusCard($('homeGrid'), S.focus + COLS, $('homeScroll')); }
    else if (k === 'ok') {
      if (!S.ready) { loadHome(); }
      else if (S.list.length) { startSong(S.focus); }
    }
  } else if (S.view === 'search') {
    if (S.kbFocus >= 0) {
      var it = KB_FLAT[S.kbFocus];
      if (k === 'left') { focusKb((it.row) + '-' === '' ? 0 : sameRowIdx(it, -1)); }
      else if (k === 'right') { focusKb(sameRowIdx(it, 1)); }
      else if (k === 'up') { focusKb(prevRowIdx(it)); }
      else if (k === 'down') { focusKb(nextRowIdx(it)); }
      else if (k === 'ok') { pressKey(it.key); }
    } else {
      if (k === 'left') { focusCard($('searchGrid'), S.focus - 1, $('searchScroll')); }
      else if (k === 'right') { focusCard($('searchGrid'), S.focus + 1, $('searchScroll')); }
      else if (k === 'up') { focusCard($('searchGrid'), S.focus - COLS, $('searchScroll')); }
      else if (k === 'down') { focusCard($('searchGrid'), S.focus + COLS, $('searchScroll')); }
      else if (k === 'ok') { if (S.list.length) { startSong(S.focus); } }
    }
  } else if (S.view === 'player') {
    if (k === 'ok' || k === 'play' || k === 'pause') { togglePause(); }
    else if (k === 'left') { seekBy(-10); }
    else if (k === 'right') { seekBy(10); }
    else if (k === 'up') { nextSong(); }
    else if (k === 'down') { prevSong(); }
  }
  if (k) { e.preventDefault(); }
}

function sameRowIdx(it, dir) {
  var row = KB_ROWS[it.row];
  var col = it.col + dir;
  if (col < 0) { col = row.length - 1; }
  if (col > row.length - 1) { col = 0; }
  return kbRowStart[it.row] + col;
}
function prevRowIdx(it) {
  var r = it.row - 1;
  if (r < 0) { r = KB_ROWS.length - 1; }
  var col = it.col;
  if (col > KB_ROWS[r].length - 1) { col = KB_ROWS[r].length - 1; }
  return kbRowStart[r] + col;
}
function nextRowIdx(it) {
  var r = it.row + 1;
  if (r > KB_ROWS.length - 1) { r = 0; }
  var col = it.col;
  if (col > KB_ROWS[r].length - 1) { col = KB_ROWS[r].length - 1; }
  return kbRowStart[r] + col;
}

/* ---------------- yardım ---------------- */

function toggleHelp() {
  var h = $('help');
  if (h.style.display === 'block') { hide(h); }
  else { show(h); }
}

/* ---------------- saat ---------------- */

function tickClock() {
  var d = new Date();
  var t = (d.getHours() < 10 ? '0' + d.getHours() : d.getHours()) + ':' +
    (d.getMinutes() < 10 ? '0' + d.getMinutes() : d.getMinutes());
  setText($('clock'), t);
}

/* ---------------- başlat ---------------- */

function init() {
  fitStage();
  buildKeyboard();
  bindAudio();
  initSef();
  setLang(S.lang);
  loadHome();
  showView('home');
  tickClock();
  setInterval(tickClock, 30000);
  window.onresize = fitStage;
  document.onkeydown = onKey;
  $('langTr').onclick = function () { setLang('tr'); };
  $('langEn').onclick = function () { setLang('en'); };
  $('searchBtn').onclick = function () { openSearch(); };
  $('pClose').onclick = function () { closePlayer(); };
  $('pPrev').onclick = function () { prevSong(); };
  $('pNext').onclick = function () { nextSong(); };
  $('pPlay').onclick = function () { togglePause(); };
  var pb = $('pbar');
  pb.onclick = function (ev) {
    var au = $('audio');
    if (!au.duration) { return; }
    var r = pb.getBoundingClientRect ? pb.getBoundingClientRect() : null;
    if (!r || !r.width) { return; }
    var x = (ev.clientX - r.left) / (r.width / (window.innerWidth / document.documentElement.clientWidth || 1));
    /* ölçekli sahnede koordinat düzeltmesi basitleştirilmiş — oran yaklaşık */
    try { au.currentTime = Math.max(0, Math.min(au.duration, x * au.duration)); } catch (e) {}
  };
  $('helpClose').onclick = function () { hide($('help')); };
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  init();
} else {
  document.onreadystatechange = function () {
    if (document.readyState === 'interactive' || document.readyState === 'complete') {
      init();
      document.onreadystatechange = null;
    }
  };
}
