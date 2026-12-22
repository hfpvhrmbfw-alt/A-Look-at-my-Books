/*
  Strichcode-Leser für Bücher (EAN-13, also ISBN-13 auf der Rückseite), ohne Bibliothek.

  Eingabe ist ein Kamerabild als Graustufen (oder RGBA wie ImageData). Gelesen werden mehrere
  waagerechte Zeilen um die Bildmitte, jede in beide Richtungen:
    1. Helligkeit der Zeile glätten und mit gleitender Schwelle in Schwarz/Weiß teilen.
    2. Breiten der Balken und Lücken messen (Lauflängen).
    3. Muster suchen: Randzeichen 101, 6 Ziffern, Mittelzeichen 01010, 6 Ziffern, Randzeichen 101.
       Jede Ziffer besteht aus 4 Breiten, die zusammen 7 Module ergeben; verglichen wird mit den
       drei Codetabellen (L, G, R). Die Folge von L und G ergibt die erste Ziffer.
    4. Prüfziffer muss stimmen.
  Das Ergebnis ist die häufigste gültige Nummer aller Zeilen.

  Reine Logik ohne DOM (Browser: window.Barcode, Node: require).
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Barcode = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Breiten (Module) der Ziffern 0–9 im Zeichensatz L; G ist L gespiegelt, R hat dieselben Breiten wie L
  const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112']
    .map((s) => s.split('').map(Number));
  const G = L.map((w) => w.slice().reverse());
  // Erste Ziffer aus der Folge L/G der linken sechs Ziffern
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

  /** Prüfziffer einer 13-stelligen Nummer stimmt? */
  function checksumOk(code) {
    if (!/^\d{13}$/.test(code)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(code[i]) * (i % 2 ? 3 : 1);
    return (10 - (sum % 10)) % 10 === Number(code[12]);
  }

  /** Abweichung zwischen gemessenen Breiten (auf 7 Module gebracht) und einem Muster. */
  function distance(widths, pattern) {
    const total = widths[0] + widths[1] + widths[2] + widths[3];
    let d = 0;
    for (let i = 0; i < 4; i++) d += Math.abs((widths[i] * 7) / total - pattern[i]);
    return d;
  }

  /** Beste Ziffer für 4 Breiten; set: 'LG' (links) oder 'R' (rechts). */
  function bestDigit(widths, set) {
    let best = null;
    for (let digit = 0; digit < 10; digit++) {
      const tables = set === 'R' ? [['R', L[digit]]] : [['L', L[digit]], ['G', G[digit]]];
      for (const [kind, pattern] of tables) {
        const d = distance(widths, pattern);
        if (!best || d < best.d) best = { digit, kind, d };
      }
    }
    return best && best.d < 1.6 ? best : null;
  }

  /** Lauflängen ab `start` dekodieren; runs[start] muss ein Balken des Randzeichens sein. */
  function decodeAt(runs, start) {
    if (start + 59 > runs.length) return null;
    const module = (runs[start] + runs[start + 1] + runs[start + 2]) / 3;
    // Randzeichen: drei etwa gleich breite Striche, davor eine helle Ruhezone
    for (let k = 0; k < 3; k++) if (runs[start + k] > module * 1.8 || runs[start + k] < module * 0.4) return null;
    if (start > 0 && runs[start - 1] < module * 3) return null;
    let i = start + 3;
    let digits = '';
    let parity = '';
    let quality = 0;
    for (let n = 0; n < 6; n++, i += 4) {
      const b = bestDigit(runs.slice(i, i + 4), 'LG');
      if (!b) return null;
      digits += b.digit;
      parity += b.kind;
      quality += b.d;
    }
    // Mittelzeichen: fünf schmale Striche
    const middle = runs.slice(i, i + 5);
    const mAvg = middle.reduce((a, b) => a + b, 0) / 5;
    if (middle.some((w) => w > mAvg * 2 || w < mAvg * 0.35)) return null;
    i += 5;
    for (let n = 0; n < 6; n++, i += 4) {
      const b = bestDigit(runs.slice(i, i + 4), 'R');
      if (!b) return null;
      digits += b.digit;
      quality += b.d;
    }
    const end = runs.slice(i, i + 3);
    const eAvg = end.reduce((a, b) => a + b, 0) / 3;
    if (end.some((w) => w > eAvg * 2 || w < eAvg * 0.4)) return null;
    const first = PARITY.indexOf(parity);
    if (first === -1) return null;
    const code = first + digits;
    return checksumOk(code) ? { code, quality } : null;
  }

  /**
   * Helligkeiten einer Zeile -> Lauflängen. Die Schwelle folgt der Umgebung (Licht von der Seite,
   * Schatten), Rauschen wird vorher geglättet. Ergebnis: { runs, firstDark }.
   */
  function runsOf(values) {
    const n = values.length;
    // leicht glätten
    const s = new Float32Array(n);
    for (let x = 0; x < n; x++) {
      const a = values[Math.max(0, x - 1)], b = values[x], c = values[Math.min(n - 1, x + 1)];
      s[x] = (a + 2 * b + c) / 4;
    }
    // gleitende Schwelle: Mitte zwischen dunkelstem und hellstem Wert im Fenster
    const win = Math.max(16, Math.round(n / 12));
    const bits = new Uint8Array(n);
    let globalMin = Infinity, globalMax = -Infinity;
    for (let x = 0; x < n; x++) { if (s[x] < globalMin) globalMin = s[x]; if (s[x] > globalMax) globalMax = s[x]; }
    const minContrast = (globalMax - globalMin) * 0.25;
    for (let x = 0; x < n; x++) {
      let lo = Infinity, hi = -Infinity;
      for (let k = Math.max(0, x - win); k <= Math.min(n - 1, x + win); k += 2) {
        if (s[k] < lo) lo = s[k];
        if (s[k] > hi) hi = s[k];
      }
      // kaum Kontrast in der Umgebung: hell (Ruhezone, Papier)
      bits[x] = hi - lo < minContrast ? 0 : (s[x] < (lo + hi) / 2 ? 1 : 0);
    }
    const runs = [];
    let firstDark = bits[0] === 1;
    let len = 1;
    for (let x = 1; x < n; x++) {
      if (bits[x] === bits[x - 1]) len++;
      else { runs.push(len); len = 1; }
    }
    runs.push(len);
    return { runs, firstDark };
  }

  /** Eine Zeile lesen (beide Richtungen). Ergebnis: { code, quality } oder null. */
  function decodeRow(values) {
    let best = null;
    const forward = runsOf(values);
    // rückwärts: dieselben Lauflängen in umgekehrter Reihenfolge
    const lastDark = forward.runs.length % 2 === 1 ? forward.firstDark : !forward.firstDark;
    for (const { runs, firstDark } of [forward, { runs: forward.runs.slice().reverse(), firstDark: lastDark }]) {
      // Balken stehen an geraden Stellen, wenn die Zeile dunkel beginnt, sonst an ungeraden
      for (let i = firstDark ? 0 : 1; i < runs.length; i += 2) {
        const r = decodeAt(runs, i);
        if (r && (!best || r.quality < best.quality)) best = r;
      }
    }
    return best;
  }

  /** Helligkeit (0–255) eines Bildpunkts aus RGBA oder Graustufen. */
  function lumaRow(image, y) {
    const { data, width } = image;
    const channels = data.length / (image.width * image.height);
    const out = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * channels;
      out[x] = channels >= 3 ? 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2] : data[p];
    }
    return out;
  }

  /**
   * Bild lesen: Zeilen um die Mitte (Mittelwert aus drei Nachbarzeilen gegen Rauschen).
   * image: { data, width, height } (ImageData oder Graustufen-Array). Ergebnis: Nummer oder null.
   */
  function scan(image, { rows = 15 } = {}) {
    const votes = new Map();
    const { height } = image;
    for (let r = 0; r < rows; r++) {
      // von der Mitte nach außen: 50 %, 47 %, 53 %, 44 % …
      const offset = Math.ceil(r / 2) * (r % 2 ? 1 : -1);
      const y = Math.round(height * (0.5 + offset * 0.03));
      if (y < 1 || y >= height - 1) continue;
      const a = lumaRow(image, y - 1), b = lumaRow(image, y), c = lumaRow(image, y + 1);
      const row = new Float32Array(a.length);
      for (let x = 0; x < row.length; x++) row[x] = (a[x] + b[x] + c[x]) / 3;
      const hit = decodeRow(row);
      if (hit) votes.set(hit.code, (votes.get(hit.code) || 0) + 1);
    }
    let best = null;
    for (const [code, n] of votes) if (!best || n > best.n) best = { code, n };
    return best ? best.code : null;
  }

  return { scan, decodeRow, checksumOk, runsOf };
});
