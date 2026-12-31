/* DES-ECB (PKCS5) saf JS — JioSaavn encrypted_media_url çözümü için test */
'use strict';

/* bit düzeyinde DES tabloları (standart) */
var PC1 = [57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36, 63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4];
var PC2 = [14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2, 41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32];
var SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
var S = [
  [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7, 0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8, 4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0, 15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13],
  [15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10, 3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5, 0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15, 13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9],
  [10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8, 13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1, 13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7, 1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12],
  [7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15, 13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9, 10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4, 3, 15, 1, 6, 10, 9, 12, 11, 14, 2, 7, 13, 8, 0, 5, 4],
  [2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9, 14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6, 4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14, 11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3],
  [12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11, 10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8, 9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6, 4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13],
  [4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1, 13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6, 1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2, 6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12],
  [13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7, 1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2, 7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8, 2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11]
];

function permute(src, table) {
  var out = 0;
  for (var i = 0; i < table.length; i++) {
    var bit = (src >> (64 - table[i])) & 1;
    out = (out << 1) | bit;
  }
  return out;
}

/* 64-bit işlemler için iki 32-bit yarım kullan (JS bitwise 32-bit) */
function desDecryptBlock(block8, subkeys) {
  /* block8: 8 byte -> iki 32-bit (L, R) */
  var L = (block8[0] << 24) | (block8[1] << 16) | (block8[2] << 8) | block8[3];
  var R = (block8[4] << 24) | (block8[5] << 16) | (block8[6] << 8) | block8[7];
  /* IP atlanabilir — standart DES IP+FP çifti; sadeleştirilmiş: doğrudan 16 tur Feistel IP'siz değişik cipher verir.
   * Doğru DES için IP/FP şart. Kompakt yol: IP uygula. */
  var ip = [58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4, 62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8, 57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3, 61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7];
  var bits = [];
  for (var i = 0; i < 8; i++) {
    for (var b = 7; b >= 0; b--) { bits.push((block8[i] >> b) & 1); }
  }
  var p = [];
  for (var j = 0; j < 64; j++) { p.push(bits[ip[j] - 1]); }
  L = 0; R = 0;
  for (var k = 0; k < 32; k++) { L = (L << 1) | p[k]; }
  for (var k2 = 32; k2 < 64; k2++) { R = (R << 1) | p[k2]; }

  function f(r, key48) {
    var er = [32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1];
    var rb = [];
    for (var i2 = 31; i2 >= 0; i2--) { rb.push((r >> i2) & 1); }
    var xb = [];
    for (var i3 = 0; i3 < 48; i3++) { xb.push(rb[er[i3] - 1]); }
    var kb = [];
    for (var i4 = 47; i4 >= 0; i4--) { kb.push((key48 >> i4) & 1); }
    for (var i5 = 0; i5 < 48; i5++) { xb[i5] ^= kb[i5]; }
    var out = 0;
    for (var sbox = 0; sbox < 8; sbox++) {
      var row = (xb[sbox * 6] << 1) | xb[sbox * 6 + 5];
      var col = (xb[sbox * 6 + 1] << 3) | (xb[sbox * 6 + 2] << 2) | (xb[sbox * 6 + 3] << 1) | xb[sbox * 6 + 4];
      var val = S[sbox][row * 16 + col];
      out = (out << 4) | val;
    }
    var pp = [16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10, 2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25];
    var ob = [];
    for (var i6 = 31; i6 >= 0; i6--) { ob.push((out >> i6) & 1); }
    var res = 0;
    for (var i7 = 0; i7 < 32; i7++) { res = (res << 1) | ob[pp[i7] - 1]; }
    return res;
  }

  for (var round = 15; round >= 0; round--) {
    var newL = R;
    var newR = L ^ f(R, subkeys[round]);
    L = newL; R = newR;
  }
  /* FP = IP^-1 */
  var pre = [];
  for (var i8 = 31; i8 >= 0; i8--) { pre.push((R >> i8) & 1); }
  for (var i9 = 31; i9 >= 0; i9--) { pre.push((L >> i9) & 1); }
  var fp = [40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31, 38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29, 36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27, 34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25];
  var outBits = [];
  for (var i10 = 0; i10 < 64; i10++) { outBits.push(pre[fp[i10] - 1]); }
  var outBytes = [];
  for (var i11 = 0; i11 < 8; i11++) {
    var v = 0;
    for (var b2 = 0; b2 < 8; b2++) { v = (v << 1) | outBits[i11 * 8 + b2]; }
    outBytes.push(v);
  }
  return outBytes;
}

function generateSubkeys(key8) {
  /* key8: 8 byte anahtar -> 16 adet 48-bit alt anahtar */
  var kbits = [];
  for (var i = 0; i < 8; i++) {
    for (var b = 7; b >= 0; b--) { kbits.push((key8[i] >> b) & 1); }
  }
  var k64 = 0;
  var kb = [];
  for (var i2 = 0; i2 < 56; i2++) { kb.push(kbits[PC1[i2] - 1]); }
  var C = 0, D = 0;
  for (var i3 = 0; i3 < 28; i3++) { C = (C << 1) | kb[i3]; }
  for (var i4 = 28; i4 < 56; i4++) { D = (D << 1) | kb[i4]; }
  var subkeys = [];
  for (var round = 0; round < 16; round++) {
    for (var s = 0; s < SHIFTS[round]; s++) {
      C = ((C << 1) | (C >> 27)) & 0x0FFFFFFF;
      D = ((D << 1) | (D >> 27)) & 0x0FFFFFFF;
    }
    var cd = [];
    for (var i5 = 27; i5 >= 0; i5--) { cd.push((C >> i5) & 1); }
    for (var i6 = 27; i6 >= 0; i6--) { cd.push((D >> i6) & 1); }
    var sk = 0;
    for (var i7 = 0; i7 < 48; i7++) { sk = (sk << 1) | cd[PC2[i7] - 1]; }
    subkeys.push(sk);
  }
  return subkeys;
}

function desDecryptECB(cipherBytes, key8) {
  var subkeys = generateSubkeys(key8);
  var out = [];
  for (var off = 0; off + 8 <= cipherBytes.length; off += 8) {
    var block = cipherBytes.slice(off, off + 8);
    var dec = desDecryptBlock(block, subkeys);
    for (var i = 0; i < 8; i++) { out.push(dec[i]); }
  }
  /* PKCS5 pad kaldır */
  var pad = out[out.length - 1];
  if (pad >= 1 && pad <= 8) { out = out.slice(0, out.length - pad); }
  return out;
}

function decryptSaavnUrl(encB64) {
  var buf = Buffer.from(encB64.trim(), 'base64');
  var key = Buffer.from('38346591', 'utf8');
  var dec = desDecryptECB(Array.from(buf), Array.from(key));
  return Buffer.from(dec).toString('utf8').replace('_96.mp4', '_320.mp4');
}

/* test */
var enc = process.argv[2];
console.log(decryptSaavnUrl(enc));
