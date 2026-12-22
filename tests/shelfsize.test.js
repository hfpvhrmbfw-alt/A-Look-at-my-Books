const test = require('node:test');
const assert = require('node:assert/strict');
const ShelfSize = require('../js/shelfsize.js');

const IPHONE = 358;    // 390 px abzüglich Seitenrand
const DESKTOP = 1048;

test('Ohne gespeicherte Wahl bleibt die bisherige Größe', () => {
  assert.equal(ShelfSize.colsFor(null, IPHONE), 2);
  assert.equal(ShelfSize.colsFor(null, DESKTOP), 6);
});

test('Regler-Enden: iPhone 2 bis 6 Spalten, Desktop 4 bis 19', () => {
  assert.equal(ShelfSize.colsFor(1000, IPHONE), 2);
  assert.equal(ShelfSize.colsFor(0, IPHONE), 6);
  assert.equal(ShelfSize.colsFor(1000, DESKTOP), 4);
  assert.equal(ShelfSize.colsFor(0, DESKTOP), 19);
});

test('Spalten → Regler → Spalten ergibt bei jeder Breite dasselbe', () => {
  for (let width = 280; width <= 1100; width += 10) {
    const { min, max } = ShelfSize.bounds(width);
    assert.ok(min < max, `Breite ${width}`);
    for (let c = min; c <= max; c++) assert.equal(ShelfSize.colsFor(ShelfSize.valueFor(c, width), width), c);
  }
});

test('Spalten außerhalb der Grenzen landen am Rand', () => {
  assert.equal(ShelfSize.valueFor(1, IPHONE), 1000);
  assert.equal(ShelfSize.valueFor(99, IPHONE), 0);
});

test('Je kleiner die Marken, desto weniger Text', () => {
  const density = (cols) => ShelfSize.layout(cols, IPHONE).density;
  assert.deepEqual([2, 3, 4, 5, 6].map(density), ['voll', 'titel', 'titel', 'bogen', 'bogen']);
});

test('Laden und Speichern: kaputte Werte und gesperrter Speicher gelten als keine Wahl', () => {
  const data = {};
  const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  assert.equal(ShelfSize.load(storage), null);
  ShelfSize.save(storage, 0);
  assert.equal(ShelfSize.load(storage), 0);
  data[ShelfSize.STORAGE_KEY] = 'quatsch';
  assert.equal(ShelfSize.load(storage), null);
  const locked = { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('gesperrt'); } };
  assert.equal(ShelfSize.load(locked), null);
  assert.doesNotThrow(() => ShelfSize.save(locked, 5));
});
