'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Barcode = require('../js/barcode.js');

/* ---------- Strichcodes künstlich erzeugen (wie auf einer Buchrückseite, mit Unschärfe und Rauschen) ---------- */

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = L.map((p) => p.split('').map((b) => (b === '1' ? '0' : '1')).reverse().join(''));
const R = L.map((p) => p.split('').map((b) => (b === '1' ? '0' : '1')).join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function modules(code) {
  const p = PARITY[Number(code[0])];
  let m = '101';
  for (let i = 1; i <= 6; i++) m += (p[i - 1] === 'L' ? L : G)[Number(code[i])];
  m += '01010';
  for (let i = 7; i <= 12; i++) m += R[Number(code[i])];
  return m + '101';
}

// kleiner, fester Zufall, damit die Tests immer gleich laufen
function rng(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

/** Graustufenbild mit Strichcode: scale = Pixel je Modul, angle in Grad, blur in Pixeln. */
function image(code, { scale = 3, width = Math.max(640, Math.ceil(95 * scale + 120)), height = 200, angle = 0, blur = 1, noise = 8, light = 0.3, seed = 1 } = {}) {
  const m = modules(code);
  const rand = rng(seed);
  const data = new Uint8ClampedArray(width * height);
  const x0 = (width - m.length * scale) / 2;
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const sample = (x, y) => {
    // gedreht um die Bildmitte
    const dx = x - width / 2, dy = y - height / 2;
    const u = dx * cos + dy * sin + width / 2;
    const k = Math.floor((u - x0) / scale);
    return k >= 0 && k < m.length && m[k] === '1' ? 1 : 0;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let dark = 0, n = 0;
      for (let b = -blur; b <= blur; b++) { dark += sample(x + b, y); n++; }
      const paper = 235 - light * 120 * (x / width);  // seitliches Licht
      const v = paper - (dark / n) * (paper - 30) + (rand() - 0.5) * 2 * noise;
      data[y * width + x] = v;
    }
  }
  return { data, width, height };
}

const ISBNS = ['9783630877396', '9780306406157', '9783423214124', '9783780200068', '9791032305690'];

test('Prüfziffer', () => {
  assert.equal(Barcode.checksumOk('9783630877396'), true);
  assert.equal(Barcode.checksumOk('9783630877397'), false);
  assert.equal(Barcode.checksumOk('978363087739'), false);
});

test('liest saubere Strichcodes in verschiedenen Größen', () => {
  for (const code of ISBNS) {
    for (const scale of [2, 2.7, 3.4, 5, 7.5]) {
      assert.equal(Barcode.scan(image(code, { scale, blur: 0, noise: 2 })), code, `${code} bei ${scale} px je Modul`);
    }
  }
});

test('liest unscharfe, verrauschte und ungleich beleuchtete Strichcodes', () => {
  for (const code of ISBNS) {
    assert.equal(Barcode.scan(image(code, { scale: 3, blur: 1, noise: 18, light: 0.6, seed: 7 })), code);
    assert.equal(Barcode.scan(image(code, { scale: 4.3, blur: 2, noise: 12, seed: 3 })), code);
  }
});

test('liest leicht schräg gehaltene und auf dem Kopf stehende Bücher', () => {
  for (const code of ISBNS) {
    assert.equal(Barcode.scan(image(code, { scale: 3.5, angle: 4 })), code);
    assert.equal(Barcode.scan(image(code, { scale: 3.5, angle: -6 })), code);
    assert.equal(Barcode.scan(image(code, { scale: 3.5, angle: 180 })), code);
  }
});

test('liest auch RGBA (ImageData)', () => {
  const g = image(ISBNS[0], { scale: 3 });
  const rgba = new Uint8ClampedArray(g.width * g.height * 4);
  for (let i = 0; i < g.data.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g.data[i]; rgba[i * 4 + 3] = 255; }
  assert.equal(Barcode.scan({ data: rgba, width: g.width, height: g.height }), ISBNS[0]);
});

test('erfindet nichts: Rauschen, leeres Papier und halbe Codes ergeben null', () => {
  const rand = rng(42);
  const noise = { width: 640, height: 200, data: Uint8ClampedArray.from({ length: 640 * 200 }, () => rand() * 255) };
  assert.equal(Barcode.scan(noise), null);
  const blank = { width: 640, height: 200, data: new Uint8ClampedArray(640 * 200).fill(220) };
  assert.equal(Barcode.scan(blank), null);
  // zu groß fürs Bild: rechte Hälfte abgeschnitten
  assert.equal(Barcode.scan(image(ISBNS[0], { scale: 9, width: 640 })), null);
});
