# Third-party notices

This repository contains the two libraries below. Their files are unmodified copies of published releases. The licenses here apply to those files.

## chess.js 0.10.3

- **File:** `chess.min.js`
- **Author:** Jeff Hlywa
- **Source:** <https://github.com/jhlywa/chess.js/tree/v0.10.3>
- **License:** BSD 2-Clause
- **Checked against:** [`chess.min.js` 0.10.3 on cdnjs](https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js), identical (SHA-256 `7aa430df2b9311849040851adef30c4de49f6c8cefdb80645a4262f1f95c445f`)

The minified file contains no copyright notice, so the license is reproduced here in full:

```text
Copyright (c) 2020, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
```

## Stockfish.js 18.0.8 (lite, single-threaded)

- **Files:** `engine/stockfish.js`, `engine/stockfish.wasm`
- **Copyright:** Stockfish.js (c) 2026, Chess.com, LLC. Based on Stockfish (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. Neural networks by Linmiao Xu (linrock); the Stockfish project states that networks are [uploaded by their authors under CC0](https://github.com/official-stockfish/networks#readme).
- **License:** GNU General Public License, version 3. The full text is in [`engine/COPYING.txt`](engine/COPYING.txt).
- **Source code of this version:** <https://github.com/nmrugg/stockfish.js/tree/v18.0.8> (commit `93c994592dcf3b4b21052ab925e9b534df9c0918`), which includes the build script and instructions
- **Original engine:** <https://github.com/official-stockfish/Stockfish>, with its [list of authors](https://github.com/nmrugg/stockfish.js/blob/v18.0.8/AUTHORS)
- **Checked against:** the npm package [`stockfish@18.0.8`](https://www.npmjs.com/package/stockfish/v/18.0.8). Only the file names differ:

| File here               | File in the package                 | SHA-256                                                            |
| ----------------------- | ----------------------------------- | ------------------------------------------------------------------ |
| `engine/stockfish.js`   | `bin/stockfish-18-lite-single.js`   | `5243fd9b276cab7dfe3ad1d43ab9ead73568fac76468c614242977a210c4a391` |
| `engine/stockfish.wasm` | `bin/stockfish-18-lite-single.wasm` | `a8fbc05ec6920b56d7485826dcb02c5ffd2826bcbf751cf973046f237a9096f1` |

Stockfish is distributed without any warranty. Anyone who passes on these files must do so under the GPLv3: keep the notices, include the license text, and give access to the corresponding source code.

## Loaded from the internet, not included here

**Montserrat**, Copyright 2024 The Montserrat.Git Project Authors (<https://github.com/JulietaUla/Montserrat>), is licensed under the [SIL Open Font License 1.1](https://openfontlicense.org). The page loads it from Google Fonts.
