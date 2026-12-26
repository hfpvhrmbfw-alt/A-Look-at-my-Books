/*
  Oberfläche, Teil 6 von 7: Toast, Klicks und Eingaben, Zitate, Suche und Filter.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ====================================================================
   Kurze Meldung (Toast)
   ==================================================================== */

/**
 * Kurze Meldung; mit `undo` (Funktion) erscheint "Rückgängig".
 * `title` (Buchtitel) steht fett davor und wird gekürzt, wenn der Platz nicht reicht.
 */
function showToast(text, undo = null, title = '') {
  els.toastText.replaceChildren();
  if (title) els.toastText.append(el('span', 'toast-title', title), ' ');
  els.toastText.append(el('span', 'toast-msg', text));
  undoAction = typeof undo === 'function' ? undo : null;
  els.toastUndo.hidden = !undoAction;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}

function hideToast() {
  els.toast.hidden = true;
  lastDeleted = null;
  undoAction = null;
}
let undoAction = null;

/* ====================================================================
   Ereignisse (Klicks, Eingaben)
   ==================================================================== */

$('addBtn').addEventListener('click', () => openDialog());
$('cancelBtn').addEventListener('click', closeDialog);
$('closeBookBtn').addEventListener('click', closeDialog);

/** Notizfeld wächst mit dem Text (startet einzeilig). */
function growNotes() {
  els.notes.style.height = 'auto';
  if (els.notes.scrollHeight) els.notes.style.height = els.notes.scrollHeight + 2 + 'px';
}
els.notes.addEventListener('input', growNotes);
$('secMore').addEventListener('toggle', growNotes);
els.form.addEventListener('submit', submitForm);
els.status.addEventListener('change', () => {
  paintRatingLabel();
  paintScorePreview();
  // Datum vorbelegen (überschreibbar): Beginn bei "Lese gerade", Ende bei "Gelesen"
  if (els.status.value === 'reading' && !els.startDate.value) els.startDate.value = Progress.today();
  if (els.status.value === 'read' && !els.endDate.value) els.endDate.value = Progress.today();
  paintStatusChips();
  paintDates();
});
els.ownership.addEventListener('change', paintOwnership);
els.isbn.addEventListener('blur', () => {
  if (looksLikeIsbn(els.isbn.value)) showIsbnHint(els.isbn, els.isbnHint);
  else els.isbnHint.textContent = '';
});
// Eingabetaste im oberen Feld sucht, statt das Formular abzuschicken
els.isbn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); startEnrichment(); }
});
els.toastUndo.addEventListener('click', () => { if (undoAction) undoAction(); });

// Klick auf den abgedunkelten Hintergrund schließt den Dialog
els.dialog.addEventListener('click', (e) => {
  if (e.target === els.dialog) closeDialog();
});

// Sterne: Klick setzt die Bewertung, erneuter Klick auf denselben Stern entfernt sie
els.stars.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const value = Number(btn.dataset.value);
  formRating = formRating === value ? 0 : value;
  paintStars();
  paintScorePreview();
});

// Suche: Liste bei jeder Eingabe aktualisieren
els.search.addEventListener('input', () => {
  searchTerm = els.search.value;
  render();
});

// Ansicht wechseln (Leseliste / Archiv / Alle); der Statusfilter beginnt dann wieder bei "Alle"
els.views.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  activeView = tab.dataset.view;
  activeFilter = 'all';
  render();
  staggerList();
});

/** Bücher heben sich nach einem Ansichtswechsel nacheinander an (Porto .m-stagger), danach ist Ruhe. */
let staggerTimer = null;
function staggerList() {
  clearTimeout(staggerTimer);
  Porto.replay(els.list, 'm-stagger');
  staggerTimer = setTimeout(() => els.list.classList.remove('m-stagger'), 1200);
}

// Status-Chips (ein Listener für alle Chips)
els.filters.addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  activeFilter = c.dataset.filter;
  render();
});

// Format-Chips
els.formatFilters.addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  activeFormat = c.dataset.format;
  render();
});

// Sortierung (wird gespeichert), Genre und Mindestscore
els.sort.addEventListener('change', () => {
  state.settings.sort = els.sort.value;
  saveState();
  render();
});
els.genre.addEventListener('change', () => {
  activeGenre = els.genre.value;
  render();
});
els.minScore.addEventListener('change', () => {
  minScore = els.minScore.value ? Number(els.minScore.value) : null;
  render();
});

// Beim Drehen oder Ändern der Fensterbreite zwischen Zeilen und Karten wechseln
/** Führt eine Aktion für ein Buch aus (Regal oder Detailseite). */
function runBookAction(action, id, delta) {
  if (action === 'back') { goBack(); return; }
  const book = allBooks().find((b) => b.id === id);
  if (!book) return;
  if (action === 'open') go(`#buch/${encodeURIComponent(id)}`);
  if (action === 'edit') openDialog(book);
  if (action === 'progress') openProgress(book);
  if (action === 'stamp') stampAsRead(book);
  if (action === 'reread') rereadBook(book);
  if (action === 'quote-add') openQuote(book);
  if (action === 'quote-delete') deleteQuote(book, delta);
  if (action === 'loan-add') openLoan(book);
  if (action === 'loan-return') returnLoan(book);
  if (action === 'move') {
    if (List.moveInQueue(state.entries, id, Number(delta))) {
      saveState();
      render();
      // Fokus auf dem Knopf am neuen Platz halten (bequem für mehrfaches Verschieben)
      const btn = $('viewDetail').querySelector(`[data-delta="${delta}"]:not([disabled])`);
      if (btn) btn.focus();
    }
  }
  if (action === 'delete') {
    if (confirm(`„${book.title}" wirklich löschen?`)) deleteBook(id);
  }
}

/** "Nochmal lesen": bisherigen Durchgang ablegen, neu beginnen (mit Rückgängig). */
function rereadBook(book) {
  const entry = book.entry;
  const before = JSON.parse(JSON.stringify(entry));
  if (!Model.startReread(entry, Progress.today())) return;
  Model.setSource(entry, 'status', 'manual');
  saveState();
  render();
  showToast('neu begonnen', () => {
    const i = state.entries.findIndex((e) => e.id === before.id);
    if (i !== -1) state.entries[i] = before;
    saveState();
    hideToast();
    render();
  }, book.title);
}

/** "Als gelesen stempeln": Status Gelesen, 100 %, Enddatum heute; der Stempel schlägt auf. */
function stampAsRead(book) {
  const entry = book.entry;
  entry.status = 'read';
  Model.setSource(entry, 'status', 'manual');
  Progress.markRead(entry.progress, totalPagesOf(entry), Progress.today());
  saveState();
  render();
  showToast('gestempelt', null, book.title);
}

// Regal: Antippen einer Marke oder der Abrisskarte öffnet die Detailseite, Knöpfe führen ihre Aktion aus
els.list.addEventListener('submit', (e) => {
  const form = e.target.closest('.quick-progress');
  if (!form) return;
  e.preventDefault();
  quickProgress(form);
});
els.list.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (btn) { runBookAction(btn.dataset.action, btn.dataset.id); return; }
  if (e.target.closest('.quick-progress')) return; // Tippen ins Eingabefeld öffnet nicht die Detailseite
  const target = e.target.closest('[data-open]');
  if (target) runBookAction('open', target.dataset.open);
});

// Detailseite: alle Knöpfe über data-action
$('viewDetail').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (btn && !btn.disabled) runBookAction(btn.dataset.action, $('viewDetail').dataset.id, btn.dataset.delta || btn.dataset.quote);
});

/* ---------- Verliehen (Detailseite), Regeln in js/model.js ---------- */
let loanId = null; // Eintrag im Verleihen-Dialog
function openLoan(book) {
  loanId = book.id;
  $('loanBook').textContent = book.title;
  $('loanTo').value = '';
  $('loanSince').value = Progress.today();
  $('loanError').textContent = '';
  $('borrowerList').replaceChildren(...Model.borrowers(state).map((n) => { const o = document.createElement('option'); o.value = n; return o; }));
  $('loanDialog').showModal();
  $('loanTo').focus();
}
$('loanForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const entry = state.entries.find((x) => x.id === loanId);
  if (!entry) return;
  if (!Model.lend(entry, { to: $('loanTo').value, since: $('loanSince').value || null })) {
    $('loanError').textContent = 'Bitte eintragen, an wen.';
    $('loanTo').focus();
    return;
  }
  saveState();
  $('loanDialog').close();
  render();
  showToast(`An ${entry.loan.to} verliehen`);
});
$('loanCancelBtn').addEventListener('click', () => $('loanDialog').close());
$('loanDialog').addEventListener('click', (e) => { if (e.target === $('loanDialog')) $('loanDialog').close(); });
function returnLoan(book) {
  const before = JSON.parse(JSON.stringify({ loan: book.entry.loan, pastLoans: book.entry.pastLoans }));
  const done = Model.giveBack(book.entry, Progress.today());
  if (!done) return;
  saveState();
  render();
  showToast(`Von ${done.to} zurück`, () => {
    const entry = state.entries.find((x) => x.id === book.id);
    if (entry) Object.assign(entry, before);
    saveState();
    render();
  });
}

/* ---------- Zitate (Detailseite) ---------- */
let quoteId = null; // Eintrag im Zitat-Dialog
function openQuote(book) {
  quoteId = book.id;
  $('quoteBook').textContent = book.title;
  $('qText').value = '';
  $('qPage').value = book.entry.progress.page != null ? String(book.entry.progress.page) : '';
  $('quoteError').textContent = '';
  $('quoteDialog').showModal();
  $('qText').focus();
}
$('quoteForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const entry = state.entries.find((x) => x.id === quoteId);
  if (!entry) return;
  if (!Model.addQuote(entry, { text: $('qText').value, page: $('qPage').value }, new Date().toISOString())) {
    $('quoteError').textContent = 'Bitte ein Zitat eintragen.';
    $('qText').focus();
    return;
  }
  saveState();
  $('quoteDialog').close();
  render();
});
$('quoteCancelBtn').addEventListener('click', () => $('quoteDialog').close());
$('quoteDialog').addEventListener('click', (e) => { if (e.target === $('quoteDialog')) $('quoteDialog').close(); });
function deleteQuote(book, id) {
  const removed = Model.removeQuote(book.entry, id);
  if (!removed) return;
  saveState();
  render();
  showToast('Zitat gelöscht', () => {
    const entry = state.entries.find((x) => x.id === book.id);
    if (entry) entry.quotes.splice(removed.index, 0, removed.quote);
    saveState();
    hideToast();
    render();
  });
}

// Leiste unten: Bereiche
$('pillbar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) go(`#${b.dataset.go}`);
});

// Album: erstes Antippen klappt die Mappe auf, das zweite zeigt ihre Bücher im Regal
$('folders').addEventListener('click', (e) => {
  const btn = e.target.closest('.folder');
  if (!btn) return;
  if (btn.classList.contains('open')) {
    const f = albumFolders.find((x) => x.key === btn.dataset.folder);
    if (f) showFolderInRegal(f);
    return;
  }
  $('folders').querySelectorAll('.folder.open').forEach((o) => { o.classList.remove('open'); o.setAttribute('aria-expanded', 'false'); });
  btn.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
});
$('folderClear').addEventListener('click', () => {
  activeFolder = null;
  render();
});

// Statistik: Zeitraum umschalten, Striche berühren zeigt ihren Wert
$('periodSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-period]');
  if (!b || b.dataset.period === statPeriod) return;
  statPeriod = b.dataset.period;
  renderStats();
});
function barAt(e) {
  const node = document.elementFromPoint(e.clientX, e.clientY);
  return node && node.closest && node.closest('#bars i');
}
$('statProgressBtn').addEventListener('click', (e) => runBookAction('progress', e.currentTarget.dataset.id));
$('bars').addEventListener('pointerdown', (e) => { const n = barAt(e); if (n) showBarTip(Number(n.dataset.k)); });
$('bars').addEventListener('pointermove', (e) => { const n = barAt(e); if (n) showBarTip(Number(n.dataset.k)); });

/* ---------- Suche und Filter (Lupe im Kopf) ---------- */
function setToolbarOpen(open) {
  $('toolbar').hidden = !open;
  $('searchBtn').setAttribute('aria-expanded', String(open));
}
$('searchBtn').addEventListener('click', () => {
  const open = $('toolbar').hidden;
  // Zuklappen nur, wenn nichts gesucht oder gefiltert wird (sonst wären Bücher "verschwunden")
  if (!open && (searchTerm || filterActiveCount())) { els.search.focus(); return; }
  setToolbarOpen(open);
  if (open) els.search.focus();
});

/* ---------- Filter ein-/ausklappen ---------- */
$('filterToggle').addEventListener('click', () => {
  const toolbar = $('filterToggle').closest('.toolbar');
  const open = toolbar.classList.toggle('filters-open');
  $('filterToggle').setAttribute('aria-expanded', String(open));
});

// Änderungen aus einem anderen Tab übernehmen (gleicher Browser)
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) {
    state = loadState();
    render();
  }
});
