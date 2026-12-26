/*
  Oberfläche, Teil 7 von 7: Fortschritt-Dialog, Einstellungen, Design-Schalter, Import/Export, Sicherung, Service Worker.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ====================================================================
   Fortschritt-Dialog
   ==================================================================== */

/** Öffnet den Dialog zum Eintragen des aktuellen Stands. */
function openProgress(book) {
  const { entry, work } = book;
  const p = entry.progress;
  progressId = entry.id;
  const pages = totalPagesOf(entry);
  const format = readingFormat(entry);
  els.progressBook.textContent = work.title + (entry.ownership === 'both' ? ` · liest als ${format === 'ebook' ? 'E-Book' : 'Print'}` : '') +
    (pages ? ` · ${pages} Seiten` : '');
  // Führende Einheit: die zuletzt genutzte; bei E-Books ohne Seitenzahl Prozent
  els.pUnit.value = p.log.length || p.page != null || p.percent != null || p.chapter != null
    ? p.unit : (format === 'ebook' && !pages ? 'percent' : 'page');
  const current = { page: p.page, percent: p.percent, chapter: p.chapter }[els.pUnit.value];
  els.pValue.value = current == null ? '' : current;
  els.pChapterCount.value = p.chapterCount || '';
  els.pDate.value = Progress.today();
  els.progressError.textContent = '';
  els.progressLog.innerHTML = '';
  for (const item of p.log.slice(-10).reverse()) {
    els.progressLog.appendChild(el('li', null, `${formatDate(item.date)}: ${Progress.describe(Object.assign({}, p, item, { unit: p.unit }), pages) || '–'}`));
  }
  paintProgressForm();
  els.progressDialog.showModal();
  els.pValue.focus();
  els.pValue.select();
}

/** Beschriftung und Vorschau im Fortschritt-Dialog. */
function paintProgressForm() {
  const entry = state.entries.find((e) => e.id === progressId);
  if (!entry) return;
  const unit = els.pUnit.value;
  els.pValueLabel.textContent = { page: 'Seite', percent: 'Prozent', chapter: 'Kapitel' }[unit];
  els.pValue.max = unit === 'percent' ? '100' : '';
  els.pChapterCountField.hidden = unit !== 'chapter';
  const d = Progress.derive({ unit, value: els.pValue.value, chapterCount: els.pChapterCount.value }, totalPagesOf(entry));
  els.pPreview.textContent = Progress.describe(Object.assign({ unit, chapterCount: Number(els.pChapterCount.value) || null }, d), totalPagesOf(entry));
}

els.pUnit.addEventListener('change', paintProgressForm);
els.pValue.addEventListener('input', paintProgressForm);
els.pChapterCount.addEventListener('input', paintProgressForm);
$('progressCancelBtn').addEventListener('click', () => els.progressDialog.close());
els.progressDialog.addEventListener('click', (e) => {
  if (e.target === els.progressDialog) els.progressDialog.close();
});

els.progressForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const entry = state.entries.find((x) => x.id === progressId);
  if (!entry) return;
  const value = els.pValue.value;
  if (value === '' || !(Number(value) >= 0)) {
    els.progressError.textContent = 'Bitte einen Stand eintragen.';
    els.pValue.focus();
    return;
  }
  Progress.record(entry.progress, {
    unit: els.pUnit.value,
    value: Number(value),
    chapterCount: els.pChapterCount.value ? Number(els.pChapterCount.value) : null,
    date: els.pDate.value || Progress.today(),
  }, totalPagesOf(entry));
  saveState();
  els.progressDialog.close();
  render();
});

// "Fertig gelesen": Status Gelesen, 100 %, Enddatum = gewähltes Datum
$('progressDoneBtn').addEventListener('click', () => {
  const entry = state.entries.find((x) => x.id === progressId);
  if (!entry) return;
  entry.status = 'read';
  Model.setSource(entry, 'status', 'manual');
  Progress.markRead(entry.progress, totalPagesOf(entry), els.pDate.value || Progress.today());
  saveState();
  els.progressDialog.close();
  render();
  showToast('ist jetzt im Archiv', null, Model.resolve(state, entry).work.title);
});

/* ====================================================================
   Einstellungen: Score-Gewichte
   ==================================================================== */

for (const [key, label] of Object.entries(Score.CRITERIA)) {
  const wrap = el('div', 'field');
  const lab = el('label', null, label);
  lab.htmlFor = `wt-${key}`;
  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'numeric';
  input.min = '0';
  input.max = '100';
  input.id = `wt-${key}`;
  wrap.append(lab, input);
  els.weightFields.appendChild(wrap);
}

function fillWeights(weights) {
  for (const key of Object.keys(Score.CRITERIA)) $(`wt-${key}`).value = weights[key] ?? 0;
}

/* ---------- Design-Schalter (System / Hell / Dunkel), Logik in js/theme.js ---------- */
let themeMode = Theme.load(localStorage);

function updateThemeButton() {
  const nextMode = Theme.next(themeMode);
  $('themeLabel').textContent = Theme.LABELS[themeMode];
  $('themeBtn').title = `Design: ${Theme.LABELS[themeMode]}. Tippen wechselt zu ${Theme.LABELS[nextMode]}.`;
  $('themeBtn').setAttribute('aria-label', $('themeBtn').title);
}

$('themeBtn').addEventListener('click', () => {
  themeMode = Theme.save(localStorage, Theme.next(themeMode));
  Theme.apply(document, themeMode);
  updateThemeButton();
});
// Wahl aus einem anderen Tab übernehmen
window.addEventListener('storage', (e) => {
  if (e.key !== Theme.STORAGE_KEY) return;
  themeMode = Theme.normalize(e.newValue);
  Theme.apply(document, themeMode);
  updateThemeButton();
});
updateThemeButton();

$('settingsBtn').addEventListener('click', () => {
  fillWeights(state.settings.weights);
  $('sourceChecks').querySelectorAll('input').forEach((cb) => { cb.checked = state.settings.sources[cb.value] !== false; });
  $('googleKey').value = state.settings.googleApiKey || '';
  $('autoEnrich').checked = Boolean(state.settings.autoEnrichOnIsbn);
  const goalYear = String(new Date().getFullYear());
  $('goalLabel').textContent = `Jahresziel ${goalYear} (Bücher)`;
  $('goalInput').value = (state.settings.goals || {})[goalYear] || '';
  showAppVersion();
  showBackupStatus();
  els.settingsDialog.showModal();
});
$('clearCacheBtn').addEventListener('click', () => {
  lookupCache.clear();
  showToast('Zwischenspeicher der Suche geleert');
});
$('settingsCancelBtn').addEventListener('click', () => els.settingsDialog.close());
$('resetWeightsBtn').addEventListener('click', () => fillWeights(Score.DEFAULT_WEIGHTS));
els.settingsDialog.addEventListener('click', (e) => {
  if (e.target === els.settingsDialog) els.settingsDialog.close();
});
els.settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const weights = {};
  for (const key of Object.keys(Score.CRITERIA)) {
    const n = Number($(`wt-${key}`).value);
    weights[key] = Number.isFinite(n) && n > 0 ? Math.min(n, 100) : 0;
  }
  state.settings.weights = weights;
  $('sourceChecks').querySelectorAll('input').forEach((cb) => { state.settings.sources[cb.value] = cb.checked; });
  state.settings.googleApiKey = $('googleKey').value.trim();
  state.settings.autoEnrichOnIsbn = $('autoEnrich').checked;
  const goalYear = String(new Date().getFullYear());
  const goalValue = Math.round(Number($('goalInput').value));
  state.settings.goals = Object.assign({}, state.settings.goals);
  if (goalValue > 0) state.settings.goals[goalYear] = Math.min(goalValue, 999);
  else delete state.settings.goals[goalYear];
  saveState();
  els.settingsDialog.close();
  render();
});

/* ====================================================================
   Import und Export
   ==================================================================== */

/** Bietet einen Text als Datei zum Speichern an. */
function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const fileDate = () => Progress.today();

/**
 * Sicherung als JSON (mit Covern). Auf Touch-Geräten, die Dateien teilen können (iPhone),
 * öffnet sich das Teilen-Menü: dort z. B. "In Dateien sichern" → iCloud Drive. Sonst Download.
 * Gibt true zurück, wenn gesichert wurde (Abbrechen im Teilen-Menü zählt nicht).
 */
async function exportBackup() {
  let covers = {};
  try {
    const blobs = await Covers.all();
    for (const [id, blob] of Object.entries(blobs)) covers[id] = await blobToDataUrl(blob);
  } catch (err) {
    console.error('Cover konnten nicht exportiert werden:', err);
    covers = {};
  }
  const text = JSON.stringify(Transfer.exportJson(state, covers), null, 1);
  const filename = `buecher-${fileDate()}.json`;
  let done = false;
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare && typeof File === 'function') {
    const file = new File([text], filename, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Meine Bücher (Sicherung)' });
        done = true;
      } catch (err) {
        if (err && err.name === 'AbortError') return false; // im Teilen-Menü abgebrochen
        console.warn('Teilen nicht möglich, lade stattdessen herunter:', err);
      }
    }
  }
  if (!done) download(filename, text, 'application/json');
  try { localStorage.setItem(LAST_EXPORT_KEY, new Date().toISOString()); } catch (err) { /* egal */ }
  showBackupStatus();
  renderBackupNote();
  return true;
}

$('exportJsonBtn').addEventListener('click', () => { exportBackup(); });

/* ---------- Erinnerung an die Sicherung (Regal), Regeln in js/backup.js ---------- */

function readKey(key) {
  try { return localStorage.getItem(key); } catch (err) { return null; }
}

function renderBackupNote() {
  const last = readKey(LAST_EXPORT_KEY);
  const lastDay = last && !Number.isNaN(Date.parse(last)) ? Progress.today(new Date(last)) : null;
  const r = Backup.reminder({
    lastExportDay: lastDay,
    snoozeUntil: readKey(Backup.KEYS.snooze),
    bookCount: state.entries.length,
    today: Progress.today(),
  });
  $('backupNote').hidden = !r;
  if (!r) return;
  $('backupNoteText').textContent = r.kind === 'never'
    ? 'Noch keine Sicherung. Deine Bücher liegen nur auf diesem Gerät.'
    : `Letzte Sicherung vor ${r.days} Tagen.`;
}

$('backupNowBtn').addEventListener('click', () => { exportBackup(); });
$('backupLaterBtn').addEventListener('click', () => {
  try { localStorage.setItem(Backup.KEYS.snooze, Backup.snoozeUntil(Progress.today())); } catch (err) { /* egal */ }
  renderBackupNote();
});

$('exportCsvBtn').addEventListener('click', () => {
  download(`buecher-${fileDate()}.csv`, Transfer.exportCsv(state), 'text/csv;charset=utf-8');
});

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { state: imported, covers } = Transfer.parseImport(await file.text());
    const result = Transfer.mergeStates(state, imported);
    if (!confirm(`${result.added} Bücher hinzufügen?` +
      (result.skipped ? ` (${result.skipped} sind schon vorhanden und bleiben unverändert.)` : ''))) return;
    for (const [id, url] of Object.entries(covers)) {
      try {
        if (!(await Covers.get(id))) await Covers.put(id, await (await fetch(url)).blob());
      } catch (err) {
        console.error('Cover konnte nicht importiert werden:', err);
      }
    }
    state = result.state;
    saveState();
    els.settingsDialog.close();
    render();
    showToast(`${result.added} Bücher importiert`);
  } catch (err) {
    alert(err.message || 'Die Datei konnte nicht importiert werden.');
  }
});

/**
 * Backup wiederherstellen: ersetzt alle Bücher durch die aus der Datei.
 * Vorher wird der bisherige Stand unverändert unter BEFORE_RESTORE_KEY abgelegt.
 */
$('restoreFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { state: imported, covers } = Transfer.parseImport(await file.text());
    const books = (n) => (n === 1 ? '1 Buch' : `${n} Bücher`);
    const now = loadFailed ? 'die nicht lesbaren Daten' : `den Bestand (${books(state.entries.length)})`;
    if (!confirm(`Backup wiederherstellen?\n\nDas ersetzt ${now} auf diesem Gerät durch ` +
      `${books(imported.entries.length)} aus der Datei.`)) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) localStorage.setItem(BEFORE_RESTORE_KEY, raw);
    } catch (err) {
      if (!confirm('Der bisherige Stand konnte nicht als Sicherheitskopie abgelegt werden (Speicher voll?). Trotzdem ersetzen?')) return;
    }
    for (const [id, url] of Object.entries(covers)) {
      try {
        await Covers.put(id, await (await fetch(url)).blob());
      } catch (err) {
        console.error('Cover konnte nicht importiert werden:', err);
      }
    }
    state = Transfer.replaceState(state, imported);
    loadFailed = false; // bewusst ersetzt; die alten Rohdaten liegen in der Sicherheitskopie
    saveState();
    els.settingsDialog.close();
    render();
    showToast(`Backup wiederhergestellt: ${state.entries.length} Bücher`);
  } catch (err) {
    alert(err.message || 'Die Datei konnte nicht gelesen werden.');
  }
});

/** Datum des letzten Exports und ob der Speicher dauerhaft ist. */
async function showBackupStatus() {
  let last = null;
  try { last = localStorage.getItem(LAST_EXPORT_KEY); } catch (err) { /* egal */ }
  const parts = [last ? `Letzter Export auf diesem Gerät: ${new Date(last).toLocaleDateString('de-DE')}.`
    : 'Von diesem Gerät wurde noch nicht exportiert.'];
  try {
    if (navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()) {
      parts.push('Der Browser hat zugesagt, die Daten nicht von sich aus zu löschen.');
    }
  } catch (err) { /* egal */ }
  $('backupStatus').textContent = parts.join(' ');
}

// Den Browser bitten, die Daten nicht bei Speichermangel zu räumen (wird evtl. abgelehnt)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ====================================================================
   Offline-App (Service Worker, siehe sw.js)
   Nur über http(s), z. B. GitHub Pages; beim Öffnen per Doppelklick (file://) gibt es keinen.
   ==================================================================== */

const canUseServiceWorker = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);
let updateRequested = false; // erst nach Klick auf "Neu laden" neu laden (nicht beim ersten Besuch)

/** Zeigt "Neue Version verfügbar", sobald eine neue Version fertig geladen ist und wartet. */
function watchForUpdate(reg) {
  const offer = (worker) => {
    $('updateToast').hidden = false;
    $('updateBtn').onclick = () => {
      updateRequested = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
  };
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    worker.addEventListener('statechange', () => {
      // Beim allerersten Besuch gibt es noch keinen controller: dann nichts anbieten
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
    });
  });
}

if (canUseServiceWorker) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Neue Version ist aktiv: einmal neu laden, damit alle Dateien aus ihr kommen
    if (!updateRequested) return;
    updateRequested = false;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    watchForUpdate(reg);
    // Beim Zurückkehren in die App nach Updates sehen (iOS hält Home-Bildschirm-Apps lange offen)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch((err) => console.error('Service Worker nicht registriert:', err));
}

/** Versionszeile in den Einstellungen. */
function showAppVersion() {
  const el = $('appVersion');
  const ctrl = canUseServiceWorker && navigator.serviceWorker.controller;
  if (!ctrl) {
    el.textContent = 'Offline-Modus nicht aktiv (nur über die Web-Adresse, nicht per Doppelklick).';
    return;
  }
  const channel = new MessageChannel();
  channel.port1.onmessage = (e) => { el.textContent = `App-Version ${e.data.version} · startet auch offline`; };
  ctrl.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
}

// Los geht's
render();
showRoute();
