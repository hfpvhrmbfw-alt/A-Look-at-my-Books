/*
  Rauchtest für die Oberfläche: startet die App in einem echten Browser (Chromium, iPhone-Größe)
  und geht die wichtigsten Wege einmal durch. Die App selbst bleibt ohne Abhängigkeit;
  Playwright ist nur für diesen Test da (devDependencies).

  Aufruf: npm run rauchtest
  Beim ersten Mal: npm ci && npx playwright install chromium

  Anfragen ins Internet (Buchquellen, Cover) werden blockiert, damit der Test ohne Netz
  und immer gleich läuft.
*/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

/** Kleiner Server für den Repo-Ordner (der Service Worker braucht http, file:// reicht nicht). */
function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.normalize(path.join(ROOT, url));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (url.endsWith('/')) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

let server, base, browser;

test.before(async () => {
  server = await serve();
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});

test.after(async () => {
  await browser?.close();
  server?.close();
});

/** Neues "Gerät": eigener Speicher, iPhone-Größe, Fehler werden gesammelt. */
async function device() {
  const context = await browser.newContext({ ...devices['iPhone 13'], acceptDownloads: true });
  // Teilen-Menü gibt es im Test nicht: Export soll als Download kommen
  await context.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); });
  await context.route((url) => !url.href.startsWith(base), (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  await page.locator('#addBtn').waitFor();
  return { context, page, errors };
}

/** Legt ein Buch über den Dialog an (ohne Suche). */
async function addBook(page, { title, author, status }) {
  await page.locator('#addBtn').click();
  await page.locator('#fTitle').fill(title);
  await page.locator('#fAuthor').fill(author);
  await page.locator(`#statusChips button[data-status="${status}"]`).click();
  await page.locator('#saveBtn').click();
  await page.locator('#bookDialog').waitFor({ state: 'hidden' });
}

test('Start, Buch anlegen, Fortschritt, Verleihen, Sichern, Wiederherstellen, Offline-Start', async (t) => {
  const a = await device();

  await t.test('App startet ohne Fehler', async () => {
    assert.deepEqual(a.errors, []);
  });

  await t.test('Buch anlegen erscheint im Regal', async () => {
    await addBook(a.page, { title: 'Der Zauberberg', author: 'Thomas Mann', status: 'reading' });
    await addBook(a.page, { title: 'Kairos', author: 'Jenny Erpenbeck', status: 'backlog' });
    await assert.doesNotReject(a.page.getByText('Der Zauberberg').first().waitFor());
    await assert.doesNotReject(a.page.getByText('Kairos').first().waitFor());
  });

  await t.test('Seite auf der Karte "Lese gerade" eintragen', async () => {
    const form = a.page.locator('.quick-progress').first();
    await form.locator('input[name="value"]').fill('120');
    await form.getByRole('button', { name: 'Eintragen', exact: true }).click();
    await assert.doesNotReject(a.page.getByText('Seite 120 eingetragen').waitFor());
    const saved = await a.page.evaluate(() => JSON.parse(localStorage.getItem('buecher-tracker.v2')));
    assert.equal(saved.entries.length, 2);
    assert.equal(saved.entries.find((e) => e.status === 'reading').progress.page, 120);
  });

  await t.test('Verleihen und zurückbekommen (Detailseite)', async () => {
    await a.page.locator('.shelf-item button', { hasText: 'Kairos' }).click();
    await a.page.getByRole('button', { name: 'Verleihen' }).click();
    await a.page.locator('#loanTo').fill('Lisa');
    await a.page.locator('#loanForm button[type="submit"]').click();
    await assert.doesNotReject(a.page.getByText('An Lisa verliehen').waitFor());
    await assert.doesNotReject(a.page.locator('.loan-now', { hasText: 'An Lisa' }).waitFor());
    await a.page.getByRole('button', { name: 'Zurückbekommen' }).click();
    await assert.doesNotReject(a.page.getByText('Von Lisa zurück').waitFor());
    const saved = await a.page.evaluate(() => JSON.parse(localStorage.getItem('buecher-tracker.v2')));
    const kairos = saved.entries.find((e) => e.status === 'backlog');
    assert.equal(kairos.loan, null);
    assert.equal(kairos.pastLoans[0].to, 'Lisa');
    await a.page.locator('#viewDetail [data-action="back"]').click();
  });

  await t.test('Größenregler auf- und zuklappen', async () => {
    const sizer = a.page.locator('#sizer');
    assert.equal(await sizer.isVisible(), false);
    await a.page.locator('#sizerBtn').click();
    await sizer.waitFor();
    const cols = () => a.page.evaluate(() => Number(document.getElementById('bookList').style.getPropertyValue('--cols')));
    const before = await cols();
    await a.page.locator('#sizeSmaller').click();
    assert.equal(await cols(), before + 1);
    await a.page.locator('#sizeBigger').click();
    await a.page.locator('#sizerBtn').click();
    await sizer.waitFor({ state: 'hidden' });
  });

  let backupFile;
  await t.test('Export JSON liefert eine Sicherung', async () => {
    await a.page.locator('#settingsBtn').click();
    const [download] = await Promise.all([a.page.waitForEvent('download'), a.page.locator('#exportJsonBtn').click()]);
    backupFile = await download.path();
    const json = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    assert.equal(json.app, 'buecher-tracker');
    assert.equal(json.data.entries.length, 2);
  });

  await t.test('Backup auf einem leeren Gerät wiederherstellen: nichts geht verloren', async () => {
    const b = await device();
    await b.page.locator('#settingsBtn').click();
    await b.page.locator('#restoreFile').setInputFiles(backupFile);
    await assert.doesNotReject(b.page.getByText('Backup wiederhergestellt: 2 Bücher').waitFor());
    const saved = await b.page.evaluate(() => JSON.parse(localStorage.getItem('buecher-tracker.v2')));
    const before = await a.page.evaluate(() => JSON.parse(localStorage.getItem('buecher-tracker.v2')));
    assert.deepEqual(saved.entries, before.entries);
    assert.deepEqual(saved.works, before.works);
    assert.deepEqual(b.errors, []);
    await b.context.close();
  });

  await t.test('Startet nach dem ersten Laden auch offline', async () => {
    await a.page.evaluate(() => navigator.serviceWorker.ready);
    await a.page.reload(); // jetzt steuert der Service Worker die Seite
    await a.context.setOffline(true);
    await a.page.reload();
    await assert.doesNotReject(a.page.getByText('Der Zauberberg').first().waitFor());
    await a.context.setOffline(false);
  });

  await t.test('keine Fehler in der Konsole', async () => {
    assert.deepEqual(a.errors, []);
  });

  await a.context.close();
});
