// Injected into the page before any site script runs. Never loaded by the website itself.
// Provides: a fixed random generator, fast timers, a fake Stockfish with constant answers, and helpers for scenarios.
(() => {
  const realTimeout = window.setTimeout.bind(window);
  const sleep = (ms) => new Promise((done) => realTimeout(done, ms));
  const T = (window.__T = {
    log: [],
    errors: [],
    pending: 0,
    busy: 0,
    loading: false,
    fail: '',
    hold: false,
    workers: [],
  });
  addEventListener('error', (e) => T.errors.push(e.message));
  addEventListener('unhandledrejection', (e) =>
    T.errors.push('rejection: ' + (e.reason?.message || e.reason)),
  );
  const realError = console.error.bind(console);
  console.error = (...a) => {
    T.errors.push('console: ' + a.map((x) => x?.message || x).join(' '));
    realError(...a);
  };
  T.sleep = sleep;
  // app.js hands draw() to the loading listener; keep it, so that a test can call it alone
  globalThis.ChessApp = {};
  let analysis;
  Object.defineProperty(ChessApp, 'analysis', {
    get: () => analysis,
    set(module) {
      const listen = module.onLoadingProgress;
      module.onLoadingProgress = (draw) => {
        T.draw = draw;
        listen(draw);
      };
      analysis = module;
    },
  });
  // Two small openings that exist only in tests, added before app.js reads the library
  if (window.__EXTRA_OPENINGS) {
    let book;
    const opening = (id, side, moves, name, pgn) => ({
      id,
      side,
      moves,
      title: name,
      about: 'Test',
      order: [],
      ideas: [],
      units: [
        {
          id: id + '-unit',
          title: name,
          about: 'Test',
          lines: [{ id: id + '-main', name, side, sys: [name], goal: 'test', pgn }],
        },
      ],
    });
    Object.defineProperty(ChessApp, 'openingBook', {
      get: () => book,
      set(module) {
        book = module;
        OPENINGS.push(
          opening(
            'test-french',
            'b',
            'e4 e6',
            'Test French',
            'e4 e6 {Test French move} d4 d5 Nc3 Nf6 Bg5 Be7',
          ),
          opening(
            'test-italian',
            'w',
            'e4 e5 Nf3 Nc6 Bc4',
            'Test Italian',
            'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6',
          ),
        );
      },
    });
  }
  // All of the state as text. Objects get a number the first time, because lessons and openings refer to each other.
  function stateText() {
    const ids = new Map();
    const values = Object.entries(ChessApp.state).filter(
      ([, value]) => typeof value !== 'function',
    );
    return JSON.stringify(Object.fromEntries(values), (key, value) => {
      if (typeof value !== 'object' || !value) return value;
      if (ids.has(value)) return '#' + ids.get(value);
      ids.set(value, ids.size);
      if (value instanceof Map) return { map: [...value] };
      if (value instanceof Set) return { set: [...value] };
      return value;
    });
  }
  // Calls draw() alone and lists everything it touched besides the page
  T.drawEffects = () => {
    const look = () => ({
      state: stateText(),
      engine: T.log.length,
      workers: T.workers.length,
      saved: localStorage.getItem('sicilian'),
      address: location.href,
      timers: T.timers,
    });
    const page = () =>
      [
        'board',
        'ev',
        'p-top',
        'p-bot',
        'name',
        'goal',
        'tabs',
        'say',
        'extra',
        'moves',
        'nav',
        'card',
      ]
        .map((id) => $('#' + id).outerHTML)
        .join('\n');
    const before = look(),
      html = page();
    T.draw();
    T.draw();
    const after = look();
    const changed = Object.keys(before).filter((k) => before[k] !== after[k]);
    if (page() !== html) changed.push('page');
    return changed.length ? 'changed: ' + changed.join(', ') : 'nothing changed';
  };
  // Makes the browser refuse access to Local Storage, as it does when site data is blocked
  T.blockStorage = () =>
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
      },
    });
  if (window.__BLOCK_STORAGE) T.blockStorage();
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  T.hash = hash;
  T.seed = () => {};
  const tracked = new Set();
  if (window.__REAL_ENGINE) {
    // the real engine, but tests can reach the worker
    window.Worker = class extends Worker {
      constructor(url) {
        super(url);
        T.workers.push(this);
      }
    };
  } else fakeEngine();

  function fakeEngine() {
    // ---- fixed randomness and fast timers (long timers keep their length) ----
    let seed = 1;
    T.seed = (n) => (seed = n);
    Math.random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    // Long timers can be fired at once: T.expire(16000) runs every timer of 15 to 16 seconds
    const longTimers = new Map();
    T.expire = async (max) => {
      const due = [...longTimers].filter(([, t]) => t.ms >= 15000 && t.ms <= max);
      for (const [id, t] of due) {
        window.clearTimeout(id);
        t.fn();
      }
      await T.settle();
      return due.map(([, t]) => t.ms);
    };
    window.setTimeout = (fn, ms = 0, ...args) => {
      T.timers = (T.timers || 0) + 1;
      if (ms >= 3000) {
        const id = realTimeout(fn, ms, ...args);
        longTimers.set(id, { fn, ms });
        return id;
      }
      const id = realTimeout(() => {
        tracked.delete(id);
        fn(...args);
      }, ms / 50);
      tracked.add(id);
      return id;
    };
    const realClear = window.clearTimeout.bind(window);
    window.clearTimeout = (id) => {
      tracked.delete(id);
      longTimers.delete(id);
      realClear(id);
    };

    // ---- fake Stockfish ----
    const VALUE = { p: 100, n: 300, b: 310, r: 500, q: 900, k: 0 };
    const cache = new Map();
    // Score of every legal move for the side to move: material, the best capture in reply, and a small constant offset
    function rank(fen) {
      if (cache.has(fen)) return cache.get(fen);
      const g = new Chess(fen),
        us = g.turn();
      let base = 0;
      for (const c of fen.split(' ')[0]) {
        const v = VALUE[c.toLowerCase()];
        if (v) base += (c < 'a' ? 'w' : 'b') === us ? v : -v;
      }
      const out = g
        .moves({ verbose: true })
        .map((m) => {
          g.move(m);
          let cp =
              base +
              (m.captured ? VALUE[m.captured] : 0) +
              (m.promotion ? VALUE[m.promotion] - 100 : 0),
            reply = null,
            take = 0;
          const mate = g.in_checkmate();
          for (const x of g.moves({ verbose: true })) {
            reply ??= x;
            if (!x.captured) continue;
            const back = new Chess(g.fen());
            back.move(x);
            const net =
              VALUE[x.captured] -
              (back.moves({ verbose: true }).some((y) => y.to === x.to) ? VALUE[x.piece] : 0);
            if (net > take) {
              take = net;
              reply = x;
            }
          }
          cp += -take + (hash(g.fen()) % 41) - 20;
          g.undo();
          const uci = (x) => x.from + x.to + (x.promotion || '');
          return { uci: uci(m), pv: [uci(m), ...(reply ? [uci(reply)] : [])].join(' '), cp, mate };
        })
        .sort((a, b) => b.mate - a.mate || b.cp - a.cp || (a.uci < b.uci ? -1 : 1));
      cache.set(fen, out);
      return out;
    }
    window.Worker = class {
      constructor(url) {
        T.log.push('worker ' + String(url).replace(/#.*/, '#blob'));
        if (T.fail === 'worker') T.loading = false;
        if (T.fail === 'worker') throw Error('blocked for the test');
        this.opt = {};
        T.workers.push(this);
        const running = T.workers.filter((w) => !w.terminated).length;
        T.mostWorkers = Math.max(T.mostWorkers || 0, running);
      }
      terminate() {
        this.terminated = true;
      }
      send(data) {
        this.onmessage?.({ data });
      }
      postMessage(text) {
        if (this.dead) return; // a crashed worker never answers
        T.log.push(text);
        if (text === 'uci' && T.fail === 'start') {
          T.loading = false;
          realTimeout(() => this.onerror?.({ message: 'could not start' }), 0);
        } else if (text === 'uci') realTimeout(() => this.send('uciok'), 0);
        else if (text === 'isready')
          realTimeout(() => {
            T.loading = false;
            this.send('readyok');
          }, 0);
        else if (text.startsWith('setoption')) {
          const m = /name (\S+) value (.*)/.exec(text);
          if (m) this.opt[m[1]] = m[2];
        } else if (text.startsWith('position fen ')) this.fen = text.slice(13);
        else if (text === 'stop') {
          if (this.answer) {
            const a = this.answer;
            this.answer = null;
            realTimeout(a, 0);
          }
        } else if (text.startsWith('go')) {
          T.busy++;
          const all = rank(this.fen),
            top = all.slice(0, +this.opt.MultiPV || 1);
          const finish = () => {
            T.busy--;
            const line = (d, i, x) =>
              `info depth ${d} seldepth ${d} multipv ${i + 1} score ${x.mate ? 'mate 1' : 'cp ' + x.cp} nodes 1 nps 1 time 1 pv ${x.pv}`;
            top.forEach((x, i) => this.send(line(7, i, { ...x, cp: x.cp + 15 })));
            top.forEach((x, i) => this.send(line(8, i, x)));
            if (top[0])
              this.send(
                `info depth 9 seldepth 9 multipv 1 score cp 999 lowerbound nodes 1 nps 1 time 1 pv ${top[0].pv}`,
              );
            this.send(
              'bestmove ' + ((this.opt.UCI_LimitStrength === 'true' && all[1]) || all[0])?.uci,
            );
          };
          if (T.hold) this.answer = finish;
          else realTimeout(finish, 0);
        }
      }
    };
    const realFetch = window.fetch.bind(window);
    window.fetch = async (url, options, ...rest) => {
      if (!String(url).endsWith('stockfish.wasm')) return realFetch(url, options, ...rest);
      T.log.push('fetch ' + url);
      if (T.fail === 'fetch') throw Error('no network for the test');
      // half of the file arrives, then nothing more, without any error
      if (T.fail === 'stalls')
        return new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(new Uint8Array(3647706));
              options.signal.addEventListener('abort', () => c.error(options.signal.reason));
            },
          }),
        );
      if (T.fail === 'halfway')
        return new Response(
          new ReadableStream({
            start(c) {
              c.enqueue(new Uint8Array(3647706));
              realTimeout(() => c.error(Error('connection lost')), 5);
            },
          }),
        );
      T.loading = true;
      return new Response(new Blob([new Uint8Array(7295411)]));
    };
  }

  // ---- helpers ----
  const $ = (s) => document.querySelector(s);
  T.$ = $;
  T.settle = async () => {
    for (let quiet = 0, n = 0; quiet < 4; n++) {
      if (n > 4000) throw Error('page never became quiet');
      await sleep(3);
      quiet = tracked.size || T.loading || (T.busy && !T.hold) ? 0 : quiet + 1;
    }
  };
  T.click = async (s) => {
    const e = $(s);
    if (!e) throw Error('missing ' + s);
    if (e.disabled) throw Error('disabled ' + s);
    T.seed(7);
    e.click();
    await T.settle();
  };
  T.tap = (s) =>
    $(`#board [data-s=${s}]`).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  T.move = async (uci) => {
    T.seed(7);
    T.tap(uci.slice(0, 2));
    T.tap(uci.slice(2, 4));
    await T.settle();
  };
  T.moves = async (list) => {
    for (const m of list.split(' ')) await T.move(m);
  };
  T.go = async (h) => {
    T.seed(7);
    if (location.hash === '#' + h) return;
    location.hash = h;
    await sleep(5);
    await T.settle();
  };
  T.key = async (key) => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await T.settle();
  };
  T.toUci = (sans) => {
    const g = new Chess();
    return sans.map((s) => {
      const m = g.move(s);
      return m.from + m.to;
    });
  };
  T.type = (s, text) => {
    $(s).value = text;
    $(s).dispatchEvent(new Event('input', { bubbles: true }));
  };
  const clean = (html) =>
    html.replace(
      /<svg class="(p|ic|mini)"[\s\S]*?<\/svg>/g,
      (x, c) => `<svg ${c} ${hash(x).toString(36)}>`,
    );
  // The position on the board, read from the screen
  const boardFen = () => {
    const at = {};
    for (const b of document.querySelectorAll('#board [data-s]')) {
      const m = /(white|black) (\w+)/.exec(b.getAttribute('aria-label'));
      if (m) {
        const c = m[2] === 'knight' ? 'n' : m[2][0];
        at[b.dataset.s] = m[1] === 'white' ? c.toUpperCase() : c;
      }
    }
    return [8, 7, 6, 5, 4, 3, 2, 1]
      .map((r) =>
        [...'abcdefgh']
          .map((f) => at[f + r] || '1')
          .join('')
          .replace(/1+/g, (x) => x.length),
      )
      .join('/');
  };
  T.snap = () => {
    // a button that was just hidden stays the active element until the next frame
    const active = document.activeElement;
    const focused = active?.getClientRects().length ? active : null;
    const o = {
      hash: location.hash,
      mode: document.body.dataset.mode,
      fen: boardFen(),
      focus: focused?.id || focused?.dataset.s || '',
    };
    o.current = [...document.querySelectorAll('.side [aria-current]')].map((e) => e.id).join();
    o.back = $('#back').hidden ? '' : $('#back').dataset.to;
    o.boardClass = $('#board').className;
    for (const id of [
      'name',
      'goal',
      'tabs',
      'say',
      'extra',
      'moves',
      'nav',
      'p-top',
      'p-bot',
      'board',
    ])
      o[id] = clean($('#' + id).innerHTML);
    o.ev = $('#ev').outerHTML;
    o.card = $('#card').hidden ? '' : clean($('#card').innerHTML);
    o.checks = [...document.querySelectorAll('#panel input')]
      .map((e) => e.id + (e.indeterminate ? '~' : e.checked ? '+' : '-'))
      .join(' ');
    o.text = $('#pgn')?.value;
    try {
      o.saved = localStorage.getItem('sicilian');
    } catch (e) {
      o.saved = e.name;
    }
    // only present while it is shown
    const notice = $('#notice');
    if (notice && !notice.hidden) o.notice = notice.textContent;
    return o;
  };
  // Where the main parts sit on the screen
  T.layout = () => {
    const o = { sideways: document.documentElement.scrollWidth - innerWidth };
    for (const s of [
      '.side',
      '#board',
      '#ev',
      '#p-top',
      '#p-bot',
      '#panel',
      '.top',
      '#tabs',
      '#body',
      '#say',
      '#extra',
      '#moves',
      '#nav',
      '#card',
    ]) {
      const r = $(s).getBoundingClientRect();
      o[s] = [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(' ');
    }
    return o;
  };
})();
