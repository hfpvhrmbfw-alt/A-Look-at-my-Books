/*
  Oberfläche, Teil 3 von 7: Detailseite, Album, Statistik, Ansichten und Adressen, render().
  Die Teile werden in index.html in fester Reihenfolge geladen (app-basis.js, app-regal.js, app-seiten.js, app-formular.js, app-suche.js, app-ereignisse.js, app-einstellungen.js)
  und teilen sich die obersten Namen (gewöhnliche Skripte, kein Modul).
  Was beim Laden sofort läuft, darf nur Namen aus diesem oder früheren Teilen benutzen.
*/
'use strict';

/* ---------- Detailseite ---------- */

/** Tage seit Beginn (bis Ende oder heute), null ohne Beginn. */
function readingDays(p) {
  if (!p.startDate) return null;
  const end = p.endDate ? new Date(p.endDate + 'T00:00:00') : new Date(Progress.today() + 'T00:00:00');
  const days = Math.round((end - new Date(p.startDate + 'T00:00:00')) / 86400000) + 1;
  return days > 0 ? days : null;
}

function fact(value, label) {
  const d = el('div');
  d.appendChild(el('b', null, value == null || value === '' ? '–' : String(value)));
  d.appendChild(el('span', null, label));
  return d;
}

function actionBtn(label, action, cls = '', extra = {}) {
  const b = el('button', 'btn ' + cls, label);
  b.type = 'button';
  b.dataset.action = action;
  Object.assign(b.dataset, extra);
  return b;
}

/** Zeichnet die Detailseite eines Buchs (#buch/<id>). */
function renderDetail(id) {
  const view = $('viewDetail');
  const book = allBooks().find((b) => b.id === id);
  view.innerHTML = '';
  if (!book) return false;
  const { entry, work } = book;
  const p = entry.progress;
  const pages = totalPagesOf(entry);
  const pct = Progress.percentOf(p, pages);
  view.dataset.id = id;

  // Kopf: zurück, Status als Eyebrow, rechts Bearbeiten
  const head = el('div', 'p-head');
  const back = el('button', 'iconbtn');
  back.type = 'button';
  back.dataset.action = 'back';
  back.setAttribute('aria-label', 'Zurück zum Regal');
  back.innerHTML = Porto.icon('zurueck');
  head.appendChild(back);
  head.appendChild(el('span', 'eyebrow', STATUSES[book.status] || ''));
  const edit = el('button', 'iconbtn');
  edit.type = 'button';
  edit.dataset.action = 'edit';
  edit.setAttribute('aria-label', 'Bearbeiten');
  edit.innerHTML = Porto.icon('buch');
  head.appendChild(edit);
  view.appendChild(head);

  // Große Marke, neigt sich zum Finger (Porto.tilt)
  const hero = el('div', 'detail-hero');
  const stamp = coverStamp(book, { big: true, scope: 'detail' });
  stamp.dataset.tilt = '';
  hero.appendChild(stamp);
  view.appendChild(hero);
  Porto.tilt(stamp, 12);

  view.appendChild(el('h1', 'detail-title', book.title));
  const meta = [book.author, work.year].filter(Boolean).join(' · ');
  if (meta) view.appendChild(el('p', 'detail-meta', meta));
  if (work.subtitle) view.appendChild(el('p', 'detail-meta', work.subtitle));
  if (work.series) view.appendChild(el('p', 'detail-meta', work.series + (work.seriesNumber ? `, Band ${work.seriesNumber}` : '')));

  // Drei Fakten: Seiten, gelesen bzw. Score, Tage bzw. Platz
  const facts = el('div', 'facts');
  const started = book.status === 'reading' || isDone(book.status) || pct != null;
  facts.appendChild(fact(pages, 'Seiten'));
  if (started) {
    facts.appendChild(fact(pct != null ? `${Math.round(pct)} %` : null, 'gelesen'));
    facts.appendChild(fact(readingDays(p), 'Tage'));
  } else {
    const score = scoreOf(book);
    facts.appendChild(fact(score != null ? formatScore(score) : null, 'Score'));
    facts.appendChild(fact(book.status === 'next' ? `Nº ${entry.queuePos}` : null, book.status === 'next' ? 'Warteschlange' : 'Platz'));
  }
  view.appendChild(facts);

  // Stand als Abrisskarte (beim aktuellen Buch oder wenn schon ein Stand da ist)
  if (book.status === 'reading' || (!isDone(book.status) && pct != null)) {
    const t = el('div', 'ticket');
    const body = el('div', 'ticket-body');
    const main = el('div', 'ticket-main');
    main.appendChild(el('small', null, 'Fortschritt'));
    main.appendChild(el('b', null, p.page != null ? `Seite ${p.page}` : (pct != null ? `${Math.round(pct)} %` : 'noch kein Stand')));
    const bar = el('div', 'bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `${Math.round(pct || 0)} Prozent`);
    const fill = el('span');
    fill.style.width = `${pct || 0}%`;
    bar.appendChild(fill);
    main.appendChild(bar);
    const last = Progress.lastReadAt(p);
    const days = Progress.estimateDaysLeft(p, pages);
    const line = [last ? `zuletzt ${formatDate(last)}` : '', days ? `noch ca. ${days} ${days === 1 ? 'Tag' : 'Tage'}` : ''].filter(Boolean).join(' · ');
    if (line) main.appendChild(el('span', null, line));
    body.appendChild(main);
    const left = pages && p.page != null ? Math.max(0, pages - p.page) : null;
    body.appendChild(el('div', 'ticket-stub', left != null ? `noch ${left}` : 'Lese ich'));
    t.appendChild(body);
    view.appendChild(t);
  } else if (isDone(book.status)) {
    const done = progressElement(entry);
    if (done) { done.classList.add('detail-added'); view.appendChild(done); }
  }

  // Aktionen
  const actions = el('div', 'p-actions');
  if (book.status === 'reading') actions.appendChild(actionBtn('Fortschritt eintragen', 'progress', 'btn-primary'));
  if (!isDone(book.status)) actions.appendChild(actionBtn('Als gelesen stempeln', 'stamp', book.status === 'reading' ? '' : 'btn-primary'));
  if (book.status === 'next') {
    const last = state.entries.filter((x) => x.status === 'next').length;
    const row = el('div', 'row2');
    const up = actionBtn('Nach oben', 'move', '', { delta: '-1' });
    const down = actionBtn('Nach unten', 'move', '', { delta: '1' });
    up.disabled = entry.queuePos <= 1;
    down.disabled = entry.queuePos >= last;
    row.append(up, down);
    actions.appendChild(row);
  }
  if (isDone(book.status)) actions.appendChild(actionBtn('Nochmal lesen', 'reread'));
  const row = el('div', 'row2');
  row.append(actionBtn('Bearbeiten', 'edit'), actionBtn('Löschen', 'delete', 'btn-danger'));
  actions.appendChild(row);
  view.appendChild(actions);

  // Zitate
  const qs = el('section', 'detail-section');
  qs.appendChild(el('h2', 'detail-head', (entry.quotes || []).length ? `Zitate · ${entry.quotes.length}` : 'Zitate'));
  if ((entry.quotes || []).length) {
    const ul = el('ul', 'quotes');
    for (const q of entry.quotes) {
      const li = el('li');
      const bq = el('blockquote');
      bq.appendChild(el('p', null, q.text));
      if (q.page) bq.appendChild(el('cite', null, `S. ${q.page}`));
      const del = el('button', 'iconbtn');
      del.type = 'button';
      del.dataset.action = 'quote-delete';
      del.dataset.quote = q.id;
      del.setAttribute('aria-label', 'Zitat löschen');
      del.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
      li.append(bq, del);
      ul.appendChild(li);
    }
    qs.appendChild(ul);
  }
  qs.appendChild(actionBtn('Zitat hinzufügen', 'quote-add'));
  view.appendChild(qs);

  // Verliehen: bei allem außer reinen E-Books (Besitz ist oft nicht angegeben), oder wenn es schon Ausleihen gibt
  const past = entry.pastLoans || [];
  if (entry.loan || past.length || entry.ownership !== 'ebook') {
    const ls = el('section', 'detail-section');
    ls.appendChild(el('h2', 'detail-head', 'Verliehen'));
    if (entry.loan) {
      const since = entry.loan.since;
      const days = since ? Math.round((new Date(Progress.today() + 'T00:00:00') - new Date(since + 'T00:00:00')) / 864e5) : null;
      const when = since ? ` seit ${formatDate(since)}` + (days > 0 ? ` (${days} ${days === 1 ? 'Tag' : 'Tage'})` : '') : '';
      ls.appendChild(el('p', 'loan-now', `An ${entry.loan.to}${when}`));
      ls.appendChild(actionBtn('Zurückbekommen', 'loan-return', 'btn-primary'));
    } else {
      ls.appendChild(actionBtn('Verleihen', 'loan-add'));
    }
    if (past.length) {
      const ul = el('ul', 'rounds');
      past.slice().reverse().forEach((l) => {
        const li = el('li');
        li.appendChild(el('span', null, l.to));
        li.appendChild(el('span', 'loan-span', [l.since, l.returned].map((d) => (d ? formatDate(d) : '?')).join(' bis ')));
        ul.appendChild(li);
      });
      ls.appendChild(ul);
    }
    view.appendChild(ls);
  }

  // Frühere Durchgänge (neueste zuerst)
  if ((entry.pastReads || []).length) {
    const box = el('section', 'detail-section');
    box.appendChild(el('h2', 'detail-head', entry.pastReads.length === 1 ? 'Früherer Durchgang' : `Frühere Durchgänge · ${entry.pastReads.length}`));
    const ul = el('ul', 'rounds');
    entry.pastReads.slice().reverse().forEach((r) => {
      const li = el('li');
      const span = [r.progress.startDate, r.progress.endDate].filter(Boolean).map(formatDate).join(' bis ');
      li.appendChild(el('span', null, [STATUSES[r.status], span].filter(Boolean).join(' · ')));
      if (r.finalRating) li.appendChild(starsElement(r.finalRating, 'Bewertung'));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    view.appendChild(box);
  }

  // Weitere Angaben: Status, Format, Score, Sterne, Tags, Notizen
  const info = el('div', 'detail-info');
  const badges = el('div', 'book-meta');
  badges.appendChild(el('span', 'badge', STATUSES[book.status] || book.status));
  badges.appendChild(el('span', 'badge badge-format', formatLabel(entry)));
  const score = isRatingAfterReading(book.status) ? null : scoreOf(book);
  if (score != null) badges.appendChild(el('span', 'badge badge-score', 'Score ' + formatScore(score)));
  if (book.rating > 0) badges.appendChild(starsElement(book.rating, isRatingAfterReading(book.status) ? 'Bewertung' : 'Priorität'));
  info.appendChild(badges);
  const tags = List.genresOf(book);
  if (tags.length) {
    const box = el('div', 'tags');
    for (const t of tags) box.appendChild(el('span', 'tag', t));
    info.appendChild(box);
  }
  if (entry.notes) info.appendChild(el('p', 'detail-notes', entry.notes));
  info.appendChild(el('p', 'detail-added', 'Hinzugefügt am ' + new Date(entry.addedAt).toLocaleDateString('de-DE')));
  view.appendChild(info);
  return true;
}

/* ---------- Album: Mappen (Zuordnung in js/stats.js) ---------- */

/** Bücher in der Form, die js/stats.js erwartet. */
function statBooks() {
  return allBooks().map((b) => ({
    id: b.id,
    title: b.title,
    pages: totalPagesOf(b.entry),
    status: b.status,
    progress: b.entry.progress,
    genres: List.genresOf(b),
    quotes: (b.entry.quotes || []).length,
  }));
}

/** Für die Statistik: jeder Durchgang zählt einzeln (auch frühere, siehe "Nochmal lesen"). */
function statRounds() {
  return statBooks().flatMap((b) => {
    const entry = state.entries.find((e) => e.id === b.id);
    const past = (entry && entry.pastReads) || [];
    return [b].concat(past.map((r, i) => Object.assign({}, b, { id: `${b.id}#${i + 1}`, status: r.status, progress: r.progress })));
  });
}

// Mappenfarben: Hintergrund und Schrift darauf
const FOLDER_INK = {
  accent: ['var(--accent)', 'var(--accent-ink)'],
  himmel: ['var(--himmel)', '#1C1A16'],
  senf: ['var(--senf)', '#1C1A16'],
  rose: ['var(--rose)', '#1C1A16'],
};

function markenText(n) {
  return n === 1 ? '1 Marke' : `${n} Marken`;
}

function renderAlbum() {
  const books = allBooks();
  const byId = new Map(books.map((b) => [b.id, b]));
  const list = Stats.folders(statBooks());

  // Bogen im Hintergrund: die sechs Motive, nur Schmuck
  const bg = $('albumBg');
  if (!bg.childElementCount) bg.innerHTML = Porto.motifs.map((m) => `<span class="stamp">${Porto.motif(m)}</span>`).join('');

  $('albumHint').textContent = list.length ? `${list.length} ${list.length === 1 ? 'Mappe' : 'Mappen'} · ${markenText(books.length)}` : '';
  $('albumEmpty').hidden = list.length > 0;
  const box = $('folders');
  box.innerHTML = '';
  for (const f of list) {
    const fig = el('figure');
    const btn = el('button', 'folder');
    btn.type = 'button';
    btn.dataset.folder = f.key;
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', `Mappe ${f.title}, ${markenText(f.ids.length)}. Antippen öffnet, nochmal Antippen zeigt sie im Regal.`);
    // Tannengrün ist die Grundfarbe der Mappe, die anderen Farben setzen --tanne um
    const colors = FOLDER_INK[f.color];
    if (colors) {
      btn.style.setProperty('--tanne', colors[0]);
      btn.style.setProperty('--tanne-ink', colors[1]);
    }
    btn.appendChild(el('span', 'folder-back'));
    for (const id of f.ids.slice(0, 3)) {
      const item = el('span', 'folder-item');
      item.appendChild(coverStamp(byId.get(id), { scope: 'album', plain: true }));
      btn.appendChild(item);
    }
    const front = el('span', 'folder-front');
    front.appendChild(el('b', null, f.title));
    const kind = { year: 'Lesejahr', genre: 'Tag/Genre', wish: 'Noch zu lesen', quotes: 'Mit Zitaten' }[f.kind] || '';
    const sub = el('span');
    sub.append(kind, el('br'), markenText(f.ids.length));
    front.appendChild(sub);
    btn.appendChild(front);
    fig.appendChild(btn);
    box.appendChild(fig);
  }
  albumFolders = list;
}
let albumFolders = [];

/** Mappe im Regal zeigen: alle Ansichten, nur die Bücher der Mappe. */
function showFolderInRegal(folder) {
  activeFolder = { key: folder.key, title: folder.title, ids: folder.ids.slice() };
  activeView = 'all';
  activeFilter = 'all';
  render();
  go('#regal');
}

/* ---------- Statistik ---------- */


function sparkPath(values) {
  // Linie über das ganze Jahr: x je Monat, y nach Seiten je Tag (oben = viel)
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => [Math.round((i / 11) * 300 * 10) / 10, Math.round((58 - (v / max) * 50) * 10) / 10]);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}`;
  }
  return { d, avgY: 58 - ((values.reduce((a, b) => a + b, 0) / values.length) / max) * 50 };
}

function statTicket(label, value, line, stub) {
  const t = el('div', 'ticket');
  const body = el('div', 'ticket-body');
  const main = el('div', 'ticket-main');
  main.appendChild(el('small', null, label));
  main.appendChild(el('b', null, value));
  if (line) main.appendChild(el('span', null, line));
  body.appendChild(main);
  body.appendChild(el('div', 'ticket-stub', stub));
  t.appendChild(body);
  return t;
}

function shortDate(day) {
  return new Date(day + 'T00:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
}

let statBarsData = [];
function renderStats() {
  const today = Progress.today();
  const year = Number(today.slice(0, 4));
  const books = statRounds();
  const byDay = Stats.pagesByDay(books);
  const p = Stats.period(byDay, statPeriod, today);

  // Umschalter
  const seg = $('periodSeg');
  const keys = [...seg.querySelectorAll('button')].map((b) => b.dataset.period);
  seg.style.setProperty('--i', keys.indexOf(statPeriod));
  seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.period === statPeriod)));
  const month = Stats.MONTHS_LONG[Number(today.slice(5, 7)) - 1];
  $('periodLabel').textContent = `gelesene Seiten · ${statPeriod === 'week' ? 'diese Woche' : statPeriod === 'month' ? month : year}`;
  const total = $('pagesTotal');
  if (total.dataset.ready) Porto.countTo(total, p.total, 600);
  else total.textContent = p.total.toLocaleString('de-DE');
  total.dataset.ready = '1';

  // Striche: neu anlegen, dann wachsen lassen
  const max = Math.max(1, ...p.bars.map((b) => b.value));
  const bars = $('bars');
  bars.innerHTML = '';
  bars.setAttribute('aria-label', `Gelesene Seiten je ${statPeriod === 'year' ? 'Monat' : 'Tag'}, zusammen ${p.total}`);
  statBarsData = p.bars;
  const nowKey = statPeriod === 'year' ? today.slice(0, 7) : today;
  // Hinweis zeigt den letzten Strich mit Seiten bis heute, sonst heute
  const todayIdx = p.bars.findIndex((b) => b.key === nowKey);
  let current = todayIdx < 0 ? p.bars.length - 1 : todayIdx;
  for (let i = current; i >= 0; i--) if (p.bars[i].value) { current = i; break; }
  p.bars.forEach((b, i) => {
    const node = el('i');
    node.dataset.k = i;
    node.style.setProperty('--v', 0);
    if (i === current) node.classList.add('on');
    bars.appendChild(node);
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    bars.querySelectorAll('i').forEach((node, i) => {
      const v = p.bars[i].value;
      node.style.setProperty('--v', v ? Math.max(4, Math.round((v / max) * 100)) : 2);
    });
  }));
  showBarTip(current);
  $('barAxis').replaceChildren(...p.axis.map((a) => el('span', null, a)));

  // Leerer Zeitraum: erklären und (beim aktuellen Buch) direkt zum Eintragen anbieten
  const emptyBox = $('statEmpty');
  emptyBox.hidden = p.total > 0;
  if (!p.total) {
    const span = { week: 'dieser Woche', month: 'diesem Monat', year: 'diesem Jahr' }[statPeriod];
    $('statEmptyText').textContent = `Noch keine Seiten in ${span}. Trag beim Lesen deinen Stand ein, dann wächst hier dein Diagramm.`;
    const reading = allBooks().filter((b) => b.status === 'reading')
      .sort((a, b) => (Progress.lastReadAt(b.entry.progress) || '').localeCompare(Progress.lastReadAt(a.entry.progress) || ''))[0];
    const btn = $('statProgressBtn');
    btn.hidden = !reading;
    if (reading) btn.dataset.id = reading.id;
  }

  // Lesetempo übers Jahr
  const t = Stats.tempo(byDay, today);
  const spark = $('spark');
  $('tempoHint').textContent = `Lesetempo ${year}, Seiten je Tag`;
  if (t.some((v) => v > 0) && t.length >= 2) {
    const s = sparkPath(t);
    spark.innerHTML = `<path d="${s.d}" style="--len:4000"/><path class="a" d="M0 ${s.avgY.toFixed(1)} H300" style="stroke-dasharray:3 5;animation:none"/>`;
    Porto.replay(spark, 'm-draw');
  } else {
    spark.innerHTML = '';
  }

  // Kennzahlen als Abrisskarten
  const tickets = $('statTickets');
  tickets.innerHTML = '';
  const streak = Stats.longestStreak(byDay);
  tickets.appendChild(statTicket('Längste Serie',
    streak.days ? (streak.days === 1 ? '1 Tag' : `${streak.days} Tage`) : 'noch keine',
    streak.days > 1 ? `${shortDate(streak.start)} bis ${shortDate(streak.end)}` : streak.days ? shortDate(streak.end) : 'Trag deinen Fortschritt ein, dann zählt die Serie.',
    'Rekord'));
  const thick = Stats.thickest(books, year);
  tickets.appendChild(statTicket('Dickstes Buch',
    thick ? thick.title : 'noch keins',
    thick ? `${thick.pages.toLocaleString('de-DE')} Seiten` : `Noch kein Buch mit Seitenzahl in ${year} gelesen.`,
    String(year)));
  const read = Stats.readIn(books, year);
  const goal = Stats.goalStatus(read.length, (state.settings.goals || {})[year], today);
  if (goal) {
    const plan = goal.done ? `Geschafft! ${goal.read - goal.goal > 0 ? `${goal.read - goal.goal} mehr als geplant.` : 'Ziel erreicht.'}`
      : goal.diff >= 0 ? `Im Plan${goal.diff ? `, ${goal.diff} ${goal.diff === 1 ? 'Buch' : 'Bücher'} voraus` : ''} · noch ${goal.left} bis Silvester`
        : `${-goal.diff} ${goal.diff === -1 ? 'Buch' : 'Bücher'} hinter dem Plan · noch ${goal.left} bis Silvester`;
    tickets.appendChild(statTicket('Jahresziel', `${goal.read} von ${goal.goal}`, plan, String(year)));
  } else {
    tickets.appendChild(statTicket('Jahresziel', 'noch keins', 'In den Einstellungen unter „Lesejahr“ festlegen.', String(year)));
  }
  const pagesRead = Object.entries(byDay).filter(([d]) => d.startsWith(String(year))).reduce((sum, [, n]) => sum + n, 0);
  tickets.appendChild(statTicket('Gelesen',
    read.length === 1 ? '1 Buch' : `${read.length} Bücher`,
    `${pagesRead.toLocaleString('de-DE')} Seiten im Jahr`,
    String(year)));
}

function showBarTip(i) {
  const b = statBarsData[i];
  if (!b) return;
  $('bars').querySelectorAll('i').forEach((n, k) => n.classList.toggle('on', k === i));
  $('barTip').textContent = `${b.label} · ${b.value.toLocaleString('de-DE')} S.`;
}

/* ---------- Ansichten und Adressen (#regal, #buch/<id>) ---------- */

let currentRoute = { view: 'regal', id: null };
let navigatedInApp = false;   // true, sobald innerhalb der App navigiert wurde (dann führt "Zurück" per history.back())

function parseRoute() {
  const m = location.hash.match(/^#buch\/(.+)$/);
  if (m) return { view: 'detail', id: decodeURIComponent(m[1]) };
  if (location.hash === '#album') return { view: 'album', id: null };
  if (location.hash === '#zahlen') return { view: 'zahlen', id: null };
  return { view: 'regal', id: null };
}

function go(hash) {
  navigatedInApp = true;
  if (location.hash === hash) showRoute();
  else location.hash = hash;
}

function goBack() {
  if (navigatedInApp && history.length > 1) history.back();
  else location.hash = '#regal';
}

/* Blattwechsel zwischen den Bereichen der Leiste: seitlich per View Transition,
   Richtung nach der Reihenfolge in der Leiste. Ohne View Transitions (älteres iOS)
   und für die Detailseite bleibt das Einblenden über .enter. */
const AREAS = ['regal', 'album', 'zahlen'];
let blattWechsel = null;

function onHashChange() {
  const from = AREAS.indexOf(currentRoute.view);
  const to = AREAS.indexOf(parseRoute().view);
  if (!document.startViewTransition || from < 0 || to < 0 || from === to) { showRoute(); return; }
  if (blattWechsel) blattWechsel.skipTransition();   // schnelles Tippen: alten Wechsel abbrechen
  const root = document.documentElement;
  root.dataset.blatt = to > from ? 'vor' : 'zurueck';
  const t = document.startViewTransition(() => showRoute({ slide: true }));
  blattWechsel = t;
  t.finished.finally(() => {
    if (blattWechsel !== t) return;
    blattWechsel = null;
    delete root.dataset.blatt;
  });
}

/** Schiebt die orange Kugel der Leiste unter den aktiven Knopf.
 *  Gemessen wird an einer unsichtbaren Kopie im Endzustand, damit die laufende
 *  Auf-/Zuklapp-Bewegung der Beschriftungen nicht gestört wird. */
function movePillGlow() {
  const bar = $('pillbar');
  const ghost = bar.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.classList.add('still');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
  bar.after(ghost);
  const active = ghost.querySelector('[aria-pressed="true"]');
  if (active) {
    bar.style.setProperty('--glow-x', `${active.offsetLeft}px`);
    bar.style.setProperty('--glow-w', `${active.offsetWidth}px`);
  }
  ghost.remove();
}

/** Zeigt die Ansicht zur aktuellen Adresse. */
function showRoute({ slide = false } = {}) {
  const route = parseRoute();
  const changed = route.view !== currentRoute.view || route.id !== currentRoute.id;
  currentRoute = route;
  if (route.view === 'detail' && !renderDetail(route.id)) {
    // Buch gibt es nicht (mehr): zurück ins Regal
    history.replaceState(null, '', '#regal');
    currentRoute = { view: 'regal', id: null };
  }
  if (route.view === 'album' && changed) renderAlbum();
  if (route.view === 'zahlen' && changed) renderStats();
  const views = { regal: $('viewRegal'), detail: $('viewDetail'), album: $('viewAlbum'), zahlen: $('viewStats') };
  for (const [key, node] of Object.entries(views)) {
    const show = key === currentRoute.view;
    // Beim seitlichen Blattwechsel übernimmt die View Transition die Bewegung;
    // .enter muss dann weg, sonst spielt es beim Einblenden noch einmal ab.
    if (show && changed) { if (slide) node.classList.remove('enter'); else Porto.replay(node, 'enter'); }
    node.hidden = !show;
  }
  // Detailseite hat ihren eigenen Kopf (zurück, Status, Bearbeiten)
  document.querySelector('.app-head').hidden = currentRoute.view === 'detail';
  $('searchBtn').hidden = currentRoute.view !== 'regal';
  // In der Leiste trägt nur der aktive Bereich seine Beschriftung (Porto .pillbar)
  const area = currentRoute.view === 'detail' ? 'regal' : currentRoute.view;
  document.querySelectorAll('#pillbar [data-go]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.go === area));
    b.querySelector('.lbl').classList.toggle('off', b.dataset.go !== area);
  });
  movePillGlow();
  if (currentRoute.view === 'regal') layoutShelf();   // ausgeblendet hat das Regal keine Breite
  // Beim Blattwechsel läuft das mitten in der View Transition, also unsichtbar
  if (changed) window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => onHashChange());
// Kugel neu ausrichten, wenn sich die Breiten ändern (Schrift geladen, Drehen, Fenstergröße)
function settlePillGlow() {
  const bar = $('pillbar');
  bar.classList.add('still');
  movePillGlow();
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.remove('still')));
}
window.addEventListener('resize', settlePillGlow);
if (document.fonts) document.fonts.ready.then(settlePillGlow);

/** Zeichnet alle Ansichten neu. Wird nach jeder Änderung aufgerufen.
 *  Die Detailseite zuerst, damit ihr Stempel nach "Als gelesen stempeln" aufschlägt. */
function render() {
  if (currentRoute.view === 'detail' && !renderDetail(currentRoute.id)) {
    showRoute();
  }
  renderRegal();
  if (currentRoute.view === 'album') renderAlbum();
  if (currentRoute.view === 'zahlen') renderStats();
}
