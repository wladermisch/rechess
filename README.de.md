<p align="center"><img src="extension/icons/logo.svg" width="96" alt="Rechess Logo"></p>

<h1 align="center">Rechess</h1>

<p align="center">
Partieanalyse für chess.com, die auf deinem eigenen Rechner läuft, plus Dashboard für dein Konto.<br>
<img alt="Browser mit der Web-App" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fkibitz-users.ermisch-wlad.workers.dev%2Fstats&query=%24.users&label=Web-App-Browser&color=7a88ff"><br>
<a href="https://rechess.pages.dev/">Webseite</a> · <a href="https://rechess.pages.dev/app/">Web-App</a> · <a href="README.md">English version</a>
</p>

<p align="center"><a href="https://ko-fi.com/wladermisch"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Unterstütze mich auf Ko-fi"></a></p>

<p align="center"><img src="docs/readme-review.webp" width="900" alt="Analyse von Morphys Opernpartie in der Web-App: Brett mit Markierung des besten Zugs, Genauigkeit beider Spieler, Bewertungsverlauf und Zugliste"></p>

<p align="center"><sub>Morphys „Opernpartie“ (1858), analysiert vom eingebauten Stockfish und in der Web-App geöffnet.</sub></p>

Rechess ist eine Chrome-/Edge-Erweiterung (Manifest V3). Nach einer Partie ersetzt sie den Button *Partieanalyse* auf chess.com durch einen eigenen, analysiert die Partie lokal mit Stockfish und zeigt das Ergebnis direkt auf der normalen chess.com-Seite: Bewertungssymbole auf dem Brett, Pfeil für den besten Zug, Verlauf, Genauigkeit und Zugkategorien. Ein eigenes Dashboard zeigt Statistiken zu deinem Konto.

> **Nicht mit chess.com verbunden.** Rechess ist ein unabhängiges Hobbyprojekt. „Chess.com“ ist eine Marke des jeweiligen Inhabers. Die Erweiterung nutzt nur die öffentliche chess.com-API und die Seiten, die du ohnehin geöffnet hast.

## Schnellstart

- **Ohne Installation:** die [Web-App](https://rechess.pages.dev/app/) öffnen, chess.com- oder Lichess-Namen eingeben, Partie wählen.
- **Als Erweiterung:** siehe [Installation](#installation).
- **Aus dem Quellcode:** Repository klonen, `chrome://extensions` öffnen, Entwicklermodus einschalten, **Entpackte Erweiterung laden**, `extension/` wählen. Es gibt keinen Build-Schritt.

Rechess ist kostenlos, braucht kein Konto, zeigt keine Werbung und analysiert nur beendete Partien.

## Funktionen

- **Analyse auf der echten Partieseite.** Brett, Sounds und Animationen bleiben original. Rechess ergänzt eine Karte in der Seitenleiste und ein kleines Overlay auf dem Brett.
- **Lokale Engine.** Stockfish 19 Lite (WebAssembly) läuft in deinem Browser. Es wird nichts hochgeladen.
- **Zugkategorien** nach dem Vorbild von chess.com: Brillant, Großartig, Theorie, Am besten, Exzellent, Gut, Ungenau, Fehler, Verpasst, Patzer, dazu die Genauigkeit je Spieler.
- **Parallele Analyse.** Mehrere Single-Thread-Engines rechnen verschiedene Stellungen. Drei Stufen (Sparsam, Ausgewogen, Maximal), ein flacher Vorab-Durchgang und ein Stellungs-Cache sparen Zeit.
- **Dashboard** (Klick auf das Symbol in der Leiste oder auf den Eintrag *Rechess* in der chess.com-Seitenleiste):
  - Übersicht deines Kontos: Wertungen, Ergebnisse, Aktivität, Eröffnungen, Wochentage, Spielende, Wertungsziel, aktuelle Form und mehr. Jedes Widget lässt sich ein- und ausschalten, verschieben und breit oder schmal stellen.
  - Tab **Leistung**: deine Patzer, Fehler, verpassten und brillanten Züge als Brettbilder, Genauigkeit je Spielphase, Sprung direkt zum Zug in der Partie.
  - Tab **Training**: Tagesaufgabe, ein Analysebrett für beide Seiten, Aufgaben aus deinen eigenen Fehlern, Eröffnungen und Endspiele, mit täglicher Serie.
  - Partientabelle, automatische Analyse der letzten Partien, Einstellungen (Engine, Tiefe, Stufen), Erklärungen.
  - Schneller Wechsel zwischen mehreren chess.com-Konten, dazu ein Lichess-Konto allein oder neben chess.com.
  - **Take Take Take** geht auch: Partien dort laufen über Lichess. Lichess-Namen eingeben oder den Link zum Take-Take-Take-Profil einfügen; Partielinks von Take Take Take lassen sich direkt analysieren.
  - **Andere Spieler ansehen** auf chess.com oder Lichess: Profil, Wertungen, Statistiken und Partien, die du analysieren kannst wie deine eigenen.
  - Eine kurze geführte Tour beim ersten Besuch.
- **Eigene Züge werden bewertet.** Zieh in der Analyse selbst, und Rechess bewertet deine Variante wie die Partie: Einstufung, Bewertung, besserer Zug und der jetzt beste Zug.
- **Analysen als Link teilen.** Wer den Link öffnet, sieht die komplette Analyse in der Web-App, ganz ohne Konto. Die Analyse steckt im Link selbst, es wird nichts hochgeladen.
- **PGN-Export** mit der Bewertung jedes Zuges, den üblichen Zeichen !/?/?? und dem besseren Zug nach Fehlern.
- **Oberfläche auf Englisch und Deutsch.** Standard ist Englisch, in den Einstellungen wechselst du auf Deutsch. Weitere Sprachen sind als Pull Request willkommen, siehe [Übersetzungen](CONTRIBUTING.md#translations) (auf Englisch).
- **Fair Play von Anfang an.** Rechess funktioniert nur bei beendeten Partien und zeigt nie Bewertungen oder Vorschläge während einer laufenden Partie.

## Web-App

Auf Handy und Tablet brauchst du keine Erweiterung: **[rechess.pages.dev/app](https://rechess.pages.dev/app/)**. Chess.com-Namen eingeben, Partie wählen (oder PGN bzw. Partie-Link einfügen), und Stockfish rechnet auf deinem Gerät. Sie lässt sich zum Startbildschirm hinzufügen, läuft offline und erscheint auf Android im Teilen-Menü. Der Quellcode liegt in [`docs/app`](docs/app); gemeinsamer Code mit der Erweiterung (`core.js`, `i18n.js`, die Übersetzungen und Stockfish) wird mit `node scripts/sync-app.mjs` aus `extension/` kopiert. Führe das nach Änderungen an diesen Dateien aus.

## Sync zwischen Geräten

Einstellungen → Sync hält deine Einstellungen auf jedem Rechner und Browser gleich: alle Einstellungen, der Aufbau der Übersicht mit den Widget-Einstellungen, Wertungsziel, Favoriten, Brett und Ton. Wähle einen Sync-Server aus der Liste (oder trag deinen eigenen ein) und leg ein Konto an; du bekommst eine Konto-ID (`rechess-XXXX-…`), die du als Textdatei speicherst und auf deinen anderen Geräten eingibst. Alles wird im Browser mit einem Schlüssel aus dieser ID verschlüsselt, und der Server sieht nur einen anonymen Token: Er kann nicht lesen, was er speichert, und dieselbe ID funktioniert auf jedem Server. Jeder kann einen Server betreiben (Node.js auf Windows oder Linux, Docker oder Cloudflare Workers): siehe [`server/`](server/README.md), und mit dem Issue-Formular *Add a sync server* kommt er in die Liste.

## Installation

Es gibt noch keinen Store-Eintrag, die Erweiterung wird entpackt geladen.

1. [`rechess-extension.zip`](https://github.com/wladermisch/rechess/releases/latest/download/rechess-extension.zip) aus dem [neuesten Release](https://github.com/wladermisch/rechess/releases/latest) herunterladen und in einen eigenen Ordner entpacken.
2. `chrome://extensions` (oder `edge://extensions`) öffnen und den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und den entpackten Ordner auswählen (darin liegt `manifest.json`).
4. chess.com öffnen und anmelden. Rechess erkennt deinen Benutzernamen automatisch.

**Updates:** Gibt es eine neue Version, zeigt das Dashboard einen Hinweis mit **Jetzt aktualisieren**. Beim ersten Mal den entpackten Ordner auswählen und das Bearbeiten erlauben; Rechess lädt dann das Release, prüft die Prüfsumme, ersetzt die Dateien und startet sich neu. Alternativ die Dateien von Hand ersetzen und auf der Erweiterungskarte auf „Neu laden“ klicken.

## So funktioniert es

1. Bei einer beendeten Partie holt Rechess das PGN aus dem öffentlichen chess.com-Archiv.
2. Ein Hintergrunddokument (Offscreen) betreibt mehrere Stockfish-Worker und bewertet jede Stellung mit zwei Varianten.
3. Züge werden anhand der Änderung der Gewinnwahrscheinlichkeit eingeordnet. Die Genauigkeit nutzt eine an chess.com-Werte angepasste Formel.
4. Das Ergebnis wird in die Seite gezeichnet und lokal für das Dashboard gespeichert.

## Grenzen

- Kategorien und Genauigkeit sind **Näherungen**. Die Formel wurde an 29 chess.com-Analysen angepasst und weicht von diesen im Mittel um etwa 5 Punkte ab; das ist kein unabhängiger Test. Brillant und Großartig sind am unsichersten.
- Nur beendete Partien lassen sich analysieren.
- Die Erweiterung läuft in Chrome und Edge und wird entpackt geladen; einen Store-Eintrag gibt es noch nicht.
- Änderungen an den Seiten von chess.com können die Analyse auf der Seite bis zu einem Update stören.
- Die Oberfläche gibt es auf Englisch und Deutsch.

## Datenschutz

- Einstellungen, Partiestatistiken, Analysen und ein Engine-Cache bleiben im Speicher deines Browsers.
- Keine Analytik, kein Konto. Die Analyse selbst läuft auf deinem Gerät.
- Die Erweiterung fragt Daten bei `chess.com` und `api.chess.com` ab; bei `lichess.org` und `taketaketake.com`, wenn du sie nutzt; und bei GitHub, um nach einer neuen Version zu sehen (höchstens einmal pro Stunde, während das Dashboard genutzt wird) und sie zu laden.
- Nur auf deinen Wunsch: Die größeren Engines werden von `unpkg.com`, `cdn.jsdelivr.net` und `huggingface.co` geladen.
- Sync ist aus, bis du ihn einrichtest. Die Serverliste kommt von `rechess.pages.dev`; deine Einstellungen gehen auf deinem Gerät verschlüsselt an den Server, den du wählst. Er speichert sie unter einem Token und kann sie nicht lesen.
- Die Web-App wird anonym gezählt: Ein Browser meldet einmal, dass er sie nutzt, mit einer Anfrage ohne Inhalt. Ein kleiner Cloudflare-Worker (Quelltext in `worker/`) speichert nur eine Zahl: keine Namen, keine Kennungen, keine IP-Adressen. Die Zahl zählt Browser, nicht Personen, und ist ungefähr.
- Für Take-Take-Take-Links holt derselbe Worker die öffentliche Partie- oder Profilseite für die Web-App (5 Minuten zwischengespeichert).
- Dein Benutzername wird von der chess.com-Seite gelesen, auf der du angemeldet bist. Du kannst ihn auch selbst eintragen.

## Das Projekt unterstützen

Rechess ist kostenlos, sein Quellcode ist offen, und ich baue es in meiner Freizeit. Wenn es dir hilft, kannst du es auf Ko-fi unterstützen:

[![Unterstütze mich auf Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/wladermisch)

**Ziel: 5 $.** Die Veröffentlichung im Chrome Web Store kostet einmalig 5 $ Registrierungsgebühr. Sobald 5 $ an Spenden zusammengekommen sind, bezahle ich sie und veröffentliche Rechess dort, damit jeder es direkt aus dem Store installieren kann, statt es entpackt zu laden.

## Entwicklung

Es gibt keinen Build-Schritt, der Code ist reines JavaScript. Den Aufbau zeigt die [englische README](README.md#development). Tests (Node.js 22.13 oder neuer, ohne Installation):

```sh
node --test 'tests/*.test.mjs'
```

Mithelfen: siehe [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz und Danksagung

Seit Version 1.0.1 ist der Quellcode von Rechess **offen einsehbar** unter der [PolyForm Strict License 1.0.0](https://polyformproject.org/licenses/strict/1.0.0) mit zusätzlichen Erlaubnissen, siehe [LICENSE](LICENSE) (auf Englisch). Kurz: Du darfst Rechess für alles nutzen (auch als Trainer oder Streamer), den Code lesen und Pull Requests oder Übersetzungen schicken. Nicht erlaubt ist, Kopien oder veränderte Versionen zu veröffentlichen, Rechess umzubenennen, zu verkaufen oder hinter eine Bezahlschranke zu stellen. Versionen bis 1.0.0 stehen unter der GNU GPL v3 und bleiben es.

Mitgelieferte Komponenten behalten ihre eigenen Lizenzen, darunter Stockfish (GNU GPL v3), das als eigenständige Engine läuft: siehe [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
