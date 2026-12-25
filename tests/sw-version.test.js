// Prüfung "VERSION in sw.js erhöht?" (scripts/check-sw-version.js), ohne git.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { versionOf, check } = require('../scripts/check-sw-version.js');
const Sw = require('../sw.js');

const appFiles = ['./', 'index.html', 'js/app.js', 'css/components.css'];

test('liest die Versionsnummer aus sw.js', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.equal(versionOf(text), Sw.VERSION);
  assert.throws(() => versionOf('let VERSION = 3;'), /const VERSION/);
});

test('App-Datei geändert, VERSION gleich: Fehler mit Hinweis auf die nächste Zahl', () => {
  const r = check({ changed: ['js/app.js', 'README.md'], appFiles, before: 16, after: 16 });
  assert.equal(r.ok, false);
  assert.deepEqual(r.appChanged, ['js/app.js']);
  assert.match(r.message, /auf 17 erhöhen/);
});

test('App-Datei geändert, VERSION erhöht: in Ordnung', () => {
  assert.equal(check({ changed: ['index.html'], appFiles, before: 16, after: 17 }).ok, true);
});

test('nur README, Tests oder Skripte geändert: VERSION muss nicht steigen', () => {
  const r = check({ changed: ['README.md', 'tests/x.test.js', '.github/workflows/test.yml'], appFiles, before: 16, after: 16 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.appChanged, []);
});

test('VERSION kleiner als vorher: Fehler', () => {
  assert.equal(check({ changed: [], appFiles, before: 16, after: 15 }).ok, false);
});
