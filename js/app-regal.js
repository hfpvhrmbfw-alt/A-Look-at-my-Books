/*
  Oberfläche, Teil 2 von 7: Anzeige: Filter, Karte "Lese gerade", Briefmarken, Regal, Größenregler.
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ====================================================================
   Anzeige (Rendering)
   ==================================================================== */

/** Liefert die Bücher, die zu Ansicht, Filtern und Suche passen, sortiert. */
function visibleBooks() {
  const list = List.filterBooks(allBooks(), {
    view: activeView,
    status: activeFilter,
    format: activeFormat,
    genre: activeGenre,
    minScore,
    scoreOf,
    search: searchTerm,
  });
  const inFolder = activeFolder ? list.filter((b) => activeFolder.ids.includes(b.id)) : list;
  return List.sortBooks(inFolder, state.settings.sort, { scoreOf });
}

/** Bücher der Warteschlange "Als Nächstes" in ihrer manuellen Reihenfolge. */
function inQueueOrder(books) {
  return books.slice().sort((a, b) => (a.entry.queuePos || 0) - (b.entry.queuePos || 0));
}

/**
 * Teilt die Liste in Gruppen. In der Leseliste ohne Statusfilter:
 * "Lese gerade" oben, dann die Warteschlange, dann der Backlog.
 */
function groupedBooks(list) {
  if (activeFilter === 'next') return [{ title: null, books: inQueueOrder(list), queue: true }];
  if (activeView !== 'open' || activeFilter !== 'all') return [{ title: null, books: list }];
  return [
    { title: STATUSES.reading, books: list.filter((b) => b.status === 'reading') },
    { title: STATUSES.next, books: inQueueOrder(list.filter((b) => b.status === 'next')), queue: true },
    { title: STATUSES.backlog, books: list.filter((b) => b.status === 'backlog') },
  ].filter((g) => g.books.length);
}

/** Erzeugt einen Filter-Chip mit Anzahl. */
function chip(className, dataKey, key, label, count, pressed) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.dataset[dataKey] = key;
  btn.setAttribute('aria-pressed', String(pressed));
  btn.textContent = label;
  const n = document.createElement('span');
  n.className = 'n';
  n.textContent = count;
  btn.appendChild(n);
  return btn;
}

/** Wie viele Filter (Status, Format, Genre, Mindestscore) sind gesetzt? */
function filterActiveCount() {
  return [activeFilter !== 'all', activeFormat !== 'all', Boolean(activeGenre), minScore != null].filter(Boolean).length;
}

/** Baut Ansicht-Tabs, Status- und Format-Chips inkl. Anzahl. */
function renderFilters() {
  const books = allBooks();

  // Pillen-Umschalter (Porto): die Markierung <i> bleibt erhalten, damit sie zur neuen Ansicht gleitet
  let marker = els.views.querySelector('i');
  if (!marker) marker = el('i');
  els.views.replaceChildren(marker);
  const viewKeys = Object.keys(List.VIEWS);
  els.views.style.setProperty('--n', viewKeys.length);
  els.views.style.setProperty('--i', Math.max(0, viewKeys.indexOf(activeView)));
  for (const [key, view] of Object.entries(List.VIEWS)) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'tab';
    tab.setAttribute('role', 'tab');
    tab.dataset.view = key;
    tab.setAttribute('aria-selected', String(key === activeView));
    const count = books.filter((b) => view.statuses.includes(b.status)).length;
    tab.textContent = `${view.label} (${count})`;
    els.views.appendChild(tab);
  }

  // Status-Chips: nur die Status der aktuellen Ansicht; Zählung berücksichtigt das Format
  const statuses = List.VIEWS[activeView].statuses;
  const inFormat = List.filterBooks(books, { view: activeView, format: activeFormat });
  els.filters.innerHTML = '';
  els.filters.appendChild(chip('chip', 'filter', 'all', 'Alle', inFormat.length, activeFilter === 'all'));
  for (const key of statuses) {
    const count = inFormat.filter((b) => b.status === key).length;
    els.filters.appendChild(chip('chip', 'filter', key, STATUSES[key], count, activeFilter === key));
  }

  // Genre-Auswahl: alle vorkommenden Genres und Tags
  const genres = [...new Map(books.flatMap(List.genresOf).map((g) => [List.normalize(g), g])).values()]
    .sort((a, b) => a.localeCompare(b, 'de'));
  els.genre.innerHTML = '';
  fillSelect(els.genre, [['', 'alle'], ...genres.map((g) => [g, g])]);
  if (activeGenre && !genres.some((g) => List.normalize(g) === List.normalize(activeGenre))) activeGenre = '';
  els.genre.value = genres.find((g) => List.normalize(g) === List.normalize(activeGenre)) || '';
  els.sort.value = state.settings.sort;

  // Zahl der aktiven Filter am Filter-Knopf
  const active = filterActiveCount();
  $('filterCount').textContent = active;
  $('filterCount').hidden = active === 0;

  // Format-Chips: Zählung berücksichtigt Ansicht und Status
  els.formatFilters.innerHTML = '';
  for (const [key, f] of Object.entries(List.FORMAT_FILTERS)) {
    const count = List.filterBooks(books, { view: activeView, status: activeFilter, format: key }).length;
    // "Verliehen" nur zeigen, wenn überhaupt etwas verliehen ist (oder der Filter gerade an ist)
    if (key === 'lent' && !books.some((b) => b.entry.loan) && activeFormat !== 'lent') continue;
    els.formatFilters.appendChild(chip('chip chip-format', 'format', key, f.label, count, activeFormat === key));
  }
}

/** Sterne als Text, z. B. ★★★☆☆ (leere Sterne heller). */
function starsElement(rating, label) {
  const span = document.createElement('span');
  span.className = 'stars-display';
  span.setAttribute('aria-label', `${label}: ${rating} von 5`);
  span.title = label;
  span.textContent = '★'.repeat(rating);
  const off = document.createElement('span');
  off.className = 'off';
  off.textContent = '★'.repeat(5 - rating);
  span.appendChild(off);
  return span;
}

/** Kurzer Text zum Besitzformat, z. B. "Print + E-Book · liest als E-Book". */
function formatLabel(entry) {
  const o = entry.ownership;
  if (o === 'both') {
    const cur = entry.currentFormat ? ` · liest als ${entry.currentFormat === 'ebook' ? 'E-Book' : 'Print'}` : '';
    return 'Print + E-Book' + cur;
  }
  if (o === 'ebook') return 'E-Book';
  if (o === 'print') return 'Print';
  if (o === 'none') return 'nicht im Besitz';
  return 'Format offen';
}

/** Datum 'YYYY-MM-DD' als deutsches Datum. */
function formatDate(day) {
  return day ? new Date(day + 'T00:00:00').toLocaleDateString('de-DE') : '';
}

/**
 * Fortschrittsbalken mit Stand, "zuletzt gelesen" und Restdauer.
 * Nur bei "Lese gerade" oder wenn bei offenen/abgebrochenen Büchern schon ein Stand existiert.
 */
function progressElement(entry) {
  const p = entry.progress;
  const pages = totalPagesOf(entry);
  const pct = Progress.percentOf(p, pages);
  const hasStand = pct != null || p.page != null || p.chapter != null;
  if (entry.status === 'read') {
    if (!p.endDate) return null;
    return el('p', 'progress-text', `Gelesen ${p.startDate && p.startDate !== p.endDate ? `${formatDate(p.startDate)} – ` : 'am '}${formatDate(p.endDate)}`);
  }
  if (entry.status !== 'reading' && !hasStand) return null;

  const box = el('div', 'progress');
  const bar = el('div', 'progress-bar');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  if (pct != null) bar.setAttribute('aria-valuenow', String(Math.round(pct)));
  const fill = el('span');
  fill.style.width = `${pct || 0}%`;
  bar.appendChild(fill);
  box.appendChild(bar);

  const text = el('div', 'progress-text');
  text.appendChild(el('span', null, Progress.describe(p, pages) || 'noch kein Stand eingetragen'));
  const last = Progress.lastReadAt(p);
  if (last) text.appendChild(el('span', null, `zuletzt ${formatDate(last)}`));
  const days = entry.status === 'reading' ? Progress.estimateDaysLeft(p, pages) : null;
  if (days) text.appendChild(el('span', null, `noch ca. ${days} ${days === 1 ? 'Tag' : 'Tage'}`));
  box.appendChild(text);
  return box;
}

/* ---------- Cover als Briefmarke (Stil Porto) ---------- */

// Zuletzt gezeichneter Status je Buch und Ansicht: wechselt ein Buch auf Gelesen/Abgebrochen,
// schlägt der Poststempel beim nächsten Zeichnen dieser Ansicht einmal sichtbar auf.
const lastStatus = { regal: new Map(), detail: new Map(), album: new Map() };

/** Festes Motiv je Werk (aus der Id berechnet), damit es beim Neuzeichnen nicht wechselt. */
function motifFor(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Porto.motifs[h % Porto.motifs.length];
}

/** Ist das Buch abgeschlossen (bekommt einen Poststempel)? */
function isDone(status) {
  return status === 'read' || status === 'dropped';
}

/**
 * Briefmarke mit Zähnung: Cover der Ausgabe (aus IndexedDB) oder ein Porto-Motiv.
 * Gelesene und abgebrochene Bücher bekommen einen Poststempel mit dem Enddatum.
 * opts.tag: 'span' (Standard) oder 'button'; opts.big: großer Stempel mit Wellen;
 * opts.scope: 'regal' oder 'detail' (für das einmalige Aufschlagen des Stempels).
 */
function coverStamp(book, { tag = 'span', big = false, scope = 'regal', className = '', plain = false } = {}) {
  const { entry, work } = book;
  const stamp = el(tag, `stamp ${className}`.trim());
  if (tag === 'span') stamp.setAttribute('aria-hidden', 'true');
  // Motiv sofort zeigen, ein gespeichertes Cover ersetzt es, sobald es geladen ist.
  // Ist das Cover schon einmal geladen worden, kommt es gleich hinein (kein Flackern beim Neuzeichnen).
  const coverId = coverIdOf(entry);
  const ready = coverId && Covers.cached(coverId);
  if (ready) {
    const img = el('img', 'stamp-img');
    img.alt = '';
    img.src = ready;
    stamp.appendChild(img);
  } else {
    stamp.innerHTML = Porto.motif(motifFor(work.id));
  }
  if (coverId && !ready) {
    Covers.url(coverId).then((u) => {
      if (!u) return;
      const img = el('img', 'stamp-img');
      img.alt = '';
      img.src = u;
      stamp.querySelector('.stamp-img').replaceWith(img);
    });
  }
  if (plain) return stamp;
  if (entry.loan) stamp.appendChild(el('span', 'lent-tag', 'verliehen'));
  if (isDone(book.status)) {
    const end = entry.progress.endDate;
    const d = end ? new Date(end + 'T00:00:00') : null;
    stamp.insertAdjacentHTML('beforeend', Porto.postmark({
      top: book.status === 'read' ? 'GELESEN' : 'ABGEBROCHEN',
      bottom: big ? 'BÜCHERREGAL' : '',
      date: d ? d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : '',
      year: d ? String(d.getFullYear()) : '',
      waves: big,
    }));
    const before = lastStatus[scope].get(book.id);
    if (before && !isDone(before)) {
      // gerade abgeschlossen: Stempel erst nach dem Einfügen setzen, damit er aufschlägt
      requestAnimationFrame(() => requestAnimationFrame(() => stamp.classList.add('is-stamped')));
    } else {
      stamp.classList.add('is-stamped');
    }
  }
  lastStatus[scope].set(book.id, book.status);
  return stamp;
}

/** Zusatzangabe rechts unter der Marke: Platz und Score in der Leseliste, sonst die Seitenzahl. */
function stampInfo(book, inQueue) {
  const pages = totalPagesOf(book.entry);
  if (isDone(book.status)) return pages ? `${pages} S.` : '';
  const score = scoreOf(book);
  const parts = [];
  if (inQueue && book.entry.queuePos) parts.push(`Nº ${book.entry.queuePos}`);
  if (score != null) parts.push(formatScore(score));
  else if (pages) parts.push(`${pages} S.`);
  return parts.join(' · ');
}

/** Eine Marke im Regal: Knopf, der die Detailseite öffnet. */
function shelfItem(book, inQueue = false) {
  const li = el('li', 'shelf-item');
  li.dataset.id = book.id;
  const stamp = coverStamp(book, { tag: 'button', big: true, className: 'lift' });
  stamp.type = 'button';
  stamp.dataset.open = book.id;
  const lent = book.entry.loan ? `, verliehen an ${book.entry.loan.to}` : '';
  stamp.setAttribute('aria-label', `${book.title}${book.author ? ' von ' + book.author : ''}, ${STATUSES[book.status] || ''}${lent}. Details öffnen`);
  const cap = el('span', 'stamp-cap');
  cap.appendChild(el('span', 'stamp-title', book.title));
  const sub = el('span', 'stamp-sub');
  sub.appendChild(el('span', null, book.author));
  const info = stampInfo(book, inQueue);
  if (info) sub.appendChild(el('b', null, info));
  cap.appendChild(sub);
  // Bildunterschrift vor den Stempel, damit der Stempel oben liegt
  stamp.insertBefore(cap, stamp.querySelector('.postmark'));
  li.appendChild(stamp);
  return li;
}

/** "Lese gerade" als Abrisskarte: kleine Marke, Titel, Stand und Fortschritt-Knopf. */
function nowTicket(book) {
  const { entry } = book;
  const li = el('li', 'wide ticket now');
  li.dataset.id = book.id;
  li.dataset.open = book.id;
  const pct = Progress.percentOf(entry.progress, totalPagesOf(entry));
  const body = el('div', 'ticket-body');
  const content = el('div', 'ticket-content');
  content.appendChild(coverStamp(book));
  const text = el('div', 'now-text');
  text.appendChild(el('h3', 'book-title', book.title));
  if (book.author) text.appendChild(el('p', 'book-author', book.author));
  content.appendChild(text);
  const foot = el('div', 'now-foot');
  const progressBox = progressElement(entry);
  if (progressBox) foot.appendChild(progressBox);
  const unit = quickUnit(entry);
  if (unit) {
    // Schnell eintragen: Seite (oder Prozent) tippen, fertig. "…" öffnet den ausführlichen Dialog.
    const form = el('form', 'quick-progress');
    form.dataset.id = book.id;
    form.dataset.unit = unit;
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '0';
    if (unit === 'percent') input.max = '100';
    input.name = 'value';
    input.placeholder = unit === 'percent' ? '%' : 'Seite';
    input.setAttribute('aria-label', unit === 'percent' ? `Neuer Stand in Prozent für ${book.title}` : `Neue Seite für ${book.title}`);
    input.enterKeyHint = 'done';
    const ok = el('button', 'btn btn-primary', 'Eintragen');
    ok.type = 'submit';
    const more = el('button', 'iconbtn quick-more');
    more.type = 'button';
    more.dataset.action = 'progress';
    more.dataset.id = book.id;
    more.setAttribute('aria-label', 'Fortschritt ausführlich eintragen');
    more.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/></svg>';
    form.append(input, ok, more);
    foot.appendChild(form);
  } else {
    const pBtn = el('button', 'btn btn-primary', 'Fortschritt');
    pBtn.type = 'button';
    pBtn.dataset.action = 'progress';
    pBtn.dataset.id = book.id;
    foot.appendChild(pBtn);
  }
  content.appendChild(foot);
  const stub = el('div', 'ticket-stub', pct != null ? `${Math.round(pct)} % gelesen` : 'Lese gerade');
  stub.setAttribute('aria-hidden', 'true');
  body.append(content, stub);
  li.appendChild(body);
  return li;
}

/** Einheit fürs schnelle Eintragen: wie im Dialog; bei Kapiteln (braucht mehr Angaben) keine. */
function quickUnit(entry) {
  const p = entry.progress;
  const used = p.log.length || p.page != null || p.percent != null || p.chapter != null;
  const unit = used ? p.unit : (readingFormat(entry) === 'ebook' && !totalPagesOf(entry) ? 'percent' : 'page');
  return unit === 'page' || unit === 'percent' ? unit : null;
}

/** Schnell eingetragener Stand von der Abrisskarte "Lese gerade". */
function quickProgress(form) {
  const entry = state.entries.find((e) => e.id === form.dataset.id);
  const input = form.elements.value;
  if (!entry || input.value === '' || !(Number(input.value) >= 0)) { input.focus(); return; }
  const unit = form.dataset.unit;
  Progress.record(entry.progress, { unit, value: Number(input.value), date: Progress.today() }, totalPagesOf(entry));
  saveState();
  input.blur();
  render();
  showToast(unit === 'percent' ? `${Math.round(Number(input.value))} % eingetragen` : `Seite ${Math.round(Number(input.value))} eingetragen`);
}

/** Wie viele Bücher wurden im laufenden Jahr gelesen (Enddatum in diesem Jahr)? */
function readThisYear() {
  const year = String(new Date().getFullYear());
  const rounds = state.entries.flatMap((e) => [{ status: e.status, progress: e.progress }].concat(e.pastReads || []));
  return rounds.filter((r) => r.status === 'read' && (r.progress.endDate || '').startsWith(year)).length;
}

/** Zeichnet das Regal: Filter, Zähler, Gruppen, Abrisskarte und Marken. */
function renderRegal() {
  renderFilters();
  renderBackupNote();
  const year = new Date().getFullYear();
  $('yearLabel').textContent = `Lesejahr ${year}`;
  $('readYearHint').textContent = `gelesen ${year}`;
  const count = readThisYear();
  const goal = Stats.goalStatus(count, (state.settings.goals || {})[year], Progress.today());
  $('readGoal').hidden = !goal;
  if (goal) {
    $('readGoal').textContent = `/ ${goal.goal}`;
    $('readYearHint').textContent = `gelesen ${year} · Ziel ${goal.goal}`;
  }
  const counter = $('readCount');
  if (counter.textContent !== String(count)) {
    if (counter.dataset.ready) Porto.countTo(counter, count, 400);
    else counter.textContent = count;
  }
  counter.dataset.ready = '1';

  if (activeFolder) {
    // Mappe ist weg (z. B. Buch gelöscht): Auswahl aufheben
    const ids = new Set(state.entries.map((e) => e.id));
    activeFolder.ids = activeFolder.ids.filter((id) => ids.has(id));
    if (!activeFolder.ids.length) activeFolder = null;
  }
  $('folderChip').hidden = !activeFolder;
  if (activeFolder) $('folderName').textContent = activeFolder.title;

  const list = visibleBooks();
  sizerBtn.hidden = !list.length;
  showSizer(sizerOpen);
  els.list.innerHTML = '';
  for (const group of groupedBooks(list)) {
    if (group.title) {
      const head = el('li', 'wide group-head');
      head.appendChild(el('h2', null, `${group.title} · ${group.books.length}`));
      els.list.appendChild(head);
    }
    for (const book of group.books) {
      els.list.appendChild(book.status === 'reading' && activeView !== 'archive' ? nowTicket(book) : shelfItem(book, Boolean(group.queue)));
    }
  }

  // Suche/Filter offen halten, solange etwas gesucht oder gefiltert wird
  if (searchTerm || filterActiveCount()) setToolbarOpen(true);

  // Hinweis anzeigen, wenn nichts zu sehen ist
  const total = state.entries.length;
  if (list.length === 0) {
    els.empty.hidden = false;
    if (total === 0) {
      els.empty.innerHTML =
        '<h2>Dein Regal ist noch leer</h2>' +
        '<p>Tippe auf <strong>+</strong>, um dein erstes Buch hinzuzufügen.</p>';
    } else if (activeView === 'open' && activeFilter === 'all' && activeFormat === 'all' &&
               !searchTerm && !activeGenre && minScore == null && !activeFolder) {
      els.empty.innerHTML = '<p>Keine offenen Bücher. Gelesene findest du im <strong>Archiv</strong>.</p>';
    } else {
      els.empty.innerHTML = '<p>Keine Bücher gefunden.</p>';
    }
  } else {
    els.empty.hidden = true;
  }
}

/* ---------- Größenregler im Regal, Rechnung in js/shelfsize.js ---------- */
const SHELF_MS = 600;   // so lange gleiten die Marken an ihren neuen Platz
const sizeRange = $('sizeRange');
const sizerBtn = $('sizerBtn');
let sizerOpen = false;   // beim Start eingeklappt
let shelfSize = ShelfSize.load(localStorage);   // Reglerstellung, null = noch nie verstellt
let shelfCols = 0;
let shelfTimer = 0;

/** Klappt den Regler auf oder zu; ohne Bücher bleibt er immer zu. */
function showSizer(open) {
  sizerOpen = open;
  $('sizer').hidden = !open || sizerBtn.hidden;
  sizerBtn.setAttribute('aria-expanded', String(!$('sizer').hidden));
}
sizerBtn.addEventListener('click', () => showSizer(!sizerOpen));

/** Stellt Regler und Raster auf die gewählte Größe, ohne Bewegung. */
function layoutShelf() {
  const width = els.list.clientWidth;
  if (!width) return;
  shelfCols = ShelfSize.colsFor(shelfSize, width);
  const { gapX, gapY, density } = ShelfSize.layout(shelfCols, width);
  els.list.style.setProperty('--cols', shelfCols);
  els.list.style.setProperty('--gap-x', `${gapX}px`);
  els.list.style.setProperty('--gap-y', `${gapY}px`);
  els.list.dataset.density = density;
  sizeRange.value = shelfSize ?? ShelfSize.valueFor(shelfCols, width);
  sizeRange.style.setProperty('--fill', `${sizeRange.value / ShelfSize.MAX * 100}%`);
  sizeRange.setAttribute('aria-valuetext', `${shelfCols} Spalten`);
}

/** Marke, die beim Größenwechsel stehen bleibt: die oberste sichtbare, sobald der Anfang des Regals weggescrollt ist. */
function shelfAnchor() {
  if (els.list.getBoundingClientRect().top >= 0) return null;
  return [...els.list.querySelectorAll('.shelf-item')].find((li) => li.getBoundingClientRect().bottom > 0) || null;
}

/** Neue Reglerstellung. Wechselt die Spaltenzahl, gleiten die Marken vom alten an den neuen Platz. */
function resizeShelf(value, anchor = shelfAnchor()) {
  shelfSize = Math.min(ShelfSize.MAX, Math.max(0, Math.round(value)));
  if (ShelfSize.colsFor(shelfSize, els.list.clientWidth) === shelfCols) { layoutShelf(); return; }

  const items = [...els.list.children];
  // Auch mitten in einer Bewegung: von dort weiter, wo die Marken gerade zu sehen sind
  const before = items.map((li) => li.getBoundingClientRect());
  items.forEach((li) => li.getAnimations().forEach((a) => a.cancel()));
  layoutShelf();
  if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - before[items.indexOf(anchor)].top);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const visible = (r) => r.bottom > 0 && r.top < window.innerHeight;
  const after = items.map((li) => li.getBoundingClientRect());
  items.forEach((li, i) => {
    const a = before[i];
    const b = after[i];
    if (!visible(a) && !visible(b)) return;
    li.animate(
      [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }],
      { duration: SHELF_MS, easing: 'cubic-bezier(.32,.72,0,1)' });
  });
  els.list.classList.add('moving');
  clearTimeout(shelfTimer);
  shelfTimer = setTimeout(() => els.list.classList.remove('moving'), SHELF_MS * .7);
}

const saveShelfSize = () => ShelfSize.save(localStorage, shelfSize);
/** Größe über die Spaltenzahl setzen (Knöpfe und Zwei-Finger-Geste, dort auch Zwischenwerte). */
const setShelfCols = (cols, anchor) => resizeShelf(ShelfSize.valueFor(cols, els.list.clientWidth), anchor);

sizeRange.addEventListener('input', () => resizeShelf(Number(sizeRange.value)));
sizeRange.addEventListener('change', saveShelfSize);
sizeRange.addEventListener('keydown', (e) => {
  // Pfeiltasten: eine Spalte weiter statt eines Tausendstels
  const step = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  setShelfCols(shelfCols + step);
  saveShelfSize();
});
$('sizeSmaller').addEventListener('click', () => { setShelfCols(shelfCols + 1); saveShelfSize(); });
$('sizeBigger').addEventListener('click', () => { setShelfCols(shelfCols - 1); saveShelfSize(); });
window.addEventListener('resize', layoutShelf);

// Zwei Finger im Regal: Die Marken wachsen und schrumpfen im selben Verhältnis wie der Fingerabstand
let pinch = null;
const fingerGap = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
els.list.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 2) return;
  e.preventDefault();
  pinch = { gap: fingerGap(e.touches), cols: shelfCols, anchor: shelfAnchor() };
}, { passive: false });
els.list.addEventListener('touchmove', (e) => {
  if (!pinch || e.touches.length !== 2) return;
  if (e.cancelable) e.preventDefault();
  setShelfCols(pinch.cols * pinch.gap / Math.max(1, fingerGap(e.touches)), pinch.anchor);
}, { passive: false });
for (const type of ['touchend', 'touchcancel']) {
  els.list.addEventListener(type, () => { if (pinch) { pinch = null; saveShelfSize(); } });
}
// Trackpad: Safari meldet gesture-Ereignisse (auf dem iPhone zusätzlich zu touch, dort nur Seitenzoom verhindern),
// Chrome und Firefox ein Mausrad mit Strg
let gesture = null;
els.list.addEventListener('gesturestart', (e) => { e.preventDefault(); gesture = { cols: shelfCols, anchor: shelfAnchor() }; });
els.list.addEventListener('gesturechange', (e) => {
  e.preventDefault();
  if (!pinch) setShelfCols(gesture.cols / e.scale, gesture.anchor);
});
els.list.addEventListener('gestureend', (e) => { e.preventDefault(); saveShelfSize(); });
els.list.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  resizeShelf(Number(sizeRange.value) - e.deltaY * 6);
  saveShelfSize();
}, { passive: false });
