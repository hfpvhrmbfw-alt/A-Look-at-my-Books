/*
  Oberfläche, Teil 4 von 7: Dialog "Buch hinzufügen / bearbeiten", Cover im Formular.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ====================================================================
   Formular-Dialog (Hinzufügen / Bearbeiten)
   ==================================================================== */

// Status- und Besitzformat-Auswahl im Formular einmalig befüllen
function fillSelect(select, options) {
  for (const [key, label] of options) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = label;
    select.appendChild(opt);
  }
}
fillSelect(els.status, Object.entries(STATUSES));
fillSelect(els.ownership, [...Object.entries(Model.OWNERSHIP), ['', 'nicht angegeben']]);
fillSelect(els.sort, Object.entries(List.SORTS).map(([key, s]) => [key, s.label]));

/* ---------- Teilkriterien (je 1–5) im Formular ---------- */

const CRITERIA_FIELDS = [
  ['anticipation', 'Vorfreude'],
  ['urgency', 'Aktualität/Zeitdruck'],
  ['effort', 'Umfang/Aufwand (1 = leicht, 5 = aufwendig)'],
  ['mood', 'Passt zur Stimmung'],
];
for (const [key, label] of CRITERIA_FIELDS) {
  const wrap = el('div', 'field');
  const lab = el('label', null, label);
  lab.htmlFor = `c-${key}`;
  const select = document.createElement('select');
  select.id = `c-${key}`;
  fillSelect(select, [['', '–'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']]);
  select.addEventListener('change', paintScorePreview);
  wrap.append(lab, select);
  els.criteria.appendChild(wrap);
}

function readCriteria() {
  const out = {};
  for (const [key] of CRITERIA_FIELDS) {
    const v = $(`c-${key}`).value;
    out[key] = v ? Number(v) : null;
  }
  return out;
}

/** Zeigt im Formular den Score, der sich aus den aktuellen Angaben ergibt. */
function paintScorePreview() {
  if (isRatingAfterReading(els.status.value)) {
    els.scorePreview.textContent = '';
    return;
  }
  const score = Score.compute({ priority: formRating || null, criteria: readCriteria() }, state.settings.weights);
  els.scorePreview.textContent = score == null ? 'noch kein Score' : `Score ${formatScore(score)}`;
}

// Fünf Stern-Knöpfe für die Bewertung anlegen
for (let i = 1; i <= 5; i++) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.value = i;
  btn.textContent = '★';
  btn.setAttribute('aria-label', `${i} ${i === 1 ? 'Stern' : 'Sterne'}`);
  els.stars.appendChild(btn);
}
const starHint = document.createElement('span');
starHint.className = 'hint';
els.stars.appendChild(starHint);

/** Hebt die Sterne im Formular passend zur aktuellen Bewertung hervor. */
function paintStars() {
  els.stars.querySelectorAll('button').forEach((btn) => {
    const on = Number(btn.dataset.value) <= formRating;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.value) === formRating));
  });
  starHint.textContent = formRating ? '' : 'keine';
}

/** Beschriftung der Sterne: Priorität bei offenen, Bewertung bei gelesenen Büchern. */
function paintRatingLabel() {
  els.ratingLabel.textContent = isRatingAfterReading(els.status.value)
    ? 'Bewertung nach dem Lesen' : 'Priorität';
}

/* ---------- Status als Chips (das versteckte select #fStatus bleibt die Quelle) ---------- */

const STATUS_CHIP_LABELS = { backlog: 'Wunschliste' }; // kurze Beschriftung, passt auf das Handy
const statusChips = $('statusChips');
for (const [key, label] of Object.entries(STATUSES)) {
  const btn = el('button', 'chip', STATUS_CHIP_LABELS[key] || label);
  btn.type = 'button';
  btn.dataset.status = key;
  statusChips.appendChild(btn);
}
statusChips.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || els.status.value === btn.dataset.status) return;
  els.status.value = btn.dataset.status;
  els.status.dispatchEvent(new Event('change'));
});

function paintStatusChips() {
  statusChips.querySelectorAll('button').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.status === els.status.value));
  });
}

/** Datumsfelder nur, wenn sie zum Status passen (oder schon etwas eingetragen ist). */
function paintDates() {
  const status = els.status.value;
  const showStart = ['reading', 'read', 'dropped'].includes(status) || Boolean(els.startDate.value);
  const showEnd = ['read', 'dropped'].includes(status) || Boolean(els.endDate.value);
  $('startDateField').hidden = !showStart;
  $('endDateField').hidden = !showEnd;
  $('datesRow').hidden = !showStart && !showEnd;
}

/* ---------- Oberstes Feld: ISBN oder Titel ---------- */

/** Sieht der Text wie eine ISBN aus (nur Ziffern, X, Bindestriche, Leerzeichen)? Leer zählt als ISBN. */
function looksLikeIsbn(text) {
  return /^[\d\s\-xX]*$/.test(text.trim());
}

/** Ein Titel im oberen Feld wandert ins Titelfeld, solange das leer ist. Gibt den Text zurück. */
function takeTitleFromSearch() {
  const text = els.isbn.value.trim();
  if (!text || looksLikeIsbn(text)) return '';
  if (!els.title.value.trim()) {
    els.title.value = text;
    els.isbn.value = '';
    els.isbnHint.textContent = '';
  }
  return text;
}

/** Öffnet einen Abschnitt im Formular samt "Mehr Angaben" drumherum. */
function openSection(id) {
  $(id).open = true;
  $('secMore').open = true;
}

/** Zeigt je nach Besitzformat die passenden Ausgabe-Abschnitte. */
function paintOwnership() {
  const ownership = els.ownership.value;
  const formats = formatsFor(ownership);
  els.secPrint.hidden = !formats.includes('print');
  els.secEbook.hidden = !formats.includes('ebook');
  els.secPrintTitle.textContent = ownership === 'print' || ownership === 'both'
    ? 'Meine Ausgabe (Print)' : 'Ausgabe (falls bekannt)';
  // Die ISBN oben gehört zur Hauptausgabe; das E-Book hat nur bei "beides" ein eigenes Feld
  $('e-isbn').closest('.field').hidden = ownership !== 'both';
  els.currentFormatField.hidden = ownership !== 'both';
}

/** Öffnet den Dialog – leer für ein neues Buch oder befüllt zum Bearbeiten. */
function openDialog(book = null) {
  editingId = book ? book.id : null;
  hideDupNote();
  const entry = book ? book.entry : null;
  const work = book ? book.work : null;
  const ownership = entry ? (entry.ownership || '') : 'none';
  const print = entry ? editionFor(entry, 'print') : null;
  const ebook = entry ? editionFor(entry, 'ebook') : null;
  const primary = primaryFormat(ownership) === 'ebook' ? ebook : print;

  els.dialogTitle.textContent = book ? 'Buch bearbeiten' : 'Buch hinzufügen';
  els.isbn.value = primary ? (primary.isbn13 || primary.isbn10) : '';
  showIsbnHint(els.isbn, els.isbnHint);
  els.title.value = work ? work.title : '';
  els.author.value = work ? work.authors.join('; ') : '';
  // Neues Buch: Status vom aktiven Filter übernehmen, sonst "Wunschliste/Backlog"
  els.status.value = book ? book.status
    : (activeFilter !== 'all' ? activeFilter : (activeView === 'archive' ? 'read' : 'backlog'));
  els.ownership.value = ownership;
  els.currentFormat.value = entry && entry.currentFormat ? entry.currentFormat : '';
  els.notes.value = entry ? entry.notes : '';
  els.startDate.value = entry && entry.progress.startDate ? entry.progress.startDate : '';
  els.endDate.value = entry && entry.progress.endDate ? entry.progress.endDate : '';
  els.tags.value = entry ? entry.tags.join(', ') : '';
  fillFields('w', WORK_FIELDS, work);
  fillFields('p', PRINT_FIELDS, print);
  fillFields('e', EBOOK_FIELDS, ebook);
  fillFields('s', SPECIAL_FIELDS, primary ? primary.special : null);
  // Abschnitte mit Inhalt beim Bearbeiten aufgeklappt zeigen
  for (const [id, values] of [
    ['secWork', work && readFields('w', WORK_FIELDS)],
    ['secPrint', print && readFields('p', PRINT_FIELDS)],
    ['secEbook', ebook && readFields('e', EBOOK_FIELDS)],
    ['secSpecial', primary && readFields('s', SPECIAL_FIELDS)],
  ]) $(id).open = Boolean(values && hasContent(values));

  for (const [key] of CRITERIA_FIELDS) {
    const v = entry && entry.criteria ? entry.criteria[key] : null;
    $(`c-${key}`).value = v ? String(v) : '';
  }
  $('secCriteria').open = Boolean(entry && Object.values(readCriteria()).some((v) => v != null));
  // "Mehr Angaben" offen, wenn darin beim Bearbeiten etwas ausgefüllt ist
  $('secMore').open = Boolean(entry && (entry.notes || entry.tags.length)) ||
    ['secCriteria', 'secWork', 'secPrint', 'secEbook', 'secSpecial'].some((id) => $(id).open);

  formRating = book ? book.rating : 0;
  formProvenance = {};
  pendingCover = null;
  enrichedInDialog = false;
  els.formNote.textContent = '';
  els.coverHint.textContent = '';
  paintCover(entry ? coverIdOf(entry) : null);
  paintProvenance(entry, work, primary);
  els.error.textContent = '';
  paintStars();
  paintRatingLabel();
  paintScorePreview();
  paintOwnership();
  paintStatusChips();
  paintDates();
  els.dialog.showModal();
  growNotes();
  els.dialog.scrollTop = 0;
  // Auf dem Handy nur bei neuen Büchern direkt die Tastatur öffnen
  if (!book) els.isbn.focus();
}

function closeDialog() {
  els.dialog.close();
  editingId = null;
}

/** Prüft das Formular und speichert das Buch. */
function submitForm(event) {
  event.preventDefault();
  if (takeTitleFromSearch() && els.isbn.value.trim()) {
    // Oben steht ein Text, der keine ISBN ist, und der Titel ist schon ausgefüllt
    els.error.textContent = 'Oben steht keine gültige ISBN. Zum Suchen nach Titel „Suchen“ tippen, sonst das Feld leeren.';
    els.isbn.focus();
    return;
  }
  const data = readForm();

  if (!data.isbn.valid) {
    els.error.textContent = data.isbn.error;
    els.isbn.focus();
    return;
  }
  if (data.ownership === 'both' && !data.ebookIsbn.valid) {
    els.error.textContent = 'E-Book: ' + data.ebookIsbn.error;
    openSection('secEbook');
    $('e-isbn').focus();
    return;
  }
  // Nur eine ISBN eingetragen: erst die fehlenden Angaben suchen
  const hasIsbn = Boolean(data.isbn.isbn13 || data.isbn.isbn10);
  if (!data.title && hasIsbn && !enrichedInDialog) {
    startEnrichment();
    return;
  }
  if (!data.title) {
    els.error.textContent = hasIsbn
      ? 'Bitte einen Titel eintragen (die Suche hat keinen übernommen).'
      : 'Bitte einen Titel oder eine ISBN eintragen.';
    els.title.focus();
    return;
  }
  // Optional: bei einer neuen ISBN vor dem Speichern automatisch suchen
  // (offline nicht: dann wird einfach gespeichert, gesucht werden kann später)
  if (state.settings.autoEnrichOnIsbn && hasIsbn && !enrichedInDialog && isNewIsbn(data.isbn) && !isOffline()) {
    startEnrichment();
    return;
  }

  // Neues Buch, das schon im Regal steht? Erst fragen (einmal "Trotzdem speichern" genügt)
  if (!editingId && !dupConfirmed) {
    const dup = List.findDuplicate(allBooks(), {
      isbns: [data.isbn.isbn13, data.isbn.isbn10, data.ebookIsbn.isbn13, data.ebookIsbn.isbn10],
      title: data.title,
      authors: data.authors,
    });
    if (dup) {
      dupBookId = dup.id;
      $('dupText').textContent = `„${dup.title}" steht schon im Regal (${STATUSES[dup.status] || dup.status}).`;
      $('dupNote').hidden = false;
      $('dupNote').scrollIntoView({ block: 'center' });
      return;
    }
  }

  if (editingId) updateBook(editingId, data);
  else addBook(data);

  closeDialog();
  render();
}

let dupConfirmed = false;  // "Trotzdem speichern" wurde getippt
let dupBookId = null;      // gefundenes Buch für "Öffnen"
function hideDupNote() {
  dupConfirmed = false;
  dupBookId = null;
  $('dupNote').hidden = true;
}
$('dupSaveBtn').addEventListener('click', () => {
  dupConfirmed = true;
  $('dupNote').hidden = true;
  els.form.requestSubmit();
});
$('dupOpenBtn').addEventListener('click', () => {
  const id = dupBookId;
  closeDialog();
  if (id) go(`#buch/${encodeURIComponent(id)}`);
});
els.title.addEventListener('input', () => { if (!$('dupNote').hidden) hideDupNote(); });

/** Liste "Herkunft der Angaben": je Feld manuell oder Quelle mit Abrufdatum. */
function paintProvenance(entry, work, edition) {
  const list = $('provenanceList');
  list.innerHTML = '';
  const labels = Object.assign({}, Enrich.WORK_FIELDS, Enrich.EDITION_FIELDS, {
    coverId: 'Cover', status: 'Status', notes: 'Notizen', ownership: 'Besitzformat', tags: 'Tags',
    special: 'Besondere Ausgabe', binding: 'Einband', ebookFormat: 'Dateiformat', ebookPlatform: 'Plattform',
    currentFormat: 'Lese gerade als',
  });
  const rows = [];
  for (const [entity, prefix] of [[work, 'Werk'], [edition, 'Ausgabe']]) {
    if (!entity || !entity.sources) continue;
    for (const [field, info] of Object.entries(entity.sources)) {
      const label = (field === 'year' ? `${labels.year} (${prefix})` : labels[field] || field);
      const who = info.source === 'manual' ? 'manuell' : (Sources.LABELS[info.source] || info.source);
      const when = info.at ? new Date(info.at).toLocaleDateString('de-DE') : '';
      rows.push(`${label}: ${who}${when ? `, ${when}` : ''}`);
    }
  }
  for (const r of rows.sort((a, b) => a.localeCompare(b, 'de'))) list.appendChild(el('li', null, r));
  $('secSources').hidden = !rows.length;
  $('secSources').open = false;
}

/** Ist die ISBN im Formular neu (neues Buch oder geänderte ISBN)? */
function isNewIsbn(parsed) {
  if (!editingId) return true;
  const entry = state.entries.find((e) => e.id === editingId);
  const ed = entry && editionFor(entry, primaryFormat(entry.ownership));
  return !ed || (ed.isbn13 || '') !== (parsed.isbn13 || '') || (ed.isbn10 || '') !== (parsed.isbn10 || '');
}

/* ====================================================================
   Cover im Formular
   ==================================================================== */

/** Zeigt das Cover im Formular: neues (noch nicht gespeichertes) oder gespeichertes. */
function paintCover(coverId) {
  els.coverPreview.hidden = true;
  els.coverRemoveBtn.hidden = true;
  if (pendingCover && pendingCover !== 'remove') {
    els.coverPreview.src = URL.createObjectURL(pendingCover.blob);
    els.coverPreview.hidden = false;
    els.coverRemoveBtn.hidden = false;
    return;
  }
  if (pendingCover === 'remove' || !coverId) return;
  Covers.url(coverId).then((u) => {
    if (!u) return;
    els.coverPreview.src = u;
    els.coverPreview.hidden = false;
    els.coverRemoveBtn.hidden = false;
  });
}

/** Cover-ID des Buchs im offenen Formular (gespeicherter Stand). */
function editingCoverId() {
  const entry = editingId && state.entries.find((e) => e.id === editingId);
  return entry ? coverIdOf(entry) : null;
}

els.coverFile.addEventListener('change', async () => {
  const file = els.coverFile.files[0];
  els.coverFile.value = '';
  if (!file) return;
  try {
    pendingCover = { blob: await Covers.shrink(file), source: 'manual', at: new Date().toISOString() };
    els.coverHint.textContent = 'Neues Cover wird beim Speichern übernommen.';
  } catch (err) {
    els.coverHint.textContent = 'Das Bild konnte nicht gelesen werden.';
  }
  paintCover(editingCoverId());
});

els.coverRemoveBtn.addEventListener('click', () => {
  pendingCover = editingCoverId() ? 'remove' : null;
  els.coverHint.textContent = pendingCover ? 'Cover wird beim Speichern entfernt.' : '';
  paintCover(editingCoverId());
});
