/*
  Oberfläche, Teil 5 von 7: Metadaten-Suche (DNB, Google Books, Open Library) und ISBN-Scan.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ====================================================================
   Metadaten-Anreicherung (Vorschläge aus DNB, Google Books, Open Library)
   ==================================================================== */

/** Zwischenspeicher der Suchergebnisse im localStorage (älteste fliegen zuerst raus). */
const lookupCache = {
  key: 'buecher-tracker.cache',
  read() {
    try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch (err) { return {}; }
  },
  get(k) { return this.read()[k]; },
  set(k, v) {
    const data = this.read();
    data[k] = v;
    const keys = Object.keys(data);
    if (keys.length > 150) {
      keys.sort((a, b) => data[a].at - data[b].at).slice(0, keys.length - 150).forEach((x) => delete data[x]);
    }
    try {
      localStorage.setItem(this.key, JSON.stringify(data));
    } catch (err) {
      // Speicher voll: Zwischenspeicher opfern, nie die Bücher
      try { localStorage.removeItem(this.key); } catch (e) { /* egal */ }
    }
  },
  clear() {
    try { localStorage.removeItem(this.key); } catch (err) { /* egal */ }
  },
};

/** Präfix der Formularfelder der Hauptausgabe ('p' = Print, 'e' = E-Book). */
function primaryPrefix() {
  return primaryFormat(els.ownership.value) === 'ebook' ? 'e' : 'p';
}

/** Aktuelle Formularwerte als { work, edition } für den Vergleich mit Vorschlägen. */
function formCurrent() {
  const prefix = primaryPrefix();
  const edition = readFields(prefix, prefix === 'e' ? EBOOK_FIELDS : PRINT_FIELDS);
  const isbn = Isbn.parse(els.isbn.value);
  edition.isbn13 = isbn.valid ? isbn.isbn13 : '';
  edition.isbn10 = isbn.valid ? isbn.isbn10 : '';
  return {
    work: Object.assign({
      title: els.title.value.trim(),
      authors: els.author.value.split(';').map((a) => a.trim()).filter(Boolean),
    }, readFields('w', WORK_FIELDS)),
    edition,
  };
}

/** Schreibt einen übernommenen Wert ins Formular. Gibt den Abschnitt zurück, der ihn enthält. */
function setFormValue(scope, field, value) {
  const list = (v, sep) => (Array.isArray(v) ? v.join(sep) : v == null ? '' : String(v));
  if (scope === 'work') {
    if (field === 'title') { els.title.value = value; return null; }
    if (field === 'authors') { els.author.value = list(value, '; '); return null; }
    const spec = WORK_FIELDS.find((f) => f[0] === field);
    if (!spec) return null;
    $(`w-${field}`).value = list(value, spec[3] === ';' ? '; ' : ', ');
    return 'secWork';
  }
  if (field === 'isbn13' || field === 'isbn10') {
    // Die ISBN-13 hat Vorrang; die ISBN-10 nur, wenn noch gar keine ISBN eingetragen ist
    if (field === 'isbn13' || !els.isbn.value.trim()) els.isbn.value = value;
    showIsbnHint(els.isbn, els.isbnHint);
    return null;
  }
  const prefix = primaryPrefix();
  const specs = prefix === 'e' ? EBOOK_FIELDS : PRINT_FIELDS;
  const spec = specs.find((f) => f[0] === field);
  if (!spec) return null; // z. B. Einband bei E-Books
  $(`${prefix}-${field}`).value = list(value, spec[3] === ';' ? '; ' : ', ');
  return prefix === 'e' ? 'secEbook' : 'secPrint';
}

/* ====================================================================
   ISBN scannen (Kamera). Lesen in js/barcode.js; wo der Browser einen eigenen
   Strichcode-Leser hat (BarcodeDetector, z. B. Chrome auf Android), wird der zuerst gefragt.
   ==================================================================== */

const scan = { stream: null, timer: null, last: null, hits: 0, detector: null, canvas: null };
const canScan = Boolean(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
$('scanBtn').hidden = !canScan;

async function openScanner() {
  const hint = $('scanHint');
  hint.textContent = 'Strichcode auf der Rückseite waagerecht in den Rahmen halten.';
  hint.classList.remove('bad');
  $('scanView').classList.remove('scan-found');
  if (!$('scanDialog').open) $('scanDialog').showModal();
  scan.last = null;
  scan.hits = 0;
  try {
    scan.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (err) {
    hint.classList.add('bad');
    hint.textContent = err && err.name === 'NotAllowedError'
      ? 'Kein Zugriff auf die Kamera. Erlaube ihn (iPhone: Einstellungen → Safari → Kamera) und versuche es erneut.'
      : 'Die Kamera ließ sich nicht starten. Du kannst die ISBN auch eintippen.';
    return;
  }
  if (!$('scanDialog').open) { stopScanner(); return; } // inzwischen geschlossen
  const video = $('scanVideo');
  video.srcObject = scan.stream;
  video.onloadedmetadata = () => {
    if (video.videoWidth && video.videoHeight) $('scanView').style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
  };
  try { await video.play(); } catch (err) { /* startet mit autoplay */ }
  if (!scan.detector && 'BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('ean_13')) scan.detector = new window.BarcodeDetector({ formats: ['ean_13'] });
    } catch (err) { /* dann eben selbst lesen */ }
  }
  scanTick();
}

function scanTick() {
  scan.timer = setTimeout(async () => {
    if (!scan.stream) return;
    const code = await readScanFrame();
    if (code) {
      scan.hits = code === scan.last ? scan.hits + 1 : 1;
      scan.last = code;
      // Eigener Leser: zweimal dieselbe Nummer, damit kein Zufallstreffer durchrutscht
      if (scan.hits >= (scan.detector ? 1 : 2)) { scanFound(code); return; }
    }
    scanTick();
  }, 110);
}

/** Liest den Bereich im Rahmen (90 % breit, 35 % hoch, mittig) aus dem aktuellen Kamerabild. */
async function readScanFrame() {
  const video = $('scanVideo');
  if (video.readyState < 2 || !video.videoWidth) return null;
  const vw = video.videoWidth, vh = video.videoHeight;
  const sw = Math.round(vw * 0.9), sh = Math.round(vh * 0.35);
  const k = Math.min(1, 1280 / sw);
  if (!scan.canvas) scan.canvas = document.createElement('canvas');
  const c = scan.canvas;
  c.width = Math.round(sw * k);
  c.height = Math.round(sh * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  if (scan.detector) {
    try {
      const found = (await scan.detector.detect(c)).map((b) => b.rawValue).find((v) => Barcode.checksumOk(v));
      if (found) return found;
    } catch (err) { /* weiter mit dem eigenen Leser */ }
  }
  return Barcode.scan(ctx.getImageData(0, 0, c.width, c.height));
}

function stopScanner() {
  clearTimeout(scan.timer);
  scan.timer = null;
  if (scan.stream) scan.stream.getTracks().forEach((t) => t.stop());
  scan.stream = null;
  $('scanVideo').srcObject = null;
}

function scanFound(code) {
  stopScanner();
  $('scanView').classList.add('scan-found');
  if (!/^97[89]/.test(code)) {
    // EAN eines anderen Produkts (oder der Preis-Strichcode): weiter versuchen lassen
    $('scanHint').classList.add('bad');
    $('scanHint').textContent = `${code} ist keine ISBN. Bitte den Strichcode mit 978 oder 979 scannen.`;
    setTimeout(() => { if ($('scanDialog').open) openScanner(); }, 1600);
    return;
  }
  $('scanDialog').close();
  els.isbn.value = code;
  showIsbnHint(els.isbn, els.isbnHint);
  startEnrichment();
}

$('scanBtn').addEventListener('click', openScanner);
$('scanCloseBtn').addEventListener('click', () => $('scanDialog').close());
$('scanDialog').addEventListener('close', stopScanner);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && $('scanDialog').open) $('scanDialog').close();
});

/** Startet die Suche mit den Angaben aus dem Formular und öffnet den Vorschlags-Dialog. */
async function startEnrichment() {
  const query = takeTitleFromSearch(); // Titel oben: danach suchen
  const cur = formCurrent();
  if (query) cur.work.title = query;
  const isbn = Isbn.parse(query ? '' : els.isbn.value);
  if (!isbn.valid) {
    els.error.textContent = isbn.error;
    els.isbn.focus();
    return;
  }
  const special = readFields('s', SPECIAL_FIELDS);
  const input = {
    isbn: isbn.isbn13 || isbn.isbn10,
    title: cur.work.title,
    author: cur.work.authors[0] || '',
    publisher: cur.edition.publisher,
    year: cur.edition.year,
    binding: cur.edition.binding,
    language: cur.edition.language,
    printing: cur.edition.printing,
    publisherSeries: special.publisherSeries,
    notes: special.notes,
    kinds: special.kinds,
  };
  if (!input.isbn && !input.title && !input.author) {
    els.error.textContent = 'Für die Suche bitte oben eine ISBN oder einen Titel eintragen.';
    els.isbn.focus();
    return;
  }
  const sources = Object.keys(Sources.LABELS).filter((s) => state.settings.sources[s] !== false);
  if (!sources.length) {
    els.error.textContent = 'Alle Quellen sind in den Einstellungen ausgeschaltet.';
    return;
  }
  els.error.textContent = '';
  enrichedInDialog = true;
  const run = ++enrichRun;

  els.enrichStatus.textContent = `Suche ${input.isbn ? 'nach ISBN' : 'nach Titel/Autor:in'} bei ${sources.map((s) => Sources.LABELS[s]).join(', ')} …`;
  els.enrichErrors.innerHTML = '';
  els.enrichSpecial.hidden = true;
  els.editionList.innerHTML = '';
  els.fieldView.hidden = true;
  els.enrichAllBtn.hidden = true;
  els.enrichApplyBtn.hidden = true;
  els.enrichDialog.showModal();

  let result;
  const offline = isOffline();
  try {
    result = await Enrich.lookup(input, {
      // Offline gar nicht erst versuchen (sonst wartet jede Quelle auf die Zeitüberschreitung);
      // bereits gesuchte Bücher kommen trotzdem aus dem Zwischenspeicher
      fetch: (url, opts) => (isOffline() ? Promise.reject(new TypeError('offline')) : window.fetch(url, opts)),
      cache: lookupCache,
      sources,
      apiKey: state.settings.googleApiKey,
    });
  } catch (err) {
    console.error('Suche fehlgeschlagen:', err);
    result = { editions: [], errors: [{ source: '', message: 'Die Suche ist fehlgeschlagen.' }], special: { special: false } };
  }
  if (run !== enrichRun || !els.enrichDialog.open) return; // inzwischen abgebrochen
  enrichResult = result;

  if (offline && result.errors.length) {
    els.enrichErrors.appendChild(el('li', null, 'Du bist offline. Die Suche braucht eine Internetverbindung; ' +
      'nur früher gesuchte Bücher können aus dem Zwischenspeicher kommen.'));
  } else {
    for (const e of result.errors) els.enrichErrors.appendChild(el('li', null, e.message));
  }
  if (result.special.special) {
    els.enrichSpecial.hidden = false;
    els.enrichSpecial.textContent = 'Das sieht nach einer besonderen oder älteren Ausgabe aus (' +
      result.special.reasons.join(', ') + '). Es wurde zusätzlich gezielt nach Ausgabe-Details gesucht; ' +
      'die Vorschläge sind weniger sicher und sollten mit dem Buch verglichen werden.';
  }
  if (!result.editions.length) {
    els.enrichStatus.textContent = offline
      ? 'Offline keine Treffer. Du kannst das Buch trotzdem speichern und später mit Internet erneut suchen.'
      : result.errors.length && result.errors.length >= sources.length
      ? 'Keine Quelle war erreichbar. Du kannst das Buch trotzdem speichern und später erneut suchen.'
      : 'Keine Treffer. Prüfe die Angaben oder versuche es mit Titel und Autor:in.';
    return;
  }
  // Eindeutiger ISBN-Treffer: direkt die Felder zeigen; sonst Auswahlliste
  const top = result.editions[0];
  if (result.editions.length === 1 && top.match.reasons.includes('ISBN')) showEditionFields(0);
  else showEditionList();
}

/** Meldet der Browser, dass keine Internetverbindung besteht? */
function isOffline() {
  return navigator.onLine === false;
}

/** Text einer Ausgabe für Liste und Zusammenfassung. */
function editionLines(ed) {
  const v = (scope, field) => (ed[scope][field] ? ed[scope][field].value : null);
  const authors = v('work', 'authors');
  return {
    title: [v('work', 'title'), v('work', 'subtitle')].filter(Boolean).join(': ') || '(ohne Titel)',
    author: Array.isArray(authors) ? authors.join(', ') : '',
    details: [
      v('edition', 'publisher'), v('edition', 'year'), v('edition', 'binding'),
      v('edition', 'printing'), v('edition', 'pages') && `${v('edition', 'pages')} S.`, v('edition', 'language'),
    ].filter(Boolean).join(' · '),
    isbn: v('edition', 'isbn13') || v('edition', 'isbn10') || 'ohne ISBN',
    sources: ed.sources.map((s) => Sources.LABELS[s] || s).join(', '),
  };
}

/** Lädt ein Quell-Cover einmalig herunter (für Vorschau und Übernahme). */
function coverBlob(url) {
  if (!coverBlobs.has(url)) coverBlobs.set(url, Covers.download(url));
  return coverBlobs.get(url);
}

/** Erstes ladbares Cover einer Ausgabe als { blob, source } (oder null). */
async function firstCover(ed) {
  for (const c of ed.covers) {
    try {
      return { blob: await coverBlob(c.url), source: c.source };
    } catch (err) {
      // nächstes versuchen
    }
  }
  return null;
}

/** Cover-Vorschau in ein <img> laden (ohne Hotlinking: das Bild wird heruntergeladen). */
function loadCoverInto(img, ed) {
  firstCover(ed).then((c) => {
    if (c) { img.src = URL.createObjectURL(c.blob); img.hidden = false; }
  });
}

/** Auswahlliste mehrerer möglicher Ausgaben (beste Passung zuerst). */
function showEditionList() {
  const eds = enrichResult.editions.slice(0, 15);
  els.enrichStatus.textContent = eds.length === 1
    ? 'Ein möglicher Treffer. Bitte prüfen, ob es deine Ausgabe ist.'
    : `${enrichResult.editions.length} mögliche Ausgaben. Wähle die, die du besitzt (beste Übereinstimmung oben).`;
  els.fieldView.hidden = true;
  els.enrichAllBtn.hidden = true;
  els.enrichApplyBtn.hidden = true;
  els.editionList.hidden = false;
  els.editionList.innerHTML = '';
  eds.forEach((ed, i) => {
    const li = el('li');
    const btn = el('button', 'edition-option');
    btn.type = 'button';
    btn.dataset.index = i;
    const img = el('img');
    img.alt = '';
    img.hidden = true;
    const placeholder = el('span', 'no-cover');
    if (ed.covers.length) loadCoverInto(img, ed);
    img.addEventListener('load', () => placeholder.remove());
    const t = editionLines(ed);
    const box = el('span', 'eo-text');
    box.appendChild(el('strong', null, t.title));
    if (t.author) box.appendChild(el('span', null, t.author));
    if (t.details) box.appendChild(el('span', null, t.details));
    box.appendChild(el('span', 'source-note', `ISBN ${t.isbn} · Quelle: ${t.sources}`));
    if (ed.match.reasons.length) box.appendChild(el('span', 'eo-match', 'passt zu deinen Angaben: ' + ed.match.reasons.join(', ')));
    if (ed.uncertain) box.appendChild(el('span', 'badge-uncertain', 'weniger sicher'));
    btn.append(img, placeholder, box);
    li.appendChild(btn);
    els.editionList.appendChild(li);
  });
}

/** Zeigt die Felder einer Ausgabe mit Vergleich und Auswahl. */
function showEditionFields(index) {
  enrichEdition = enrichResult.editions[index];
  enrichRows = Enrich.compare(enrichEdition, formCurrent());
  els.editionList.hidden = true;
  els.fieldView.hidden = false;
  $('backToEditions').hidden = enrichResult.editions.length < 2;
  els.enrichAllBtn.hidden = false;
  els.enrichApplyBtn.hidden = false;

  const t = editionLines(enrichEdition);
  els.editionSummary.innerHTML = '';
  const img = el('img');
  img.alt = '';
  img.hidden = true;
  if (enrichEdition.covers.length) loadCoverInto(img, enrichEdition);
  const box = el('div');
  box.appendChild(el('strong', null, t.title));
  box.appendChild(el('div', null, [t.author, t.details].filter(Boolean).join(' · ')));
  box.appendChild(el('div', 'source-note', `ISBN ${t.isbn} · Quelle: ${t.sources}`));
  if (enrichEdition.uncertain) box.appendChild(el('span', 'badge-uncertain', 'weniger sicher'));
  els.editionSummary.append(img, box);

  const newCount = enrichRows.filter((r) => r.status === 'neu').length;
  els.enrichStatus.textContent = newCount
    ? `${newCount} neue Angabe${newCount === 1 ? '' : 'n'} gefunden.`
    : 'Keine neuen Angaben; unten siehst du Abweichungen zu deinen Werten.';

  els.fieldTable.innerHTML = '';
  enrichRows.forEach((row, i) => els.fieldTable.appendChild(fieldRowElement(row, i)));

  // Cover als eigene Zeile: vorausgewählt, wenn das Buch noch keins hat
  if (enrichEdition.covers.length) {
    const hasCover = Boolean(editingCoverId() || (pendingCover && pendingCover !== 'remove'));
    const wrap = el('label', 'field-row-check');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.id = 'enrichCover';
    cb.checked = !hasCover;
    const label = el('span', 'frc-label');
    label.append(el('strong', null, 'Cover'), el('span', `status-tag status-${hasCover ? 'abweichend' : 'neu'}`, hasCover ? 'ersetzt dein Cover' : 'neu'),
      el('span', 'source-note', Sources.LABELS[enrichEdition.covers[0].source]));
    wrap.append(cb, label, el('span'), el('span', 'frc-current', 'wird heruntergeladen und lokal gespeichert'));
    els.fieldTable.appendChild(wrap);
  }
}

/** Eine Zeile der Feldauswahl. */
function fieldRowElement(row, i) {
  const show = (v) => (Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v));
  const wrap = el('label', 'field-row-check');
  const cb = el('input');
  cb.type = 'checkbox';
  cb.dataset.row = i;
  cb.checked = row.selected;
  cb.disabled = row.status === 'identisch';
  const label = el('span', 'frc-label');
  label.append(
    el('strong', null, row.label),
    el('span', `status-tag status-${row.status}`, row.status),
    el('span', 'source-note', Sources.LABELS[row.source] || row.source),
  );
  const value = el('span', 'frc-value' + (row.field === 'description' ? ' long' : ''), show(row.value));
  const details = el('span');
  details.appendChild(value);
  if (row.status === 'abweichend') details.appendChild(el('span', 'frc-current', ' · bisher: ' + show(row.current)));
  if (row.alternatives.length) {
    details.appendChild(el('span', 'frc-current', ' · andere Quellen: ' +
      row.alternatives.map((a) => `${show(a.value).slice(0, 60)} (${Sources.LABELS[a.source] || a.source})`).join('; ')));
  }
  wrap.append(cb, label, el('span'), details);
  cb.addEventListener('change', () => { enrichRows[i].selected = cb.checked; });
  return wrap;
}

/** Übernimmt die ausgewählten Vorschläge ins Formular (gespeichert wird erst mit "Speichern"). */
async function applyEnrichment(all) {
  if (all) enrichRows.forEach((r) => { if (r.status !== 'identisch') r.selected = true; });
  const at = new Date().toISOString();
  const sections = new Set();
  let count = 0;
  for (const row of enrichRows) {
    if (!row.selected) continue;
    const section = setFormValue(row.scope, row.field, row.value);
    if (section) sections.add(section);
    formProvenance[`${row.scope}.${row.field}`] = { source: row.source, at, value: row.value };
    count++;
  }
  // Die ISBN-10 wird aus der ISBN-13 abgeleitet; ihre Herkunft folgt der übernommenen ISBN
  if (formProvenance['edition.isbn13'] && !formProvenance['edition.isbn10']) {
    formProvenance['edition.isbn10'] = Object.assign({}, formProvenance['edition.isbn13'], { value: Isbn.parse(els.isbn.value).isbn10 });
  }
  const coverCb = $('enrichCover');
  const wantCover = coverCb && (coverCb.checked || all);
  const edition = enrichEdition;
  els.enrichDialog.close();
  for (const id of sections) openSection(id);
  els.formNote.textContent = count
    ? `${count} Angabe${count === 1 ? '' : 'n'} übernommen. Bitte prüfen und speichern.`
    : 'Keine Angaben übernommen.';

  if (wantCover) {
    els.coverHint.textContent = 'Cover wird geladen …';
    const c = await firstCover(edition);
    if (c) {
      pendingCover = { blob: c.blob, source: c.source, at };
      els.coverHint.textContent = `Cover von ${Sources.LABELS[c.source]}; wird beim Speichern übernommen.`;
      paintCover(editingCoverId());
    } else {
      els.coverHint.textContent = 'Das Cover konnte nicht geladen werden (Quelle erlaubt kein Herunterladen). ' +
        'Du kannst ein eigenes Bild wählen.';
    }
  }
}

$('enrichBtn').addEventListener('click', startEnrichment);
$('enrichCancelBtn').addEventListener('click', () => { enrichRun++; els.enrichDialog.close(); });
$('backToEditions').addEventListener('click', showEditionList);
els.enrichAllBtn.addEventListener('click', () => applyEnrichment(true));
els.enrichApplyBtn.addEventListener('click', () => applyEnrichment(false));
els.editionList.addEventListener('click', (e) => {
  const btn = e.target.closest('.edition-option');
  if (btn) showEditionFields(Number(btn.dataset.index));
});
els.enrichDialog.addEventListener('close', () => { enrichRun++; });
