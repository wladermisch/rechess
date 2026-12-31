<p align="center"><img src="extension/icons/logo.svg" width="96" alt="Rechess logo"></p>

<h1 align="center">Rechess</h1>

<p align="center">
Post-game analysis for chess.com that runs on your own machine, plus a dashboard for your account.<br>
<br>
<img alt="Browsers using the web app" src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fkibitz-users.ermisch-wlad.workers.dev%2Fstats&query=%24.users&label=web%20app%20browsers&color=7a88ff"><br>
<a href="https://rechess.pages.dev/">Website</a> · <a href="https://rechess.pages.dev/app/">Web app</a> · <a href="README.de.md">Deutsche Version</a>
</p>

<p align="center"><a href="https://ko-fi.com/wladermisch"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi"></a></p>

<p align="center"><img src="docs/readme-review.webp" width="900" alt="Review of Morphy's Opera Game in the web app: board with best-move marker, accuracy of both players, evaluation graph and move list"></p>

<p align="center"><sub>Morphy's "Opera Game" (1858), analysed by the built-in Stockfish and opened in the web app.</sub></p>

Rechess is a Chrome/Edge extension (Manifest V3). After a game it replaces the *Game Review* button on chess.com with its own, analyses the game locally with Stockfish and shows the result inside the normal chess.com page: classification badges on the board, best-move arrow, evaluation graph, accuracy and move categories. A separate dashboard shows statistics for your account.

> **Not affiliated with chess.com.** Rechess is an independent hobby project. "Chess.com" is a trademark of its owner. The extension only uses the public chess.com API and the pages you already have open.

## Quick start

- **Without installing:** open the [web app](https://rechess.pages.dev/app/), enter a chess.com or Lichess name, pick a game.
- **As an extension:** see [Install](#install).
- **From source:** clone the repository, open `chrome://extensions`, turn on Developer mode, **Load unpacked**, choose `extension/`. There is no build step.

Rechess is free, needs no account, shows no ads and only analyses finished games.

## Features

- **Analysis on the real game page.** The native board, sounds and animations stay. Rechess adds a card to the sidebar and a small overlay on the board.
- **Local engine.** Stockfish 19 Lite (WebAssembly) runs in your browser. Nothing is uploaded.
- **Move categories** modelled on chess.com: Brilliant, Great, Theory, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder, with accuracy per player.
- **Parallel analysis.** A pool of single-thread engines works on different positions. Three presets (Eco, Balanced, Maximum), a quick shallow pass and a position cache save time.
- **Dashboard** (click the toolbar icon or the *Rechess* entry in the chess.com sidebar):
  - Overview of your account: ratings, results, activity, openings, weekdays, how games end, a rating goal, your form and more. Each widget can be turned on or off, dragged into place and made wide or narrow.
  - **Performance** tab: your blunders, mistakes, misses and brilliant moves as board diagrams, accuracy per game phase, jump straight to the move in the game.
  - Quick search with Ctrl + K: pages, settings, your games and other players in one field.
  - **Training** tab: a daily puzzle, an analysis board for both sides, puzzles from your own mistakes, openings and endgames, with a daily streak.
  - Games table, batch analysis of your latest games, settings (engine, depth, presets), explanations.
  - Quick switch between several chess.com accounts, and a Lichess account alone or next to chess.com.
  - **Take Take Take** works too: games there are played on Lichess. Enter your Lichess name or paste your Take Take Take profile link; Take Take Take game links can be analysed directly.
  - **Look up any player** on chess.com or Lichess: profile, ratings, statistics and games, which you can analyse like your own.
  - A short guided tour on the first visit.
- **Your own moves are rated.** Move the pieces yourself during a review and Rechess rates your line like the game: label, evaluation, the better move and the best move now.
- **Share an analysis as a link.** Whoever opens it sees the whole review in the web app, no account needed. The analysis travels inside the link, so nothing is uploaded.
- **PGN export** with the evaluation of every move, the usual !/?/?? signs and the better move after mistakes.
- **English and German interface.** English is the default, switch to German in the settings. More languages are welcome as pull requests, see [Translations](CONTRIBUTING.md#translations).
- **Fair play by design.** Rechess only works on finished games. It never shows evaluations or suggestions during a live game.

## Web app

No extension needed on phones and tablets: **[rechess.pages.dev/app](https://rechess.pages.dev/app/)**. Enter your chess.com name, pick a game (or paste a PGN or game link), and Stockfish runs on your device. It can be installed to the home screen, works offline, and on Android appears in the Share menu. The source is in [`docs/app`](docs/app); code shared with the extension (`core.js`, `i18n.js`, the translations and Stockfish) is copied from `extension/` by `node scripts/sync-app.mjs`, so run that after changing those files.

## Sync between devices

Settings → Sync keeps your settings the same on every computer and browser: all settings, the overview layout with the widget settings, rating goal, favourites, board and sound. Pick a sync server from the list (or enter your own) and create an account; you get an account ID (`rechess-XXXX-…`) to save as a text file and enter on your other devices. Everything is encrypted in the browser with a key derived from that ID, and the server only sees an anonymous token, so it cannot read what it stores and the same ID works on every server. Anyone can run a server (Node.js on Windows or Linux, Docker, or Cloudflare Workers): see [`server/`](server/README.md), and the issue form *Add a sync server* to get it listed.

## Install

There is no store listing yet, so you load it as an unpacked extension.

1. Download [`rechess-extension.zip`](https://github.com/wladermisch/rechess/releases/latest/download/rechess-extension.zip) from the [latest release](https://github.com/wladermisch/rechess/releases/latest) and unpack it into a folder of its own.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unpacked folder (the one that contains `manifest.json`).
4. Open chess.com and sign in. Rechess picks up your username automatically.

**Updates:** when a new version is out, the dashboard shows a notice with **Update now**. The first time, choose the unpacked folder and allow editing; Rechess then downloads the release, checks its checksum, replaces the files and restarts itself. You can also replace the files by hand and click the reload icon on the extension card.

## How it works

1. On a finished game, Rechess fetches the PGN from the public chess.com game archive.
2. A background (offscreen) document runs a pool of Stockfish workers and evaluates every position with two lines.
3. Moves are classified from the change in win probability. Accuracy uses a formula fitted to chess.com values.
4. The result is drawn into the page and stored locally for the dashboard.

## Limits

- Categories and accuracy are **approximations**. The formula was fitted on 29 chess.com reviews and differs from those by about 5 points on average; this is not an independent test. Brilliant and Great are the least reliable categories.
- Only finished games can be analysed.
- The extension runs in Chrome and Edge and is loaded unpacked; it is not in a store yet.
- Changes on chess.com's pages can break the in-page review until Rechess is updated.
- The interface is available in English and German.

## Privacy

- Settings, game statistics, analyses and an engine cache stay in your browser's storage.
- No analytics and no account. The analysis itself runs on your device.
- The extension requests data from `chess.com` and `api.chess.com`; from `lichess.org` and `taketaketake.com` when you use them; and from GitHub to look for a new version (at most once an hour while the dashboard is in use) and to download it.
- Only if you choose to: the larger engines are downloaded from `unpkg.com`, `cdn.jsdelivr.net` and `huggingface.co`.
- Sync is off until you set it up. The server list comes from `rechess.pages.dev`; your settings go to the server you pick, encrypted on your device. The server stores them under a token and cannot read them.
- The web app counts itself anonymously: a browser reports once that it uses it, in a request without any data. A small Cloudflare Worker (source in `worker/`) keeps one number: no names, no IDs, no IP addresses. The number counts browsers, not people, and is approximate.
- For Take Take Take links the web app asks the same worker to fetch the public game or profile page (cached for 5 minutes).
- Your username is read from the chess.com page you are signed in to. You can also enter it by hand.

## Support the project

Rechess is free, its source code is public, and I build it in my spare time. If it helps you, you can support it on Ko-fi:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/wladermisch)

**Goal: $5.** Publishing in the Chrome Web Store costs a one-time registration fee of $5. As soon as $5 in donations has been collected, I will pay it and publish Rechess there, so everyone can install it directly from the store instead of loading it unpacked.

## Development

There is no build step. The code is plain JavaScript.

```
extension/           the extension (MV3, plain JavaScript)
  background.js        service worker
  content.js, inpage.js  button and review card on chess.com
  core.js              move labels, accuracy, key moments, share links
  pool.js, offscreen.* Stockfish worker pool
  dashboard.*          dashboard and statistics
  sync.js              encrypted settings sync
  updater.js           update of the unpacked extension
  locales/, lib/       translations; Stockfish, chess.js
docs/                website and web app (docs/app)
server/              sync server (Node.js or Cloudflare Workers)
worker/              user counter and Take Take Take relay
scripts/sync-app.mjs copies shared code from extension/ to docs/app/
tests/               Node tests for core.js, sync, server and worker
```

Tests (Node.js 22.13 or newer, nothing to install):

```sh
node --test 'tests/*.test.mjs'
```

The [workflow](.github/workflows/build.yml) also checks the syntax and that `docs/app` matches `extension/`. After changing shared files run `node scripts/sync-app.mjs`. Test the extension itself by loading `extension/` unpacked and opening a finished game.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to help, including how to add a language.

## License and credits

Since version 1.0.1 Rechess is **source-available** under the [PolyForm Strict License 1.0.0](https://polyformproject.org/licenses/strict/1.0.0) with additional permissions, see [LICENSE](LICENSE). In short: use it for anything (also coaching or streaming), read the code, and send pull requests or translations, but do not publish copies or changed versions, rebrand it, or sell it or put it behind a paywall. Versions up to 1.0.0 were released under the GNU GPL v3 and stay under it.

Bundled components keep their own licenses, among them Stockfish (GNU GPL v3), which runs as a separate engine: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Built with [Stockfish](https://stockfishchess.org/), [chess.js](https://github.com/jhlywa/chess.js), Bricolage Grotesque and Geist.
