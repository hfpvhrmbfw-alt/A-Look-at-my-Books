/*
  Oberfläche, Teil 1 von 7: Zustand, Elemente aus dem HTML, Speichern und Laden, Formularfelder, Daten ändern.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.

  Reine Logik ohne DOM liegt in eigenen Dateien und ist getestet:
    js/isbn.js  – ISBN prüfen und umrechnen
    js/model.js – Datenmodell (Werk, Ausgabe, Eintrag), Migration, Laden
    js/list.js  – Filtern, Sortieren, Warteschlange "Als Nächstes"
    js/score.js – Score aus Priorität und Teilkriterien
    js/progress.js – Lesefortschritt, Verlauf, Restdauer
    js/sources.js, js/enrich.js – Metadaten-Quellen, Zusammenführen, Vorschläge
    js/covers.js – Cover-Bilder lokal in IndexedDB (nur Browser)
    js/transfer.js – Import/Export (JSON, CSV)
*/
'use strict';

const STORAGE_KEY = Model.KEYS.v2;
const LAST_EXPORT_KEY = Backup.KEYS.lastExport;   // Datum des letzten JSON-Exports (ISO-Zeitstempel)
const BEFORE_RESTORE_KEY = 'buecher-tracker.v2.vorWiederherstellung'; // Stand vor "Backup wiederherstellen"
const STATUSES = Model.STATUSES;

/* ---------- Zustand der App ---------- */
let loadFailed = false;      // true, wenn gespeicherte Daten unlesbar waren
let state = loadState();     // { works, editions, entries, settings }, siehe model.js
let activeView = 'open';     // 'open' (Leseliste), 'archive' oder 'all', siehe List.VIEWS
let activeFilter = 'all';    // 'all' oder ein Status-Schlüssel
let activeFormat = 'all';    // Schlüssel aus List.FORMAT_FILTERS
let searchTerm = '';
let activeGenre = '';        // '' oder ein Genre/Tag
let minScore = null;         // null oder Mindestscore
let activeFolder = null;     // aus dem Album gewählte Mappe { key, title, ids } oder null
let statPeriod = 'month';    // Zeitraum der Statistik: 'week' | 'month' | 'year'
let editingId = null;        // ID des Eintrags im Bearbeiten-Dialog (null = neues Buch)
let formRating = 0;          // Sterne im Formular (0 = keine): Priorität bzw. Bewertung nach dem Lesen
let progressId = null;
let formProvenance = {};     // im Formular übernommene Vorschläge: 'work.title' -> { source, at, value }
let pendingCover = null;     // neues Cover im Formular: { blob, source, at } oder 'remove'
let enrichedInDialog = false; // wurde im offenen Formular schon gesucht?
let enrichRun = 0;           // Zähler, damit veraltete Suchergebnisse ignoriert werden
let enrichResult = null;     // letztes Suchergebnis (Ausgaben, Fehler …)
let enrichRows = [];         // Feldzeilen der gewählten Ausgabe
let enrichEdition = null;    // gewählte Ausgabe
const coverBlobs = new Map(); // Cover-URL der Quelle -> heruntergeladenes Bild (Promise)       // ID des Eintrags im Fortschritt-Dialog
let lastDeleted = null;      // für "Rückgängig" nach dem Löschen
let toastTimer = null;

/* ---------- Elemente aus dem HTML ---------- */
const $ = (id) => document.getElementById(id);

/** Neues Element mit Klasse und Text (Text immer per textContent). */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const els = {
  list: $('bookList'),
  empty: $('emptyState'),
  search: $('search'),
  views: $('views'),
  filters: $('filters'),
  formatFilters: $('formatFilters'),
  sort: $('sortSelect'),
  genre: $('genreSelect'),
  minScore: $('minScoreSelect'),
  criteria: $('criteriaFields'),
  scorePreview: $('scorePreview'),
  settingsDialog: $('settingsDialog'),
  settingsForm: $('settingsForm'),
  weightFields: $('weightFields'),
  startDate: $('fStartDate'),
  endDate: $('fEndDate'),
  progressDialog: $('progressDialog'),
  progressForm: $('progressForm'),
  progressBook: $('progressBook'),
  pUnit: $('pUnit'),
  pValue: $('pValue'),
  pValueLabel: $('pValueLabel'),
  pChapterCountField: $('pChapterCountField'),
  pChapterCount: $('pChapterCount'),
  pDate: $('pDate'),
  pPreview: $('pPreview'),
  progressLog: $('progressLog'),
  progressError: $('progressError'),
  formNote: $('formNote'),
  coverPreview: $('coverPreview'),
  coverFile: $('coverFile'),
  coverRemoveBtn: $('coverRemoveBtn'),
  coverHint: $('coverHint'),
  enrichDialog: $('enrichDialog'),
  enrichStatus: $('enrichStatus'),
  enrichErrors: $('enrichErrors'),
  enrichSpecial: $('enrichSpecial'),
  editionList: $('editionList'),
  fieldView: $('fieldView'),
  editionSummary: $('editionSummary'),
  fieldTable: $('fieldTable'),
  enrichAllBtn: $('enrichAllBtn'),
  enrichApplyBtn: $('enrichApplyBtn'),
  dialog: $('bookDialog'),
  form: $('bookForm'),
  dialogTitle: $('dialogTitle'),
  isbn: $('fIsbn'),
  isbnHint: $('fIsbnHint'),
  title: $('fTitle'),
  author: $('fAuthor'),
  status: $('fStatus'),
  ownership: $('fOwnership'),
  currentFormatField: $('currentFormatField'),
  currentFormat: $('fCurrentFormat'),
  notes: $('fNotes'),
  tags: $('fTags'),
  stars: $('starInput'),
  ratingLabel: $('ratingLabel'),
  secPrint: $('secPrint'),
  secPrintTitle: $('secPrintTitle'),
  secEbook: $('secEbook'),
  secSpecial: $('secSpecial'),
  error: $('formError'),
  toast: $('toast'),
  toastText: $('toastText'),
  toastUndo: $('toastUndo'),
};

/* ====================================================================
   Speichern & Laden (localStorage)
   ==================================================================== */

/**
 * Liest den Zustand aus dem localStorage. Gibt es nur Daten der alten Version (v1),
 * werden sie einmalig umgewandelt; die alten Daten bleiben als Sicherung liegen.
 * Bei Fehlern: leerer Zustand (die gespeicherten Daten werden dabei nicht überschrieben).
 */
function loadState() {
  try {
    return Model.loadFromStorage(localStorage, Isbn.parse).state;
  } catch (err) {
    console.error('Konnte Bücher nicht laden:', err);
    loadFailed = true;
    return Model.emptyState();
  }
}

/** Schreibt den Zustand in den localStorage. */
function saveState() {
  if (loadFailed) {
    // Nicht über unlesbare, aber evtl. rettbare Daten schreiben
    alert('Die gespeicherten Daten konnten nicht gelesen werden. ' +
          'Änderungen werden deshalb nicht gespeichert, um nichts zu überschreiben.');
    return;
  }
  List.normalizeQueue(state.entries); // Warteschlange "Als Nächstes" lückenlos halten
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // z. B. privater Modus in manchen Browsern oder Speicher voll
    console.error('Konnte Bücher nicht speichern:', err);
    alert('Achtung: Die Daten konnten nicht gespeichert werden. ' +
          'Ist der Browser im privaten Modus?');
  }
}

/* ====================================================================
   Formularfelder für Werk, Ausgaben und Besonderheiten
   Jede Zeile: [Feldname, Beschriftung, Typ, Zusatz]. Typen:
     text, number, textarea, date, list (Liste mit Trennzeichen), suggest (Text mit Vorschlägen)
   ==================================================================== */

const WORK_FIELDS = [
  ['subtitle', 'Untertitel', 'text'],
  ['originalTitle', 'Originaltitel', 'text'],
  ['originalLanguage', 'Originalsprache', 'text'],
  ['year', 'Erscheinungsjahr des Werks', 'number'],
  ['series', 'Reihe', 'text'],
  ['seriesNumber', 'Band', 'text'],
  ['genres', 'Genres/Themen (mit Komma trennen)', 'list', ','],
  ['description', 'Beschreibung/Klappentext', 'textarea'],
];

const EDITION_COMMON = [
  ['publisher', 'Verlag', 'text'],
  ['year', 'Erscheinungsjahr der Ausgabe', 'number'],
  ['printing', 'Auflage', 'text'],
  ['pages', 'Seitenzahl', 'number'],
  ['language', 'Sprache der Ausgabe', 'text'],
  ['translators', 'Übersetzer:in (mehrere mit ; trennen)', 'list', ';'],
  ['editors', 'Herausgeber:in', 'list', ';'],
  ['illustrators', 'Illustrator:in', 'list', ';'],
  ['forewordBy', 'Vor-/Nachwort von', 'text'],
];

const PRINT_FIELDS = [
  ['binding', 'Einband', 'suggest', ['Hardcover', 'Taschenbuch', 'Klappenbroschur', 'Paperback', 'Leinen', 'Broschur']],
  ...EDITION_COMMON,
];

const EBOOK_FIELDS = [
  ['isbn', 'ISBN des E-Books', 'isbn'],
  ['ebookFormat', 'Dateiformat', 'suggest', ['EPUB', 'PDF', 'Kindle (AZW/KFX)', 'MOBI']],
  ['ebookPlatform', 'Speicherort/Plattform', 'suggest', ['Kindle', 'Tolino', 'Kobo', 'Apple Books', 'Google Play Books', 'Onleihe', 'Calibre']],
  ...EDITION_COMMON,
];

const SPECIAL_KINDS = {
  erstausgabe: 'Erstausgabe',
  sonderausgabe: 'Sonderausgabe',
  limitiert: 'limitiert',
  nummeriert: 'nummeriert',
  signiert: 'signiert',
  reprint: 'Reprint',
  antiquariat: 'Antiquariat',
};

const SPECIAL_FIELDS = [
  ['kinds', 'Art der Besonderheit', 'checks', SPECIAL_KINDS],
  ['number', 'Auflagen-/Exemplarnummer', 'text'],
  ['publisherSeries', 'Edition/Reihe des Verlags (z. B. Schmuckausgabe)', 'text'],
  ['condition', 'Zustand', 'suggest', ['wie neu', 'sehr gut', 'gut', 'mit Gebrauchsspuren', 'beschädigt']],
  ['acquiredFrom', 'Erworben bei', 'text'],
  ['acquiredAt', 'Erworben am', 'date'],
  ['notes', 'Besonderheiten (Widmung, Lesebändchen, Schuber, Farbschnitt …)', 'textarea'],
];

/** Erzeugt die Eingabefelder eines Abschnitts. IDs: `${prefix}-${feld}`. */
function buildFields(container, prefix, specs) {
  for (const [key, label, type, extra] of specs) {
    const id = `${prefix}-${key}`;
    const wrap = document.createElement('div');
    wrap.className = 'field';
    if (type === 'checks') {
      const legend = el('span', 'checks-label', label);
      const box = document.createElement('div');
      box.className = 'checks';
      box.id = id;
      for (const [value, text] of Object.entries(extra)) {
        const l = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = value;
        l.append(cb, text);
        box.appendChild(l);
      }
      wrap.append(legend, box);
      container.appendChild(wrap);
      continue;
    }
    const lab = document.createElement('label');
    lab.htmlFor = id;
    lab.textContent = label;
    let input;
    if (type === 'textarea') {
      input = document.createElement('textarea');
    } else {
      input = document.createElement('input');
      input.type = type === 'number' ? 'number' : type === 'date' ? 'date' : 'text';
      if (type === 'number') input.inputMode = 'numeric';
      if (type === 'isbn') input.inputMode = 'numeric';
      input.autocomplete = 'off';
      if (type === 'suggest') {
        const dl = document.createElement('datalist');
        dl.id = `${id}-list`;
        for (const v of extra) {
          const o = document.createElement('option');
          o.value = v;
          dl.appendChild(o);
        }
        input.setAttribute('list', dl.id);
        wrap.appendChild(dl);
      }
    }
    input.id = id;
    wrap.prepend(lab);
    wrap.appendChild(input);
    if (type === 'isbn') {
      const hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.id = `${id}-hint`;
      wrap.appendChild(hint);
      input.addEventListener('blur', () => showIsbnHint(input, hint));
    }
    container.appendChild(wrap);
  }
}

/** Wert eines Datenfelds ins Formular schreiben. */
function fillFields(prefix, specs, obj) {
  for (const [key, , type, extra] of specs) {
    const el = $(`${prefix}-${key}`);
    if (type === 'checks') {
      const values = (obj && obj[key]) || [];
      el.querySelectorAll('input').forEach((cb) => { cb.checked = values.includes(cb.value); });
    } else if (type === 'isbn') {
      el.value = obj ? (obj.isbn13 || obj.isbn10 || '') : '';
      showIsbnHint(el, $(`${el.id}-hint`));
    } else if (type === 'list') {
      el.value = obj && obj[key] ? obj[key].join(extra === ';' ? '; ' : ', ') : '';
    } else {
      const v = obj ? obj[key] : null;
      el.value = v == null ? '' : v;
    }
  }
}

/** Werte eines Abschnitts aus dem Formular lesen (ISBN getrennt, siehe readIsbn). */
function readFields(prefix, specs) {
  const out = {};
  for (const [key, , type, extra] of specs) {
    const el = $(`${prefix}-${key}`);
    if (type === 'checks') {
      out[key] = [...el.querySelectorAll('input:checked')].map((cb) => cb.value);
    } else if (type === 'isbn') {
      continue;
    } else if (type === 'list') {
      out[key] = el.value.split(extra).map((s) => s.trim()).filter(Boolean);
    } else if (type === 'number') {
      const n = parseInt(el.value, 10);
      out[key] = Number.isFinite(n) && n > 0 ? n : null;
    } else if (type === 'date') {
      out[key] = el.value || null;
    } else {
      out[key] = el.value.trim();
    }
  }
  return out;
}

/** Hat ein gelesener Abschnitt überhaupt Inhalt? */
function hasContent(values) {
  return Object.values(values).some((v) => (Array.isArray(v) ? v.length : v != null && v !== ''));
}

/**
 * Übernimmt Werte in eine Entität. Nur tatsächlich geänderte Felder werden gesetzt und
 * mit ihrer Herkunft vermerkt: 'manual', oder die Quelle eines im Formular übernommenen
 * Vorschlags, solange der Wert danach nicht von Hand geändert wurde.
 */
function assignManual(entity, values, at, scope) {
  for (const [key, value] of Object.entries(values)) {
    if (JSON.stringify(entity[key]) === JSON.stringify(value)) continue;
    entity[key] = value;
    const prov = scope && formProvenance[`${scope}.${key}`];
    if (prov && Enrich.sameValue(prov.value, value)) Model.setSource(entity, key, prov.source, prov.at);
    else Model.setSource(entity, key, 'manual', at);
  }
}

/** Zeigt unter einem ISBN-Feld die erkannte ISBN-10/-13 oder einen Fehler. */
function showIsbnHint(input, hint) {
  const parsed = Isbn.parse(input.value);
  hint.classList.toggle('bad', !parsed.valid);
  if (!parsed.valid) hint.textContent = parsed.error;
  else if (parsed.isbn13) {
    hint.textContent = 'ISBN-13: ' + parsed.isbn13 + (parsed.isbn10 ? ' · ISBN-10: ' + parsed.isbn10 : '');
  } else hint.textContent = '';
  return parsed;
}

buildFields($('workFields'), 'w', WORK_FIELDS);
buildFields($('printFields'), 'p', PRINT_FIELDS);
buildFields($('ebookFields'), 'e', EBOOK_FIELDS);
buildFields($('specialFields'), 's', SPECIAL_FIELDS);

/* ====================================================================
   Daten ändern: hinzufügen, bearbeiten, löschen
   Ein "Buch" in der Liste ist ein Eintrag (entry) mit seinem Werk (work)
   und seinen Ausgaben (editions) – siehe js/model.js.
   ==================================================================== */

/** Eintrag mit Werk und Ausgaben als Objekt für Anzeige, Filter und Suche. */
function bookView(entry) {
  const { work, editions } = Model.resolve(state, entry);
  return {
    id: entry.id,
    entry,
    work,
    editions,
    title: work.title,
    author: work.authors.join(', '),
    status: entry.status,
    // Sterne: bei Gelesen/Abgebrochen die Bewertung nach dem Lesen, sonst die Priorität
    rating: (isRatingAfterReading(entry.status) ? entry.finalRating : entry.priority) || 0,
  };
}

function allBooks() {
  return state.entries.map(bookView);
}

/** Sind die Sterne für diesen Status eine Bewertung nach dem Lesen (statt Priorität)? */
function isRatingAfterReading(status) {
  return status === 'read' || status === 'dropped';
}

/** Score eines Buchs mit den eingestellten Gewichten (null ohne Angaben). */
function scoreOf(book) {
  return Score.compute(book.entry, state.settings.weights);
}

/** Score als deutscher Text, z. B. "3,8". */
function formatScore(score) {
  return score == null ? '' : score.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Die Ausgabe eines bestimmten Formats zu einem Eintrag (zuerst die eigenen, dann die des Werks). */
function editionFor(entry, format) {
  const own = entry.editionIds
    .map((id) => state.editions.find((e) => e.id === id))
    .find((e) => e && e.format === format);
  return own || state.editions.find((e) => e.workId === entry.workId && e.format === format) || null;
}

/** Format, in dem gerade gelesen wird: bei "beides" die Angabe, sonst das Besitzformat. */
function readingFormat(entry) {
  if (entry.ownership === 'both') return entry.currentFormat || 'print';
  return entry.ownership === 'ebook' ? 'ebook' : 'print';
}

/** Seitenzahl der Ausgabe, in der gerade gelesen wird (sonst irgendeiner bekannten Ausgabe). */
function totalPagesOf(entry) {
  const ed = editionFor(entry, readingFormat(entry));
  if (ed && ed.pages) return ed.pages;
  const any = entry.editionIds.map((id) => state.editions.find((e) => e.id === id)).find((e) => e && e.pages);
  return any ? any.pages : null;
}

/** Welche Ausgabe-Formate zeigt das Formular bei diesem Besitzformat? */
function formatsFor(ownership) {
  if (ownership === 'ebook') return ['ebook'];
  if (ownership === 'both') return ['print', 'ebook'];
  return ['print']; // Print, noch nicht besessen oder unbekannt: eine (gewünschte) Ausgabe
}

/** Hauptausgabe: an ihr hängen die ISBN oben im Formular und die Besonderheiten. */
function primaryFormat(ownership) {
  return ownership === 'ebook' ? 'ebook' : 'print';
}

/** Liest das ganze Formular in ein Datenobjekt. */
function readForm() {
  const ownership = els.ownership.value || null;
  return {
    isbn: Isbn.parse(els.isbn.value),
    ebookIsbn: Isbn.parse($('e-isbn').value),
    title: els.title.value.trim(),
    authors: els.author.value.split(';').map((a) => a.trim()).filter(Boolean),
    status: els.status.value,
    ownership,
    currentFormat: ownership === 'both' ? (els.currentFormat.value || null) : null,
    rating: formRating || null,
    criteria: readCriteria(),
    startDate: els.startDate.value || null,
    endDate: els.endDate.value || null,
    notes: els.notes.value.trim(),
    tags: Model.splitList(els.tags.value),
    work: readFields('w', WORK_FIELDS),
    print: readFields('p', PRINT_FIELDS),
    ebook: readFields('e', EBOOK_FIELDS),
    special: readFields('s', SPECIAL_FIELDS),
  };
}

/** Schreibt die Formularwerte in Werk, Ausgaben und Eintrag. */
function applyForm(entry, data) {
  const at = new Date().toISOString();
  const work = Model.resolve(state, entry).work;

  assignManual(work, Object.assign({ title: data.title, authors: data.authors }, data.work), at, 'work');
  assignManual(entry, {
    status: data.status,
    ownership: data.ownership,
    currentFormat: data.currentFormat,
    notes: data.notes,
    tags: data.tags,
  }, at);
  if (isRatingAfterReading(data.status)) entry.finalRating = data.rating;
  else entry.priority = data.rating;
  entry.criteria = Object.assign({}, entry.criteria, data.criteria);
  entry.progress.startDate = data.startDate;
  entry.progress.endDate = data.endDate;

  // Ausgaben: je gezeigtem Format anlegen/aktualisieren, sobald etwas eingetragen ist
  const primary = primaryFormat(data.ownership);
  const editionIds = [];
  for (const format of formatsFor(data.ownership)) {
    const parsed = format === primary ? data.isbn : data.ebookIsbn;
    const values = Object.assign({}, data[format], { isbn10: parsed.isbn10, isbn13: parsed.isbn13 });
    const hasSpecial = format === primary && hasContent(data.special);
    const hasCover = format === primary && pendingCover && pendingCover !== 'remove';
    let edition = editionFor(entry, format);
    if (!edition && !hasContent(values) && !hasSpecial && !hasCover) continue;
    if (format === primary) values.special = data.special;
    if (!edition) {
      edition = Model.createEdition({ workId: work.id, format });
      state.editions.push(edition);
    }
    if (values.special) values.special = Object.assign({}, edition.special, values.special);
    assignManual(edition, values, at, format === primary ? 'edition' : null);
    if (format === primary) applyCover(work, edition, at);
    editionIds.push(edition.id);
  }
  // Ausgaben eines nicht mehr gewählten Formats bleiben beim Werk gespeichert,
  // gehören aber nicht mehr zu "meinen" Ausgaben.
  entry.editionIds = editionIds;

  // Gelesen: Fortschritt auf 100 %, Enddatum vorbelegt (das Datum im Formular hat Vorrang)
  if (data.status === 'read') Progress.markRead(entry.progress, totalPagesOf(entry), data.endDate);
}

/**
 * Neues oder entferntes Cover aus dem Formular übernehmen: Bild in IndexedDB,
 * Verweis an der Ausgabe (und am Werk, falls dieses noch keins hat).
 */
function applyCover(work, edition, at) {
  if (!pendingCover) return;
  if (pendingCover === 'remove') {
    if (work.coverId === edition.coverId) work.coverId = null;
    edition.coverId = null;
    Model.setSource(edition, 'coverId', 'manual', at);
    return;
  }
  const id = Model.newId();
  const { blob, source } = pendingCover;
  edition.coverId = id;
  Model.setSource(edition, 'coverId', source, pendingCover.at || at);
  if (!work.coverId) work.coverId = id;
  Covers.put(id, blob).then(render).catch((err) => {
    console.error('Cover konnte nicht gespeichert werden:', err);
    showToast('Das Cover konnte nicht gespeichert werden.');
  });
}

/** Cover-ID eines Buchs: die der Hauptausgabe, sonst die des Werks. */
function coverIdOf(entry) {
  const ed = editionFor(entry, primaryFormat(entry.ownership));
  return (ed && ed.coverId) || Model.resolve(state, entry).work.coverId || null;
}

/** Legt ein neues Buch (Werk + Eintrag) an. */
function addBook(data) {
  const work = Model.createWork();
  const entry = Model.createEntry({ workId: work.id });
  state.works.push(work);
  state.entries.unshift(entry);
  applyForm(entry, data);
  saveState();
}

/** Übernimmt geänderte Formularwerte in ein bestehendes Buch. */
function updateBook(id, data) {
  const entry = state.entries.find((e) => e.id === id);
  if (!entry) return;
  applyForm(entry, data);
  saveState();
}

/** Löscht ein Buch (Eintrag, Werk, Ausgaben) und merkt es sich kurz für "Rückgängig". */
function deleteBook(id) {
  const index = state.entries.findIndex((e) => e.id === id);
  if (index === -1) return;
  const entry = state.entries[index];
  const work = Model.resolve(state, entry).work;
  const editions = state.editions.filter((ed) => ed.workId === work.id);
  lastDeleted = { entry, index, work, editions };
  state.entries.splice(index, 1);
  // Werk und Ausgaben nur entfernen, wenn kein anderer Eintrag sie nutzt
  if (!state.entries.some((e) => e.workId === work.id)) {
    state.works = state.works.filter((w) => w.id !== work.id);
    state.editions = state.editions.filter((ed) => ed.workId !== work.id);
  }
  saveState();
  render();
  showToast(`„${work.title}" gelöscht`, undoDelete);
}

/** Stellt das zuletzt gelöschte Buch an seiner alten Position wieder her. */
function undoDelete() {
  if (!lastDeleted) return;
  const { entry, index, work, editions } = lastDeleted;
  if (!state.works.some((w) => w.id === work.id)) state.works.push(work);
  for (const ed of editions) {
    if (!state.editions.some((x) => x.id === ed.id)) state.editions.push(ed);
  }
  state.entries.splice(index, 0, entry);
  lastDeleted = null;
  saveState();
  hideToast();
  render();
}
