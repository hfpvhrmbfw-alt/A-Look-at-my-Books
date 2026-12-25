/*
  Prüft vor dem Mergen, ob die Versionsnummer in sw.js erhöht wurde.
  Hintergrund: Installierte Apps laden geänderte Dateien nur, wenn VERSION steigt.
  Ohne Erhöhung bleibt das iPhone unbemerkt auf dem alten Stand.

  Aufruf: node scripts/check-sw-version.js [Basis]   (Basis z. B. origin/main, Standard: origin/main)
  Ergebnis: Exit-Code 0 = in Ordnung, 1 = VERSION vergessen.
  Die Entscheidung steckt in check() und ist in tests/sw-version.test.js getestet.
*/
'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');

/** Liest "const VERSION = 16;" aus dem Text von sw.js. */
function versionOf(swText) {
  const m = /const VERSION = (\d+);/.exec(swText);
  if (!m) throw new Error('In sw.js steht keine Zeile "const VERSION = <Zahl>;".');
  return Number(m[1]);
}

/**
 * changed: geänderte Pfade (relativ zum Repo), appFiles: APP_FILES aus sw.js,
 * before/after: VERSION vorher und nachher.
 * Ergebnis: { ok, appChanged, message }
 */
function check({ changed, appFiles, before, after }) {
  const app = new Set(appFiles.map((f) => (f === './' ? 'index.html' : f)));
  const appChanged = changed.filter((f) => app.has(f));
  if (after < before) {
    return { ok: false, appChanged, message: `VERSION in sw.js ist kleiner geworden (${before} → ${after}).` };
  }
  if (appChanged.length && after === before) {
    return {
      ok: false,
      appChanged,
      message: `App-Dateien geändert (${appChanged.join(', ')}), aber VERSION in sw.js ist noch ${before}. ` +
        `Bitte auf ${before + 1} erhöhen, sonst sehen installierte Apps die Änderung nicht.`,
    };
  }
  return {
    ok: true,
    appChanged,
    message: appChanged.length
      ? `VERSION ${before} → ${after}, passt zu den geänderten App-Dateien.`
      : 'Keine App-Dateien geändert, VERSION muss nicht steigen.',
  };
}

function main() {
  const base = process.argv[2] || 'origin/main';
  const root = path.join(__dirname, '..');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const changed = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
  const before = versionOf(git('show', `${base}:sw.js`));
  const after = versionOf(require('node:fs').readFileSync(path.join(root, 'sw.js'), 'utf8'));
  const { APP_FILES } = require('../sw.js');
  const result = check({ changed, appFiles: APP_FILES, before, after });
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}

if (require.main === module) main();
module.exports = { versionOf, check };
