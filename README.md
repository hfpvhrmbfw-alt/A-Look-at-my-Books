# A-Look-at-my-Books

Book Tracker of current reads, next in line etc.

Ein Bücher-Tracker mit Leseliste, ohne Abhängigkeiten und ohne Build:
`index.html` plus ein paar Skripte im Ordner `js/`.

## Funktionen

- **Leseliste** mit den Status Lese gerade, Als Nächstes, Wunschliste/Backlog, Gelesen und Abgebrochen.
  Die Leseliste zeigt die offenen Bücher, gelesene und abgebrochene stehen im **Archiv**.
- **Besitzformat** E-Book, Print, beides oder noch nicht; bei „beides“ auch, in welchem Format du gerade liest.
  Filter „E-Book“ / „Print“ lassen sich mit Status, Genre/Tag und Mindestscore kombinieren.
- **Werk und Ausgabe getrennt**: Werk (Titel, Autor:innen, Original, Reihe, Genres …) und die Ausgabe,
  die du besitzt (ISBN mit Prüfziffer-Check, Verlag, Auflage, Einband, Seiten, Übersetzer:in …),
  dazu Angaben für besondere Ausgaben (Erstausgabe, signiert, Zustand, Erwerb …).
- **Score** aus Priorität, Vorfreude, Zeitdruck, Aufwand und Stimmung; Gewichte unter *Einstellungen* einstellbar.
  Sortierung nach Score, Titel, Autor:in, Seiten, Datum oder Format; „Als Nächstes“ mit ↑/↓ ordnen.
- **Lesefortschritt** als Seite, Prozent oder Kapitel, mit Verlauf, Fortschrittsbalken und grober Restdauer.
  Auf der Karte „Lese gerade“ reicht es, die Seite einzutippen und „Eintragen“ zu drücken; „…“ öffnet den ausführlichen Dialog.
- **Metadaten-Suche** über ISBN oder Titel + Autor:in bei der Deutschen Nationalbibliothek, Google Books
  und Open Library. Vorschläge werden feldweise angezeigt (neu / abweichend / identisch) und nur mit
  Bestätigung übernommen; die Herkunft jedes Feldes wird gespeichert. Cover werden lokal gespeichert.
- **ISBN scannen**: Im Dialog „Buch hinzufügen“ öffnet das Strichcode-Symbol die Kamera. Der Strichcode
  auf der Rückseite wird ohne fremde Bibliothek gelesen (`js/barcode.js`), danach startet die Suche.
  Die App fragt dafür einmal nach der Kamera; auf dem iPhone lässt sich das unter Einstellungen → Safari → Kamera ändern.
- **Import/Export** als JSON (vollständig, inkl. Cover) und CSV (Tabelle). Auf dem iPhone öffnet
  „Export JSON“ das Teilen-Menü, z. B. für „In Dateien sichern“ → iCloud Drive.
- **Nochmal lesen** (Detailseite eines gelesenen oder abgebrochenen Buchs): Der bisherige Durchgang
  bleibt mit Daten, Verlauf und Bewertung erhalten und zählt weiter in der Statistik.
- **Zitate** je Buch (Detailseite) mit optionaler Seite; im Album liegt eine Mappe „Zitate“.
- **Verliehen an** (Detailseite, außer bei reinen E-Books): an wen und seit wann, „Zurückbekommen“ legt die Ausleihe
  in die Liste früherer Ausleihen. Im Regal trägt die Marke ein Schild „verliehen“, der Filter „Verliehen“ zeigt
  alle verliehenen Bücher (erscheint, sobald eins verliehen ist). Namen werden beim nächsten Mal vorgeschlagen.
- **Größenregler** im Regal (Symbol neben „Leseliste / Archiv / Alle“ klappt ihn auf): Marken größer oder kleiner ziehen, bis nur noch der Briefmarkenbogen zu sehen ist.
  Geht auch mit zwei Fingern (am Mac mit der Zoom-Geste). Die Größe merkt sich jedes Gerät für sich.
- **Jahresziel** (Einstellungen → Lesejahr): im Regal „2 / 24“, in der Statistik, ob du im Plan liegst.
- **Erinnerung an die Sicherung**: Ist der letzte Export länger als 30 Tage her (oder gab es bei
  mindestens 5 Büchern noch keinen), erscheint im Regal ein Hinweis. „Später“ pausiert ihn 7 Tage.

## Als App auf dem iPhone

Die Seite ist eine PWA (Progressive Web App): Sie lässt sich wie eine App auf den Home-Bildschirm legen
und startet nach dem ersten Laden auch ohne Internet.

1. `https://hfpvhrmbfw-alt.github.io/A-Look-at-my-Books/` in **Safari** öffnen.
2. Unten auf das Teilen-Symbol (Quadrat mit Pfeil nach oben) tippen.
3. **Zum Home-Bildschirm** wählen und „Hinzufügen“ tippen.

Wichtig: Die App auf dem Home-Bildschirm hat **eigenen Speicher, getrennt von Safari**.
Bücher, die du vorher in Safari eingetragen hast, holst du so hinüber: in Safari *Einstellungen* →
*Export JSON*, dann in der App *Einstellungen* → *Backup wiederherstellen*.

Auf Android oder am Computer (Chrome, Edge) bietet der Browser „App installieren“ an.

**Lokal ohne Internet-Adresse:** Den Ordner herunterladen und `index.html` per Doppelklick öffnen.
Alles funktioniert, nur der Offline-Modus nicht (der braucht eine `http(s)`-Adresse).

Eine Schritt-für-Schritt-Anleitung für die Veröffentlichung über GitHub Pages steht in
[ANLEITUNG.md](ANLEITUNG.md).

## Schriften

Source Serif 4, IBM Plex Sans und IBM Plex Mono liegen im Ordner `fonts/` (SIL Open Font License,
siehe `fonts/OFL-*.txt`) und kommen über `css/fonts.css`. Die App ruft dafür nichts bei Google auf.
`css/tokens-porto.css` ist bis auf eine Zeile unverändert aus dem Porto-Paket: Die `@import`-Zeile
für Google Fonts ist durch `@import url("fonts.css");` ersetzt. Nach einem Porto-Update diese Zeile
wieder so ersetzen; `npm test` meldet es, falls es vergessen wurde.

## Updates ausrollen

Der Service Worker (`sw.js`) speichert alle App-Dateien in einem Cache mit Versionsnummer.

1. Dateien ändern.
2. In `sw.js` die Zeile `const VERSION = 1;` um eins erhöhen. **Ohne diesen Schritt sehen
   installierte Apps die Änderung nicht.**
3. Neue Dateien in `js/` oder `icons/` zusätzlich in `APP_FILES` in `sw.js` eintragen
   (`npm test` meldet, wenn etwas fehlt).
4. Hochladen bzw. auf `main` mergen. GitHub Pages braucht danach ein bis zwei Minuten.

Bei jedem Pull Request laufen auf GitHub automatisch alle Tests (`.github/workflows/test.yml`).
Dabei prüft `scripts/check-sw-version.js`, ob Schritt 2 gemacht wurde: Sind App-Dateien geändert
und `VERSION` ist gleich geblieben, zeigt der Pull Request ein rotes Kreuz mit der Zahl, auf die
erhöht werden muss. Lokal geht dieselbe Prüfung mit `node scripts/check-sw-version.js origin/main`.

Beim nächsten Öffnen lädt die App die neue Version im Hintergrund und zeigt oben
„Neue Version verfügbar · Neu laden“. Nach dem Tippen läuft die neue Version, alte Caches werden gelöscht.
Die installierte Version steht in den *Einstellungen* ganz unten („App-Version …“).

## Icon ersetzen

Das Icon ist ein Poststempel mit aufgeschlagenem Buch, orange auf Sand. Vorlage ist `icons/icon.svg`
(zugleich das Symbol im Browser-Tab). Zum Ersetzen die Vorlage und vier PNG-Dateien mit denselben Namen
und Größen ablegen:

| Datei | Größe | Hinweis |
| --- | --- | --- |
| `icon-192.png` | 192 × 192 | Android, Chrome |
| `icon-512.png` | 512 × 512 | Android, Chrome, Startbildschirm |
| `icon-maskable-512.png` | 512 × 512 | Motiv nur im inneren Kreis (80 %), Rand wird beschnitten |
| `apple-touch-icon-180.png` | 180 × 180 | iPhone; ohne Transparenz, iOS rundet die Ecken selbst |

Danach die Version in `sw.js` erhöhen. Auf dem iPhone übernimmt iOS ein neues Icon erst,
wenn die App vom Home-Bildschirm entfernt und neu hinzugefügt wird. Dabei kann iOS die Bücher
löschen: vorher *Export JSON*, prüfen, dass die Datei in iCloud Drive liegt, danach die Sicherung importieren.

## Wo liegen die Daten?

Nur im Browser auf deinem Gerät, nie auf einem Server: die Bücher im `localStorage`
(`buecher-tracker.v2`), Cover in IndexedDB (`buecher-tracker`), dazu der Zwischenspeicher der Suche,
die Design-Wahl und die App-Dateien für den Offline-Start. Alle Namen beginnen mit `buecher-tracker`,
weil sich alle GitHub-Pages-Seiten eines Kontos (`NAME.github.io`) denselben Speicher teilen.

Der Browser kann lokale Daten löschen (Speichermangel, Website-Daten löschen, App vom Home-Bildschirm
entfernen). Deshalb regelmäßig sichern: *Einstellungen* → *Export JSON* (enthält alles inkl. Cover).

- **Import JSON** fügt die Bücher aus der Datei hinzu; vorhandene bleiben unverändert.
- **Backup wiederherstellen** ersetzt alle Bücher auf dem Gerät durch die aus der Datei.
  Der vorherige Stand wird vorher unter `buecher-tracker.v2.vorWiederherstellung` aufgehoben.

Beim ersten Öffnen nach dem Update werden die Daten der ersten Version (`buecher-tracker.v1`)
automatisch übernommen; die alten Daten bleiben als Sicherung unverändert liegen.

## Metadaten-Quellen

| Quelle | Wofür | Key |
| --- | --- | --- |
| Deutsche Nationalbibliothek (SRU) | deutsche Ausgaben: Auflage, Einband, Übersetzer:in, Originaltitel | keiner |
| Google Books | Beschreibungen, Cover | optional |
| Open Library | Erscheinungsjahr des Werks, Cover, Ausgaben eines Werks | keiner |

Die Quellen werden direkt aus dem Browser abgefragt, ohne eigenen Server. Ist eine Quelle nicht
erreichbar (Zeitüberschreitung, zu viele Anfragen oder vom Browser blockiert), wird sie übersprungen
und im Dialog genannt. Offline sagt die Suche das in einem Satz; die App bleibt voll nutzbar.
Ergebnisse werden 30 Tage zwischengespeichert, übernommene Cover dauerhaft auf dem Gerät.

**Alte Ausgaben ohne ISBN** (z. B. Karl-May-Bände der 1950er): Die allgemeine Suche liefert die
neuesten Ausgaben zuerst. Steht ein Erscheinungsjahr im Formular, sucht die App deshalb zusätzlich
bei DNB und Open Library gezielt im Zeitraum ±5 Jahre, ohne Bandangabe im Titel ("Winnetou I" →
"Winnetou"); steht nur der Verlag da, gezielt nach Verlag. Beim Sortieren zählen "Winnetou I",
"Winnetou. 1. Band" und "Bd. 1" als gleicher Band, "May, Karl" als "Karl May"; andere Titel desselben
Verlags und (ohne eigene Sprachangabe) Übersetzungen rücken nach hinten. Was vor 1913 erschien,
kennt die DNB nicht; hier hilft nur Open Library, und auch die hat nicht jede Ausgabe.

Ob eine Quelle in deinem Browser funktioniert, zeigt die Prüfseite
`https://hfpvhrmbfw-alt.github.io/A-Look-at-my-Books/cors-check.html`. Rot markierte Quellen
in der App unter *Einstellungen* → *Metadaten-Suche* abschalten.
Ein Google-Books-API-Key kann in den Einstellungen eingetragen werden; er bleibt nur
im Browser und wird weder exportiert noch ins Repository geschrieben.

## Tests

Die reine Logik (ISBN, Datenmodell und Migration, Filter/Sortierung, Score, Fortschritt,
Quellen-Auswertung, Zusammenführen der Vorschläge, Import/Export, Design-Wahl, Offline-Dateiliste) ist mit dem in Node
eingebauten Testrunner getestet, ohne zusätzliche Pakete. Die Quellen werden dabei mit
gespeicherten Antworten (`tests/fixtures/`) nachgebildet.

```
npm test        # oder: node --test
```

Dazu kommt ein **Rauchtest der Oberfläche** (`e2e/rauchtest.js`): Er startet die App in Chromium in
iPhone-Größe, legt zwei Bücher an, trägt eine Seite ein, verleiht ein Buch und bekommt es zurück, sichert als JSON, stellt die Sicherung
auf einem leeren „Gerät“ wieder her und startet die App offline. Fehler in der Konsole lassen ihn
scheitern. Dafür braucht es Playwright, aber nur als Werkzeug für den Test; die App selbst lädt nichts davon.

```
npm ci && npx playwright install chromium   # einmalig
npm run rauchtest
```

Beides läuft auf GitHub bei jedem Pull Request automatisch (`.github/workflows/test.yml`).

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | App-eigenes Design (CSS) und Gerüst (HTML) |
| `css/tokens-porto.css`, `css/components.css` | Stil Porto aus dem Castra-Designsystem: Farben, Schriften, Formen und Bausteine (Briefmarke, Stempel, Abrisskarte …). Nicht von Hand ändern, bei einem Update ersetzen |
| `css/porto-formen.css`, `css/porto-seiten.css` | Porto-Formen (Zähnung, Lochreihen, Stempel-Häkchen …) und Seitenaufbauten (Regal, Album, Detailseite, Statistik, Leiste). Ebenfalls unverändert aus dem Porto-Paket |
| `js/porto.js` | Porto-Helfer: Poststempel, Motive für Marken ohne Cover, Symbole, Bewegung |
| `js/app-basis.js` | Oberfläche, Teil 1: Zustand, Elemente, Speichern und Laden, Formularfelder, Daten ändern |
| `js/app-regal.js` | Teil 2: Filter, Karte „Lese gerade“, Briefmarken, Regal, Größenregler |
| `js/app-seiten.js` | Teil 3: Detailseite, Album, Statistik, Ansichten, `render()` |
| `js/app-formular.js` | Teil 4: Dialog „Buch hinzufügen / bearbeiten“, Cover |
| `js/app-suche.js` | Teil 5: Metadaten-Suche und ISBN-Scan |
| `js/app-ereignisse.js` | Teil 6: Toast, Klicks und Eingaben, Zitate, Suche und Filter |
| `js/app-einstellungen.js` | Teil 7: Fortschritt-Dialog, Einstellungen, Import/Export, Sicherung, Service Worker |
| `js/model.js` | Datenmodell Werk/Ausgabe/Eintrag, Migration, Laden |
| `js/isbn.js` | ISBN prüfen und umrechnen |
| `js/list.js` | Filtern, Sortieren, Warteschlange |
| `js/shelfsize.js` | Größenregler im Regal: Reglerstellung, Spalten, Textmenge |
| `js/score.js` | Score-Berechnung |
| `js/progress.js` | Lesefortschritt |
| `js/stats.js` | Statistik (Seiten je Tag, Zeiträume, Serie, Lesetempo) und Album-Mappen |
| `js/sources.js` | Abfrage und Auswertung der Quellen |
| `js/enrich.js` | Zusammenführen, Vergleich, Passung, Cache |
| `js/covers.js` | Cover in IndexedDB |
| `js/transfer.js` | Import/Export |
| `js/theme.js` | Design-Wahl System/Hell/Dunkel (Schalter oben rechts, gespeichert in diesem Browser) |
| `sw.js` | Service Worker: Offline-Start, Versionsnummer, Updates |
| `manifest.webmanifest` | Name, Farben und Icons für „Zum Home-Bildschirm“ |
| `icons/` | App-Icons (Briefmarke mit „B“ im Stil Porto) |
| `cors-check.html` | Prüfseite: Welche Metadaten-Quellen funktionieren in diesem Browser? |
