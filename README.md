# Open File chess

A chess site that runs entirely in the browser. You can play against Stockfish, have every move explained in plain English, review finished games, and learn the Sicilian Defense in guided lessons.

It is written in HTML, CSS and plain JavaScript, without a framework, build step or backend. It is a personal learning project: it has been tested locally in Chrome, not in a production environment.

## Features

### Play

![A game against the computer: the coach explains the last two moves next to the board](screenshots/play.png)

- Six computer opponents, from a beginner level to Stockfish at full strength (limited to 0.9 seconds per move)
- Two players on one board, with optional hints and a board that turns to the side to move
- A coach that grades each move and explains it, and an evaluation bar
- Hints, take back, resign, and stepping back through the game
- Moves by drag and drop, by clicking, or with the keyboard

### Game Review

![A reviewed game: a brilliant queen sacrifice, the graph of winning chances and the graded moves](screenshots/review.png)

- Reviews games played on the site, or a pasted PGN that starts from the normal position
- Grades every move (from Brilliant to Blunder), and shows accuracy, a graph of the winning chances and the better move
- Retry a mistake, jump to key moments, or continue the game from any position

### Openings

![A lesson on the Yugoslav Attack: an arrow on the board shows the idea of the move](screenshots/openings.png)

- 29 lessons on the Sicilian Defense, with comments, arrows and highlighted squares
- Practice from memory, random mixed practice and a 10-question quiz
- Explore: play White, and Black answers from the lessons, or with Stockfish once you leave them

### Saved data

Progress, settings and the current game are saved in the browser's Local Storage. There are no accounts, and games are not uploaded.

## Tech stack

| Part         | Used                                                                   |
| ------------ | ---------------------------------------------------------------------- |
| Interface    | HTML, CSS, vanilla JavaScript (classic scripts, one `ChessApp` global) |
| Chess rules  | chess.js 0.10.3                                                        |
| Chess engine | Stockfish.js 18.0.8, lite single-threaded WebAssembly in a Web Worker  |
| Storage      | Local Storage                                                          |
| Tests        | Node.js and Chrome through the DevTools Protocol, no npm packages      |

## Getting started

Nothing has to be installed or built. Download or clone the repository, then serve its folder with any static file server. A server is needed because browsers block the engine when the page is opened straight from disk. The page still opens that way, but without Stockfish.

**Windows:** run `start.bat` (needs [Python](https://www.python.org/)). It starts a local server and opens the site.

**Any system with Python 3:**

```bash
python -m http.server 8765 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8765/index.html>.

The engine (about 7 MB) is loaded the first time it is needed.

## Architecture

The files are loaded in the order below by `index.html`. A file only uses files loaded before it, so there are no circular dependencies; a unit test checks this.

| File                  | Responsibility                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `chess.min.js`        | Chess rules (third party)                                                                     |
| `js/chess-utils.js`   | Shared chess constants and helpers                                                            |
| `data/course.js`      | Lesson content                                                                                |
| `data/library.js`     | List of openings                                                                              |
| `js/engine.js`        | Loads Stockfish, sends it positions, and restarts it if it stops answering                    |
| `js/explain.js`       | Turns moves and scores into plain English                                                     |
| `js/opening-book.js`  | Opening names and known positions                                                             |
| `js/review.js`        | PGN reading, move grades and accuracy                                                         |
| `js/analysis.js`      | Caches engine results and cancels outdated work                                               |
| `js/storage.js`       | Reads and writes Local Storage, including older saved formats                                 |
| `js/state.js`         | All application state, and the only functions that change it                                  |
| `js/board-view.js`    | Board, pieces, evaluation bar and piece dragging                                              |
| `js/ui.js`            | Panel, buttons, messages, dialogs and page events                                             |
| `js/mode-play.js`     | Playing against the computer or with two players                                              |
| `js/mode-review.js`   | Game Review and Retry                                                                         |
| `js/mode-openings.js` | Lessons, practice, quiz and Explore                                                           |
| `app.js`              | Prepares the lessons, connects the modules, draws the screen and handles moves and navigation |

`engine/` holds the Stockfish files.

A user action follows one path:

1. `ui.js` or `board-view.js` receives the event and passes it to `app.js`, which hands it to the current mode.
2. The mode changes the state through a function in `state.js`.
3. `refresh()` draws the screen from the state, then asks the engine for whatever is still missing.

Drawing never changes the state or starts the engine. The three modes do not call each other; they share a small set of functions provided by `app.js`.

### Adding an opening

Write the lessons in a new file with the same format as `data/course.js`, load it in `index.html` before `data/library.js`, and add an entry to `OPENINGS` in `data/library.js`.

### File versions

The scripts and the stylesheet in `index.html` end in `?v=...`, so that a browser never mixes old and new files. After changing any of them, run `node tests/unit.js`: it fails and names the new version to write there.

## Tests

The tests need [Node.js](https://nodejs.org/) (developed with version 22). The two browser suites also need Chrome or Edge. If the browser is not found, set `CHROME_PATH` to its executable.

```bash
node tests/unit.js         # state, saving and module boundaries; no browser
node tests/run.js          # the whole site with a simulated engine, about 1.5 minutes
node tests/real-engine.js  # the site with the real Stockfish, about 1 minute
```

`run.js` compares screens, saved data and engine commands with the recordings in `tests/baseline/`. After an intended change, run it with `--update` and review the difference. Run the browser suites one at a time: a busy computer can make a scenario time out.

## Limitations

- Grades and accuracy will not match other chess sites exactly. The formulas, engine version and thinking time differ.
- The lesson moves are checked for legality, but not every line has been verified with an engine.
- The Sicilian Defense is the only opening so far.
- The heading font comes from Google Fonts. Without a connection to it, the browser uses another font.

## Third-party libraries and credits

- [chess.js](https://github.com/jhlywa/chess.js) 0.10.3 by Jeff Hlywa, BSD 2-Clause License
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) 18.0.8 by Nathan Rugg and Chess.com, GPLv3, based on [Stockfish](https://github.com/official-stockfish/Stockfish) by the Stockfish developers
- [Montserrat](https://github.com/JulietaUla/Montserrat), SIL Open Font License 1.1, loaded from Google Fonts
- The formulas for winning chances and accuracy follow the ones published by [Lichess](https://lichess.org/page/accuracy)

Copyright notices and license terms are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## License

Copyright (c) 2026 Supanat Suwannarat

This project is licensed under the GNU General Public License, version 3 only (SPDX: `GPL-3.0-only`). The full text is in [LICENSE](LICENSE). It comes without any warranty.

The third-party files keep their own licenses, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
