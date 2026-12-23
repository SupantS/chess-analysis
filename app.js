{
  // Pieces
  const base = '<path d="M11 35h23v4.5H11z"/>';
  const P = {
    p: '<path d="M17.5 21h10l-2 3c.6 5 2.500 8 5.500 11H14c3-3 5-6 5.500-11z"/><circle cx="22.5" cy="15" r="6"/>',
    r: '<path d="M12 8h5v4h3.500V8h4v4H28V8h5v9l-4 3v11l3 4H13l3-4V20l-4-3z"/><path d="M16 20h13M16 31h13"/>',
    n: '<path d="M14 35c0-8 5-10 6-15-3 1-5 4-8 5-2 .5-4-2-3-4 2-4 4-7 7-10l1-5 4 3c9 0 14 8 13 26z"/><path d="M24 13c4 3 6 9 6 17"/><circle class="e" cx="17.500" cy="14.500" r="1"/>',
    b: '<path d="M22.5 10c6 4 9 8 9 13 0 3-2 5-4 6l2 6h-14l2-6c-2-1-4-3-4-6 0-5 3-9 9-13z"/><circle cx="22.5" cy="8" r="2.500"/><path d="M22.5 16v8M18.500 20h8M17.500 29h10"/>',
    q: '<path d="M9 13l6 10 1.500-13 6 12 6-12L30 23l6-10-4 22H13z"/><path d="M14 30h17"/><circle cx="9" cy="11.500" r="2.300"/><circle cx="16.500" cy="8.500" r="2.300"/><circle cx="28.500" cy="8.500" r="2.300"/><circle cx="36" cy="11.500" r="2.300"/>',
    k: '<path d="M22.5 4v9M18.500 7.500h8" stroke-width="2.600"/><path d="M22.5 13c-3 0-4 3-3 6-3-4-11-3-11 4 0 4 4 7 6 12h16c2-5 6-8 6-12 0-7-8-8-11-4 1-3 0-6-3-6z"/><path d="M15 30h15M22.5 19v8"/>',
  };
  const $ = (i) => document.getElementById(i),
    F = 'abcdefgh';
  const svg = (p) => {
    const w = p.color === 'w',
      a = w ? '#fbfaf7' : '#45423e',
      s = w ? '#45423e' : '#f1efea';
    return `<svg class="p" viewBox="0 0 45 45" fill="${a}" stroke="${w ? s : '#1b1a18'}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${P[p.type]}${base}${w ? '' : `<g fill="none" stroke="${s}" stroke-width="1.2">${{ p: '', r: '<path d="M17 20h11M17 31h11"/>', n: '<path d="M24 13c4 3 6 9 6 17"/><circle cx="17.5" cy="14.5" r=".8"/>', b: '<path d="M22.5 16v8M18.5 20h8"/>', q: '<path d="M15 30h15"/>', k: '<path d="M16 30h13M22.5 19v8"/>' }[p.type]}</g>`}</svg>`;
  };
  const ic = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    first: ic('<path d="M6 5v14M18 5l-8 7 8 7"/>'),
    prev: ic('<path d="M15 5l-7 7 7 7"/>'),
    next: ic('<path d="M9 5l7 7-7 7"/>'),
    last: ic('<path d="M18 5v14M6 5l8 7-8 7"/>'),
    flip: ic('<path d="M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4"/>'),
  };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    cap = (s) => s && s[0].toUpperCase() + s.slice(1),
    low = (s) => s[0].toLowerCase() + s.slice(1);
  const {
    PIECE_NAMES,
    PIECE_VALUES,
    START_FEN,
    colorName,
    opponent,
    moveNumber,
    positionKey,
    applyUci,
    createMoveRecord,
    buildPath,
  } = ChessApp.utils;
  const { describeScore, formatLine, explainMove } = ChessApp.explain;
  const Engine = ChessApp.engine;
  const OpeningBook = ChessApp.openingBook;
  const Review = ChessApp.review;

  // ---------- opening library ----------
  const parse = (l) => {
    const g = new Chess(),
      m = [];
    for (const x of l.pgn.matchAll(/\{([^}]*)\}|([^\s{}]+)/g)) {
      if (x[1] !== undefined) {
        const c = m[m.length - 1];
        c.marks = [...x[1].matchAll(/@([a-h1-8]+)/g)].map((a) => a[1]);
        c.text = x[1].replace(/\s*@[a-h1-8]+/g, '').trim();
        continue;
      }
      const before = g.fen(),
        r = g.move(x[2]);
      if (!r) {
        console.error('illegal move:', l.id, x[2]);
        break;
      }
      m.push({
        san: r.san,
        from: r.from,
        to: r.to,
        color: r.color,
        before,
        fen: g.fen(),
        text: '',
        marks: [],
        move: r,
      });
    }
    return m;
  };
  const lines = [];
  for (const o of OPENINGS) {
    o.fen = o.moves ? buildPath(o.moves.split(' ')).at(-1).fen : START_FEN;
    o.lines = o.units.flatMap((u) => u.lines);
    o.own = o.lines.filter((l) => l.side === o.side);
    o.book = new Map();
    for (const l of o.lines) {
      l.o = o;
      l.m = parse(l);
      lines.push(l);
      OpeningBook.addLine(l.m.map((m) => m.san));
      // every move the opening teaches in each position, used to mark the quiz
      l.m.forEach((m, i) => {
        if (m.color !== l.side) return;
        const k = l.side + positionKey(m.before);
        if (!o.book.has(k)) o.book.set(k, { l, i, ok: new Set() });
        o.book.get(k).ok.add(m.san);
      });
    }
  }
  // Course tree: position -> moves, from all lessons where the learner plays Black
  const tree = new Map();
  for (const l of lines)
    if (l.side === 'b')
      for (const m of l.m) {
        const k = positionKey(m.before);
        if (!tree.has(k)) tree.set(k, new Map());
        const n = tree.get(k);
        if (!n.has(m.san)) n.set(m.san, { ...m, lines: [] });
        const e = n.get(m.san);
        e.lines.push(l);
        if (m.text.length > e.text.length) {
          e.text = m.text;
          e.marks = m.marks;
        }
      }
  const moves = (f) => [...(tree.get(positionKey(f))?.values() || [])],
    taught = (e) => tree.get(positionKey(e.before))?.get(e.san)?.text || '';
  // Names for the choices: the first level at which they differ
  const names = (opts) => {
    for (let d = 0; d < 3; d++) {
      const t = opts.map((o) =>
        [...new Set(o.lines.map((l) => l.sys?.[d]).filter(Boolean))].join(', '),
      );
      if (t.every(Boolean) && new Set(t).size === t.length) return t;
    }
    return opts.map((o) => [...new Set(o.lines.map((l) => l.sys?.at(-1) || l.name))].join(', '));
  };

  // ---------- computer opponents ----------
  // noise: picks among all moves with that much random error (in 1/100 pawn). elo: Stockfish's own rating limit.
  const BOTS = [
    { p: 'p', name: 'Pawn', lvl: 'Beginner', noise: 240 },
    { p: 'n', name: 'Knight', lvl: 'Casual', noise: 100 },
    { p: 'b', name: 'Bishop', lvl: 'Level 1400', elo: 1400 },
    { p: 'r', name: 'Rook', lvl: 'Level 1800', elo: 1800 },
    { p: 'q', name: 'Queen', lvl: 'Level 2200', elo: 2200 },
    { p: 'k', name: 'King', lvl: 'Full strength' },
  ];

  // ---------- state ----------
  let store = {};
  try {
    store = JSON.parse(localStorage.getItem('sicilian') || '{}') || {};
  } catch {}
  const arr = (x) => (Array.isArray(x) ? x : []);
  const done = new Set(arr(store.done)),
    bests = { sicilian: store.best || 0, ...store.bests },
    chosen = new Set(store.mix ? arr(store.mix) : lines.map((l) => l.id));
  const newPlay = (o) => ({
    path: [],
    at: 0,
    flip: false,
    stage: 'setup',
    bot: null,
    you: 'w',
    over: '',
    old: null,
    ...o,
  });
  const load = () => {
    const s = store.play || (arr(store.free).length ? { m: store.free } : null);
    if (!s) return newPlay();
    const path = buildPath(arr(s.m)),
      bot = BOTS[s.bot] ? s.bot : null;
    return newPlay({
      path,
      at: path.length,
      bot,
      you: s.you === 'b' ? 'b' : 'w',
      over: s.over || '',
      flip: bot !== null && s.you === 'b',
      stage: path.length || s.on ? 'on' : 'setup',
    });
  };
  let play = load(),
    opt = {
      vs: true,
      bot: 1,
      side: 'w',
      coach: true,
      bar: true,
      hint: false,
      flip: false,
      ...store.opt,
    };
  if (!BOTS[opt.bot]) opt.bot = 1;
  if (play.stage === 'setup') play.flip = opt.vs && opt.side === 'b';
  const newRv = (o) => ({
    stage: 'setup',
    path: [],
    at: 0,
    flip: false,
    try: null,
    text: '',
    err: '',
    deep: false,
    from: '',
    ...o,
  });
  let rv = newRv(),
    own = rv,
    O = OPENINGS[0],
    L = lines[0],
    ply = 0,
    mode = 'play',
    sel = null,
    miss = 0,
    errs = 0,
    hint = 0,
    note = null,
    timer = 0,
    quiz = null,
    down = null,
    mix = null,
    game = null,
    promo = null,
    cardOn = false,
    cardOff = '',
    tipU = '',
    shown = '',
    quick = false;
  const save = () => {
    try {
      localStorage.setItem(
        'sicilian',
        JSON.stringify({
          done: [...done],
          best: bests.sicilian,
          bests,
          mix: [...chosen],
          opt,
          play: {
            m: play.path.map((m) => m.san),
            bot: play.bot,
            you: play.you,
            over: play.over,
            on: play.stage === 'on',
          },
        }),
      );
    } catch {}
  };
  const drilling = () => mode === 'drill' || (mode === 'mix' && !!mix?.on),
    cue = () => L.cue || (L.sys || [L.name]).join(' › '),
    pool = () => O.own.filter((l) => chosen.has(l.id));
  const cur = () => (mode === 'quiz' ? quiz.q[quiz.n] : null),
    view = () => (mode === 'play' ? play : mode === 'review' && rv.stage !== 'setup' ? rv : null);
  const vsBot = () => mode === 'play' && play.stage === 'on' && play.bot !== null,
    atEnd = () => play.at === play.path.length;
  const newGo = (o) => ({ path: [], opts: null, job: 0, wait: null, fail: null, ...o });
  // how a finished game ended, or '' while it is still going
  function ended(g) {
    if (g.over) return colorName(g.over) + ' resigned';
    const f = g.path.at(-1)?.fen;
    if (!f) return '';
    const G = new Chess(f);
    if (G.in_checkmate()) return 'Checkmate';
    if (G.in_stalemate()) return 'Stalemate';
    if (G.insufficient_material()) return 'Not enough material';
    if (G.in_draw()) return 'Fifty-move rule';
    const k = positionKey(f);
    return g.path.filter((m) => positionKey(m.fen) === k).length +
      (k === positionKey(START_FEN) ? 1 : 0) >=
      3
      ? 'Threefold repetition'
      : '';
  }
  const winner = (g) =>
    g.over ? opponent(g.over) : ended(g) === 'Checkmate' ? g.path.at(-1).color : '';
  const pos = () => {
    const q = cur();
    if (q) return quiz.ans ? q.l.m[q.i].fen : q.l.m[q.i].before;
    const v = view();
    if (v)
      return v.try ? v.try.fen || v.path[v.at - 1].before : v.at ? v.path[v.at - 1].fen : START_FEN;
    if (mode === 'white') return game.path.at(-1)?.fen || START_FEN;
    if (mode === 'op' || mode === 'plans') return O.fen;
    if (mode === 'learn' || drilling()) return ply ? L.m[ply - 1].fen : START_FEN;
    return START_FEN;
  };
  const target = () => {
    if (promo) return null;
    const q = cur();
    if (q) return quiz.ans ? null : q.l.m[q.i];
    if (mode === 'review') {
      const t = rv.try,
        b = t && rv.out.moves[rv.at - 1].best;
      return t && !t.wait && !t.ok
        ? { color: rv.path[rv.at - 1].color, from: b.slice(0, 2), to: b.slice(2, 4) }
        : null;
    }
    if (mode === 'play') {
      if (play.stage !== 'on' || (atEnd() && ended(play))) return null;
      const G = new Chess(pos()),
        c = G.turn();
      if (G.game_over() || (play.bot !== null && (!atEnd() || c !== play.you))) return null;
      return { color: c, from: tipU.slice(0, 2), to: tipU.slice(2, 4) };
    }
    if (mode === 'white') {
      const g = new Chess(pos());
      return !game.opts && !game.wait && g.turn() === 'w' && !g.game_over() ? { color: 'w' } : null;
    }
    return drilling() && L.m[ply]?.color === L.side ? L.m[ply] : null;
  };

  // ---------- engine helpers: one shared, cached analysis per position ----------
  let epoch = 0,
    engMsg = '';
  const evs = new Map();
  const broken = () =>
    location.protocol === 'file:'
      ? 'Browsers block the engine when the file is opened directly. Open it with start.bat or use the link.'
      : 'Stockfish could not load or finish. Please try again.';
  const engine = () =>
    Engine.load((b) => {
      const p = Math.min(100, Math.round(b / 72954.11)),
        m = `Loading Stockfish ${p}% (7 MB, first time only)`;
      if (m !== engMsg && p % 5 === 0) {
        engMsg = m;
        draw();
      }
    }).then(() => {
      engMsg = '';
    });
  const slot = () => {
    if (evs.size > 600) evs.clear();
  };
  function evalAt(fen, ms = 350) {
    const t = Review.finishedScore(fen);
    if (t) return Promise.resolve(t);
    if (evs.has(fen)) return evs.get(fen).p;
    slot();
    const ep = epoch,
      x = { v: null };
    x.p = (async () => {
      try {
        await engine();
        const r = await Engine.analyse(fen, ms, 2, () => epoch === ep);
        if (epoch !== ep || !r.length) {
          if (evs.get(fen) === x) evs.delete(fen);
          return null;
        }
        x.v = r;
        return r;
      } catch (e) {
        if (evs.get(fen) === x) evs.delete(fen);
        throw e;
      }
    })();
    evs.set(fen, x);
    return x.p;
  }
  // Both sides of a move. If the move looked best but the score drops right after it, the first look was too shallow, so think longer
  async function around(e, ms) {
    let A = await evalAt(e.before, ms);
    const B = A && (await evalAt(e.fen, ms));
    if (!A || !B) return null;
    const gap = () =>
      A[0].uci === e.uci && Math.abs(Review.winChance(A[0].cp) - Review.winChance(B[0].cp)) >= 5;
    if (gap()) {
      const ep = epoch,
        x = await Engine.analyse(e.before, 1300, 2, () => epoch === ep);
      if (epoch !== ep) return null;
      if (x.length) {
        A = x;
        evs.set(e.before, { v: x, p: Promise.resolve(x) });
      }
      A = A.map((y) => ({ ...y }));
      Review.settle(A, B, e);
    }
    return [A, B];
  }
  async function coach(g, i) {
    const e = g.path[i];
    if (!e || e.g || e.gp) return;
    e.gp = true;
    try {
      const r = await around(e);
      if (!r) {
        e.gp = false;
        return;
      }
      e.ev = r;
      e.g = Review.gradeMove(
        e,
        r[0],
        r[1],
        g.path[i - 1],
        g.path[i - 1]?.g,
        OpeningBook.isBookUpTo(g.path, i),
      );
      g.fail = '';
      if (mode === 'play' && play === g) draw();
    } catch (x) {
      console.error(x);
      g.fail = broken();
      if (mode === 'play' && play === g) draw();
    }
  }
  const halt = () => {
    clearTimeout(timer);
    epoch++;
    play.busy = false;
    for (const e of play.path) if (!e.g) e.gp = false;
    if (game) {
      game.job++;
      game.opts = game.wait = game.fail = null;
    }
    if (rv.stage === 'run') {
      const n = newRv({ text: rv.text, deep: rv.deep });
      if (own === rv) own = n;
      rv = n;
    }
    rv.try = null;
    promo = null;
    Engine.stop();
  };

  // ---------- drawing ----------
  const C = {
    brilliant: ['!!', 'Brilliant', 'brilliant'],
    great: ['!', 'Great', 'a great move'],
    best: ['★', 'Best', 'best'],
    excellent: ['+', 'Excellent', 'excellent'],
    good: ['✓', 'Good', 'good'],
    book: ['≡', 'Book', 'a book move'],
    forced: ['→', 'Forced', 'forced'],
    inaccuracy: ['?!', 'Inaccuracy', 'an inaccuracy'],
    mistake: ['?', 'Mistake', 'a mistake'],
    miss: ['×', 'Miss', 'a miss'],
    blunder: ['??', 'Blunder', 'a blunder'],
  };
  const NOTE = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'],
    KEYS = ['brilliant', 'great', 'mistake', 'miss', 'blunder'],
    BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];
  const badge = (c) => `<em class="bd c-${c}" role="img" aria-label="${C[c][1]}">${C[c][0]}</em>`,
    B = (id, t, c = '', d) =>
      `<button class="b ${c}" id="${id}" ${d ? 'disabled' : ''}>${t}</button>`,
    I = (id, n, d) =>
      `<button class="b i" id="${id}" aria-label="${n}" title="${n}" ${d ? 'disabled' : ''}>${IC[id.slice(1)]}</button>`;
  const short = (x) => {
    const a = Math.abs(x.cp);
    return a > 90000
      ? a === 100000
        ? '#'
        : 'M' + (100000 - a)
      : (x.cp < 0 ? '-' : '+') + (a / 100).toFixed(1);
  };
  const say = (b, p, o = {}) => {
    $('say').innerHTML = b
      ? `<div class="ava">${svg({ type: 'n', color: 'w' })}</div><div class="bub ${o.bad ? 'bad' : ''}"><b>${o.c ? badge(o.c) : ''}<span>${esc(b)}</span>${o.ev ? `<span class="chip ${o.ev.cp >= 0 ? 'w' : ''}">${short(o.ev)}</span>` : ''}</b>${esc(p || '')}</div>`
      : '';
  };
  const head = (n, g, back) => {
    $('name').textContent = n;
    $('goal').textContent = g || '';
    $('back').hidden = !back;
    $('back').dataset.to = back || '';
  };
  const tabs = (a, on) => {
    $('tabs').hidden = !a.length;
    $('tabs').innerHTML = a
      .map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k === on}">${t}</button>`)
      .join('');
  };
  function moveList(ms, at, grade, off) {
    let h = '';
    for (let i = 0; i < ms.length; i += 2) {
      h += `<div><span>${i / 2 + 1}.</span>`;
      for (const j of [i, i + 1])
        if (ms[j]) {
          const c = grade?.(j);
          h += `<button data-p="${j + 1}" class="${j + 1 === at ? 'on' : ''}" ${off ? 'disabled' : ''}>${ms[j].san}${c && NOTE.includes(c) ? badge(c) : ''}</button>`;
        }
      h += '</div>';
    }
    $('moves').innerHTML = h;
    const on = $('moves').querySelector('.on');
    $('moves').scrollTop = on ? on.offsetTop - $('moves').offsetTop - 50 : 0;
  }
  const mini = (fen) => {
    const g = new Chess(fen);
    let h =
      '<svg class="mini" viewBox="0 0 8 8" aria-hidden="true"><path fill="#ebecd0" d="M0 0h8v8H0z"/>';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2) h += `<path fill="#739552" d="M${c} ${r}h1v1h-1z"/>`;
        const p = g.get(F[c] + (8 - r));
        if (p) h += svg(p).replace('class="p"', `x="${c}" y="${r}" width="1" height="1"`);
      }
    return h + '</svg>';
  };
  function draw() {
    document.body.dataset.mode = mode;
    const q = cur(),
      fen = pos(),
      g = new Chess(fen),
      t = target(),
      V = view(),
      live = mode === 'play' && opt.coach;
    const flip = V
      ? V.flip
      : q
        ? q.l.side === 'b'
        : mode === 'learn' || mode === 'drill'
          ? L.side === 'b'
          : mode === 'mix' || mode === 'op' || mode === 'plans'
            ? O.side === 'b'
            : false;
    const last = q
      ? quiz.ans
        ? q.l.m[q.i]
        : q.l.m[q.i - 1]
      : V
        ? V.try?.last || V.path[V.at - (V.try ? 2 : 1)]
        : mode === 'white'
          ? game.path.at(-1)
          : mode === 'learn' || drilling()
            ? L.m[ply - 1]
            : null;
    const rated =
        mode === 'review' && V?.stage === 'done' && !V.try && V.at ? V.out.moves[V.at - 1] : null,
      bad = new Map();
    if (rated) bad.set(last.to, rated.c);
    if (live && play.at) {
      const p = play.path[play.at - 2];
      if (play.bot !== null && p?.g && p.color === play.you && last.to !== p.to)
        bad.set(p.to, p.g.c);
      if (last.g) bad.set(last.to, last.g.c);
      coach(play, play.at - 2);
      coach(play, play.at - 1);
    }
    const legal = sel ? g.moves({ square: sel, verbose: true }).map((m) => m.to) : [],
      had = document.activeElement?.dataset?.s;
    let h = '';
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const f = flip ? 7 - c : c,
          k = flip ? r + 1 : 8 - r,
          s = F[f] + k,
          p = g.get(s);
        const cl = [
          (f + k) % 2 ? 'd' : '',
          last && (s === last.from || s === last.to) ? 'last' : '',
          s === sel ? 'sel' : '',
          legal.includes(s) ? 'to' + (p ? ' full' : '') : '',
          t && ((hint > 0 && s === t.from) || (hint > 1 && s === t.to)) ? 'hint' : '',
        ].join(' ');
        h += `<button class="${cl}" data-s="${s}" tabindex="${t ? 0 : -1}" aria-label="${s}${p ? ' ' + (p.color === 'w' ? 'white ' : 'black ') + PIECE_NAMES[p.type] : ''}">${p ? svg(p) : ''}${bad.has(s) ? badge(bad.get(s)) : ''}${c ? '' : `<i class="r">${k}</i>`}${r < 7 ? '' : `<i class="f">${F[f]}</i>`}</button>`;
      }
    const xy = (s) => {
      const f = F.indexOf(s[0]),
        k = +s[1];
      return flip ? [7.5 - f, k - 0.5] : [f + 0.5, 8.5 - k];
    };
    const marks =
        (mode === 'learn' || mode === 'white' || (q && quiz.ans)) && last
          ? last.marks
          : rated && rated.loss
            ? [rated.best.slice(0, 4)]
            : [],
      ac = rated ? '#2f7d1f' : '#e08a00';
    h +=
      `<svg id="arrows" viewBox="0 0 8 8"><defs><marker id="ah" viewBox="0 0 4 4" refX="2.2" refY="2" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L4 2 0 4z" fill="${ac}"/></marker></defs>` +
      marks
        .map((m) => {
          const [x, y] = xy(m);
          if (m.length < 4)
            return `<circle cx="${x}" cy="${y}" r=".44" fill="none" stroke="${ac}" stroke-width=".08"/>`;
          const [a, b] = xy(m.slice(2));
          return `<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${ac}" stroke-width=".14" opacity=".85" marker-end="url(#ah)"/>`;
        })
        .join('') +
      '</svg>';
    $('board').innerHTML = h;
    $('board').className = t ? 'play' : '';
    if (had) $('board').querySelector(`[data-s=${had}]`)?.focus({ preventScroll: true });
    // slide the piece when the board moved forward by one move
    if (
      last &&
      shown === last.before &&
      fen === last.fen &&
      !quick &&
      !matchMedia('(prefers-reduced-motion:reduce)').matches
    ) {
      const [x, y] = xy(last.from),
        [a, b] = xy(last.to),
        e = $('board').querySelector(`[data-s=${last.to}] svg.p`);
      e?.animate(
        [
          { transform: `translate(${(x - a) * 104}%,${(y - b) * 104}%)`, zIndex: 5 },
          { transform: 'none', zIndex: 5 },
        ],
        { duration: 160, easing: 'ease-out' },
      );
    }
    shown = fen;
    quick = false;
    strips(g, flip);
    evalBar(fen, flip, V);
    const sec =
      mode === 'play' || (mode === 'review' && rv.from === 'play')
        ? 'play'
        : mode === 'review' && !rv.from
          ? 'review'
          : 'openings';
    for (const s of ['play', 'review', 'openings'])
      s === sec
        ? $('s-' + s).setAttribute('aria-current', 'page')
        : $('s-' + s).removeAttribute('aria-current');
    $('extra').innerHTML = $('nav').innerHTML = $('moves').innerHTML = '';
    say();
    tabs([]);
    ({
      play: playPanel,
      review: reviewPanel,
      hub: hubPanel,
      op: opPanel,
      plans: plansPanel,
      quiz: quizPanel,
      mix: mixPanel,
      white: whitePanel,
      learn: lessonPanel,
      drill: lessonPanel,
    })[mode](last, t);
    if (promo)
      $('extra').innerHTML =
        '<p class="cap2">Promote the pawn to</p><div class="opts small">' +
        [
          ['q', 'Queen'],
          ['r', 'Rook'],
          ['b', 'Bishop'],
          ['n', 'Knight'],
          ['', 'Cancel'],
        ]
          .map(([k, n]) => `<button data-q="${k}">${n}</button>`)
          .join('') +
        '</div>';
    card();
  }
  // Player names, captured pieces and material difference
  function strips(g, flip) {
    const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1 },
      n = { w: {}, b: {} };
    for (const row of g.fen().split(' ')[0].matchAll(/[a-z]/gi)) {
      const x = row[0],
        c = x < 'a' ? 'w' : 'b',
        k = x.toLowerCase();
      n[c][k] = (n[c][k] || 0) + 1;
    }
    const pts = (c) => Object.keys(FULL).reduce((s, k) => s + PIECE_VALUES[k] * (n[c][k] || 0), 0),
      rn = mode === 'review' ? rv.names || {} : {},
      bot = mode === 'play' ? (play.stage === 'on' ? play.bot : opt.vs ? opt.bot : null) : null,
      me = play.stage === 'on' ? play.you : opt.side === 'b' ? 'b' : 'w';
    const strip = (c) => {
      const foe = opponent(c),
        d = pts(c) - pts(foe),
        b = bot !== null && c !== me ? BOTS[bot] : null,
        nm = b
          ? `${b.name} (${b.lvl.toLowerCase()})`
          : bot !== null
            ? 'You'
            : rn[c] || colorName(c);
      return `<div class="ava">${svg({ type: b ? b.p : 'p', color: c })}</div><div><b>${esc(nm)}</b><div class="cap">${Object.keys(
        FULL,
      )
        .map((k) => svg({ type: k, color: foe }).repeat(Math.max(0, FULL[k] - (n[foe][k] || 0))))
        .join(
          '',
        )}${d > 0 ? `<i>+${d}</i>` : ''}</div></div>${b && play.busy ? '<span class="dot">thinking</span>' : ''}`;
    };
    $('p-top').innerHTML = strip(flip ? 'w' : 'b');
    $('p-bot').innerHTML = strip(flip ? 'b' : 'w');
  }
  function evalBar(fen, flip, V) {
    const el = $('ev');
    let x = null;
    if (mode === 'review' && V?.stage === 'done' && !V.try) x = V.ev[V.at][0];
    else if (mode === 'play' && play.stage === 'on' && opt.bar) {
      x = (Review.finishedScore(fen) || evs.get(fen)?.v || [])[0];
      if (!x && !evs.has(fen) && !play.fail) {
        const p = play;
        evalAt(fen)
          .then((r) => {
            if (r && mode === 'play' && play === p && pos() === fen) bar(r[0], flip);
          })
          .catch((e) => {
            console.error(e);
            if (play === p && !p.fail) {
              p.fail = broken();
              if (mode === 'play') draw();
            }
          });
      } else if (!x && evs.has(fen))
        evs
          .get(fen)
          .p.then((r) => {
            if (r && mode === 'play' && pos() === fen) bar(r[0], flip);
          })
          .catch(() => {});
      if (!x) {
        el.className = 'on ' + (flip ? 'flip' : '');
        return;
      }
    }
    if (!x) {
      el.className = '';
      el.innerHTML = '';
      return;
    }
    bar(x, flip);
  }
  function bar(x, flip) {
    const el = $('ev'),
      w = Review.winChance(x.cp),
      up = x.cp >= 0;
    el.className = 'on ' + (flip ? 'flip' : '');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Evaluation: ' + describeScore(x.cp));
    if (!el.firstChild) el.innerHTML = '<i style="height:50%"></i><b></b>';
    el.offsetHeight;
    el.firstChild.style.height = w.toFixed(1) + '%';
    const b = el.lastChild;
    b.textContent = short(x).replace(/[+-]/, '');
    const low = up !== flip;
    b.style.cssText = (low ? 'bottom:4px;' : 'top:4px;') + 'color:' + (up ? '#262421' : '#fff');
  }

  // ---------- explaining a move ----------
  const state = (x) => (x.uci ? describeScore(x.cp) : x.cp ? 'checkmate' : 'a draw');
  // spoil=false hides how to punish the move (used for the computer's mistakes while you play)
  function describe(path, i, o, A, Bv, spoil = true) {
    const e = path[i],
      prev = path[i - 1]?.move,
      t = [],
      why = (f, u, l) => cap(explainMove(f, u, l)?.reasons.join(', ') || ''),
      dot = (s) => s && s + '.',
      mine = dot(why(e.before, e.uci, prev)),
      course = taught(e),
      best = o.loss ? formatLine(e.before, [o.best], 1) : '';
    if (o.c === 'book') {
      const n = OpeningBook.findName(path.slice(0, i + 1));
      t.push(n ? n + '.' : '', course || mine);
    } else if (BAD.includes(o.c)) {
      if (!spoil) {
        t.push(mine, 'It is not the best move. Look for a strong reply.');
      } else {
        if (o.c === 'miss')
          t.push('The opponent had just slipped, and this move lets the chance go.');
        t.push(
          colorName(e.color) +
            "'s winning chances fall from " +
            Math.round(o.before) +
            '% to ' +
            Math.round(o.after) +
            '%.',
        );
        const r = Bv[0];
        if (r.uci)
          t.push(
            'The problem is ' +
              formatLine(e.fen, [r.uci], 1) +
              '. ' +
              dot(why(e.fen, r.uci, e.move)),
          );
        t.push(
          'Better was ' + best + '. ' + dot(why(e.before, o.best, prev)),
          'Likely line: ' + formatLine(e.before, A[0].pv, 5),
        );
      }
    } else {
      if (o.c === 'brilliant')
        t.push('It lets a piece be taken, yet it is the best move or just as good.');
      if (o.c === 'great') t.push('Every other move is clearly worse.');
      if (o.c === 'forced') t.push('The only legal move.');
      t.push(course || mine);
      if (o.loss && best && spoil) t.push('Stockfish slightly prefers ' + best + '.');
    }
    return t.filter(Boolean).join('\n');
  }

  // ---------- Play ----------
  const sw = (id, on, t, s) =>
    `<label class="sw"><span>${t}<small>${s}</small></span><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
  const both = () => (play.stage === 'on' ? play.bot === null : !opt.vs);
  const switches = () =>
    sw('o-coach', opt.coach, 'Coach', 'Explains every move as you play') +
    sw('o-bar', opt.bar, 'Evaluation bar', 'Shows who is ahead') +
    (both()
      ? sw('o-hint', opt.hint, 'Hints', 'Adds a button that shows a good move') +
        sw('o-flip', opt.flip, 'Auto-flip board', 'Turns the board to the side to move')
      : '');
  // two players with auto-flip: face the side to move (looking back through the game leaves the board alone)
  const turnBoard = () => {
    if (play.stage === 'on' && play.bot === null && opt.flip && atEnd() && !ended(play))
      play.flip = new Chess(pos()).turn() === 'b';
  };
  function playPanel(last) {
    if (play.stage === 'setup') {
      head(
        'Play chess',
        opt.vs ? 'Choose an opponent and start.' : 'Move both sides, on your own or with a friend.',
      );
      tabs(
        [
          ['vs', 'Computer'],
          ['both', 'Two players'],
        ],
        opt.vs ? 'vs' : 'both',
      );
      $('extra').innerHTML =
        '<div class="stack">' +
        (opt.vs
          ? `<div class="bots">${BOTS.map((b, i) => `<button data-bot="${i}" aria-pressed="${i === opt.bot}"><span class="ava">${svg({ type: b.p, color: 'b' })}</span><b>${b.name}</b>${b.lvl}</button>`).join('')}</div><div class="seg" role="group" aria-label="Your color">${[
              ['w', 'White'],
              ['r', 'Random'],
              ['b', 'Black'],
            ]
              .map(
                ([k, n]) =>
                  `<button data-side="${k}" aria-pressed="${opt.side === k}">${n}</button>`,
              )
              .join('')}</div>`
          : '') +
        '<div>' +
        switches() +
        '</div></div>';
      $('nav').innerHTML =
        B('pstart', 'Play', 'go big') + (play.old ? B('pback', 'Restore last game') : '');
      return;
    }
    const n = play.path.length,
      end = ended(play),
      bot = play.bot !== null ? BOTS[play.bot] : null,
      i = play.at - 1,
      name = OpeningBook.findName(play.path.slice(0, play.at)),
      G = new Chess(pos()),
      turn = G.turn();
    head(
      bot ? 'You vs ' + bot.name : 'Two players',
      name || (bot ? bot.lvl : 'Step back at any time to try another line.'),
    );
    const showEnd = end && atEnd();
    let foe = '';
    if (engMsg) say(engMsg, 'You can keep playing while it loads.');
    else if (play.fail) say('Stockfish is not available', play.fail, { bad: true });
    else if (opt.coach) {
      const tell = (j, spoil) => {
        const e = play.path[j];
        if (e.g)
          say(e.san + ' is ' + C[e.g.c][2], describe(play.path, j, e.g, e.ev[0], e.ev[1], spoil), {
            c: e.g.c,
            ev: e.ev[1][0],
            bad: BAD.includes(e.g.c),
          });
        else say(moveNumber(j) + e.san, 'Looking at this move');
      };
      if (!last)
        say(
          bot && play.you === 'b' ? 'Good luck' : colorName(turn) + ' to move',
          bot && play.you === 'b'
            ? bot.name + ' starts.'
            : 'Play a move and I will tell you what I think of it.',
        );
      // in a computer game keep talking about your move, and add the reply underneath
      else if (bot && last.color !== play.you && i > 0) {
        tell(i - 1, true);
        const e = last;
        foe = `<div class="foe">${e.g ? badge(e.g.c) : ''}<div><b>${bot.name} played ${moveNumber(i)}${e.san}</b><br>${e.g ? esc(describe(play.path, i, e.g, e.ev[0], e.ev[1], showEnd)).replace(/\n/g, ' ') : 'Looking at this move'}</div></div>`;
      } else tell(i, !bot || last.color === play.you);
    }
    $('extra').innerHTML =
      foe +
      (tipU && hint
        ? `<p class="cap2" style="margin-top:8px">Hint: ${esc(formatLine(pos(), [tipU], 1))}. ${esc(cap(explainMove(pos(), tipU, last?.move)?.reasons.join(', ') || ''))}.</p>`
        : '') +
      `<div>${switches()}</div>`;
    moveList(play.path, play.at, opt.coach ? (j) => play.path[j].g?.c : null);
    $('nav').innerHTML =
      I('xfirst', 'First move', !play.at) +
      I('xprev', 'Back', !play.at) +
      I('xnext', 'Forward', atEnd()) +
      I('xlast', 'Last move', atEnd()) +
      I('xflip', 'Flip board') +
      (play.fail ? B('pretry', 'Try again', 'go') : '') +
      (end
        ? B('pnew', 'New game') + B('greview', 'Game Review', 'go', n < 2)
        : bot
          ? B('phint', 'Hint', '', !target()) +
            B('pundo', 'Take back', '', n < (play.you === 'w' ? 1 : 2)) +
            B('presign', 'Resign', '', !n)
          : (opt.hint ? B('phint', 'Hint', '', !target()) : '') +
            B('pundo', 'Take back', '', !n) +
            B('pnew', 'New game') +
            B('finish', 'Finish', 'go', n < 2));
  }
  function startPlay() {
    halt();
    const you = opt.vs ? (opt.side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : opt.side) : 'w';
    play = newPlay({ stage: 'on', bot: opt.vs ? opt.bot : null, you, flip: opt.vs && you === 'b' });
    clear();
    save();
    draw();
    botMove();
  }
  // Weak levels choose among all moves with random error, stronger ones use Stockfish's rating limit
  async function botMove() {
    const g = play,
      n = g.path.length,
      fen = g.path.at(-1)?.fen || START_FEN;
    if (
      mode !== 'play' ||
      g.stage !== 'on' ||
      g.bot === null ||
      ended(g) ||
      new Chess(fen).turn() === g.you ||
      g.busy
    )
      return;
    const b = BOTS[g.bot],
      ep = epoch,
      ok = () => play === g && epoch === ep && g.path.length === n && !g.over,
      t0 = Date.now();
    g.busy = true;
    draw();
    try {
      await engine();
      if (!ok()) return;
      if (opt.coach && n) {
        await coach(g, n - 1);
        if (!ok()) return;
        // the engine failed: wait for Try again
        if (g.fail) {
          g.busy = false;
          draw();
          return;
        }
      }
      const r = await Engine.analyse(
        fen,
        b.elo ? 350 : 900,
        b.noise ? 80 : 1,
        ok,
        b.noise ? { depth: 4 } : b.elo ? { elo: b.elo } : {},
      );
      if (!ok()) return;
      let u = r.move;
      if (b.noise) {
        const s = colorName(new Chess(fen).turn()) === 'White' ? 1 : -1,
          rnd = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
        u = r
          .map((x) => [Math.max(-1500, Math.min(1500, s * x.cp)) + b.noise * rnd(), x.uci])
          .sort((a, c) => c[0] - a[0])[0]?.[1];
      }
      const wait = 500 - (Date.now() - t0);
      if (wait > 0) await new Promise((z) => setTimeout(z, wait));
      if (!ok()) return;
      const G = new Chess(fen),
        m = applyUci(G, u || '');
      if (!m) throw Error('no move');
      const end = atEnd();
      g.path.push(createMoveRecord(fen, m, G.fen()));
      if (end) g.at++;
      g.fail = '';
      g.busy = false;
      clear();
      save();
      draw();
    } catch (e) {
      console.error(e);
      if (ok()) {
        g.busy = false;
        g.fail = broken();
        draw();
      }
    }
  }
  function playMove(r) {
    const p = play.path;
    if (p[play.at]?.san !== r.san || play.bot !== null) {
      const b = pos(),
        G = new Chess(b),
        m = G.move(r.san);
      play.path = p.slice(0, play.at);
      play.path.push(createMoveRecord(b, m, G.fen()));
    }
    play.at++;
    turnBoard();
    clear();
    save();
    draw();
    botMove();
  }

  // ---------- the card shown when a game ends ----------
  const played = () =>
      mode === 'play' && play.stage === 'on' ? play : mode === 'white' ? game : null,
    gkey = () =>
      mode +
      played()
        .path.map((m) => m.san)
        .join(' ') +
      (played().over || '');
  function card() {
    const g = played(),
      el = $('card');
    let on = false,
      end = '';
    if (g && !promo && (g.path.length > 1 || g.over)) {
      end = ended(g);
      on = cardOn || (end && (mode === 'white' || atEnd()) && cardOff !== gkey());
    }
    if (!on) {
      el.hidden = true;
      return;
    }
    const was = el.hidden,
      w = winner(g),
      me = mode === 'white' ? 'w' : g.bot !== null ? g.you : '',
      t = !end
        ? 'Game finished'
        : !w
          ? 'Draw'
          : me
            ? w === me
              ? 'You won!'
              : 'You lost'
            : colorName(w) + ' won';
    el.hidden = false;
    el.innerHTML = `<button class="x" id="c-no" aria-label="Close">×</button><h2 id="card-t">${t}</h2><p class="${g.err ? 'bad' : ''}">${g.err ? esc(g.err) : (end ? end + '. ' : '') + (g.path.length > 1 ? 'See which moves were good and where the game turned.' : '')}</p>${g.path.length > 1 ? `<button class="b go big" id="c-yes">${g.err ? 'Try again' : 'Game Review'}</button>` : ''}<button class="b" id="c-new">New game</button>`;
    if (was) ($('c-yes') || $('c-new')).focus({ preventScroll: true });
  }
  function closeCard() {
    const g = played();
    cardOn = false;
    if (g) {
      cardOff = gkey();
      g.err = '';
    }
  }
  function gameReview() {
    const g = played(),
      from = mode;
    if (!g || g.path.length < 2) return;
    closeCard();
    const b = from === 'play' && g.bot !== null ? BOTS[g.bot].name : null,
      nm = b
        ? { [g.you]: 'You', [opponent(g.you)]: b }
        : from === 'white'
          ? { w: 'You', b: 'Course' }
          : null;
    if (g.rv && same(g.rv.path, g.path)) {
      halt();
      mode = 'review';
      rv = g.rv;
      clear();
      draw();
    } else
      startReview(g.path, nm, {
        from,
        flip: !!g.flip && !(from === 'play' && g.bot === null && opt.flip),
      });
  }
  const same = (a, b) => a.length === b.length && a.every((m, i) => m.san === b[i].san);
  // back from an embedded review to the mode it was opened from
  function backToGame() {
    const f = rv.from;
    halt();
    rv = own;
    mode = f;
    clear();
    cardOff = gkey();
    if (f === 'white' && game.path.at(-1)?.color === 'w') reply();
    else {
      draw();
      botMove();
    }
  }

  // ---------- Game Review ----------
  function graph() {
    const W = rv.out.W,
      n = rv.path.length,
      x = (i) => (i / n) * 100;
    return (
      '<div id="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Winning chances over the game; the white area is White"><polygon fill="#fff" points="0,100 ' +
      W.map((w, i) => x(i).toFixed(2) + ',' + (100 - w).toFixed(2)).join(' ') +
      ' 100,100"/><path d="M0 50H100" stroke="#8d8983" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>' +
      rv.out.moves
        .map((m, i) =>
          KEYS.includes(m.c)
            ? `<span class="dot c-${m.c}" style="left:${x(i + 1)}%;top:${Math.max(8, Math.min(92, 100 - W[i + 1]))}%"></span>`
            : '',
        )
        .join('') +
      `<span class="now" style="left:${x(rv.at)}%"></span><span class="tip" hidden></span></div>`
    );
  }
  function reviewPanel() {
    const m = rv.path.length,
      nm = rv.names || {};
    if (rv.stage === 'setup') {
      head('Game Review', 'Paste a game from chess.com or Lichess.');
      if (rv.err) say('Could not review this game', rv.err, { bad: true });
      else
        say(
          'Which game shall we look at?',
          'I check every move, show the good and bad ones, and what to play instead. Games you play here offer a review when they end.',
        );
      $('extra').innerHTML =
        `<label for="pgn">Game PGN</label><textarea id="pgn" rows="7" placeholder="1. e4 c5 2. Nf3 d6 ..." spellcheck="false"></textarea>${sw('spd', rv.deep, 'Deep review', 'About 1 second per position instead of 0.3')}`;
      $('pgn').value = rv.text;
      $('nav').innerHTML = B('rvpgn', 'Start review', 'go big');
      return;
    }
    head(
      'Game Review',
      [
        nm.w || nm.b ? (nm.w || 'White') + ' vs ' + (nm.b || 'Black') : '',
        OpeningBook.findName(rv.path),
      ]
        .filter(Boolean)
        .join(' · ') || Math.ceil(m / 2) + ' moves',
      rv.from ? 'game' : '',
    );
    if (rv.stage === 'run') {
      say('Reviewing the game', engMsg || rv.msg);
      $('extra').innerHTML =
        `<div class="bar" role="progressbar" aria-label="Progress" aria-valuenow="${rv.pct}"><i style="width:${rv.pct}%"></i></div>`;
      moveList(rv.path, rv.at, null, true);
      $('nav').innerHTML = B('rvstop', 'Cancel');
      return;
    }
    const i = rv.at - 1,
      o = rv.out.moves[i],
      t = rv.try;
    if (t) {
      say(
        t.msg ? t.msg[0] : 'Find a better move than ' + rv.path[i].san,
        t.msg ? t.msg[1] : 'You play ' + colorName(rv.path[i].color) + '. Move on the board.',
        { bad: t.msg?.[2], c: t.ok ? 'best' : '' },
      );
      $('nav').innerHTML = t.ok
        ? B('rvkey', 'Next key moment') + B('rvshow', 'Back to review', 'go')
        : B('hint', 'Hint', '', t.wait) + B('rvshow', 'Show the answer');
      return;
    }
    const a = rv.out.acc,
      f = (x) => (x === null ? '-' : x.toFixed(1)),
      more = rv.out.moves.some((x, j) => j >= rv.at && KEYS.includes(x.c)),
      ctl =
        I('xfirst', 'First move', !rv.at) +
        I('xprev', 'Back', !rv.at) +
        I('xnext', 'Forward', rv.at >= m) +
        I('xlast', 'Last move', rv.at >= m) +
        I('xflip', 'Flip board');
    if (!rv.at) {
      const worst = rv.out.moves.reduce(
          (b, x, j) => (x.loss > (b < 0 ? 9.99 : rv.out.moves[b].loss) ? j : b),
          -1,
        ),
        cnt = (c, s) => rv.out.moves.filter((x, j) => x.c === c && rv.path[j].color === s).length;
      say(
        'Here is how the game went',
        (worst < 0
          ? 'No clear mistakes in this game.'
          : 'The biggest turning point was ' +
            moveNumber(worst) +
            rv.path[worst].san +
            ' by ' +
            colorName(rv.path[worst].color) +
            '.') +
          '\nFinal position: ' +
          state(rv.ev[m][0]) +
          '.',
      );
      $('extra').innerHTML =
        graph() +
        `<table class="sum" style="margin-top:10px"><thead><tr><th></th><th scope="col">${esc(nm.w || 'White')}</th><th scope="col">${esc(nm.b || 'Black')}</th></tr></thead><tbody><tr class="acc"><th scope="row">Accuracy</th><td><b>${f(a.w)}</b></td><td><b class="k">${f(a.b)}</b></td></tr>` +
        Object.keys(C)
          .map((c) => [c, cnt(c, 'w'), cnt(c, 'b')])
          .filter((x) => x[1] + x[2])
          .map(
            ([c, w, b]) =>
              `<tr><th scope="row"><span>${badge(c)}${C[c][1]}</span></th><td>${w}</td><td>${b}</td></tr>`,
          )
          .join('') +
        '</tbody></table>';
      $('nav').innerHTML =
        B('vnext', 'Start', 'go big') +
        (rv.from ? B('rvback', 'Back to game') : B('rvnew', 'Review another game')) +
        B('rvkey', 'Key moments', '', !more);
      return;
    }
    say(rv.path[i].san + ' is ' + C[o.c][2], describe(rv.path, i, o, rv.ev[i], rv.ev[i + 1]), {
      c: o.c,
      ev: rv.ev[i + 1][0],
      bad: BAD.includes(o.c),
    });
    $('extra').innerHTML =
      graph() +
      (o.loss
        ? '<p class="cap2" style="margin-top:6px">The green arrow is the best move in the position before this one.</p>'
        : '');
    moveList(rv.path, rv.at, (j) => rv.out.moves[j].c);
    $('nav').innerHTML =
      ctl +
      (BAD.includes(o.c) ? B('rvtry', 'Retry', 'go') : '') +
      B('rvkey', 'Next key moment', BAD.includes(o.c) ? '' : 'go', !more) +
      B('rvsum', 'Summary') +
      (rv.from === 'white' ? '' : B('rvcont', 'Play from here'));
  }
  async function startReview(path, names, o = {}) {
    halt();
    mode = 'review';
    quiz = mix = null;
    if (o.from !== 'white') game = null;
    clear();
    const me = (rv = newRv({
        stage: 'run',
        path: buildPath(path.map((m) => m.san)),
        names,
        pct: 0,
        text: rv.text,
        deep: rv.deep,
        msg: 'Getting Stockfish ready',
        ...o,
      })),
      ep = epoch,
      live = () => rv === me && epoch === ep,
      n = me.path.length;
    me.at = n;
    if (!me.from) own = me;
    draw();
    try {
      await engine();
      const ev = [],
        ms = me.deep ? 1000 : 300;
      if (me.deep) evs.clear();
      // from the last move to the first, so the engine can reuse what it already worked out
      for (let i = n; i >= 0; i--) {
        if (!live()) return;
        me.msg = `Checked ${n - i} of ${n + 1} positions`;
        me.pct = Math.round(((n - i) / (n + 1)) * 100);
        draw();
        if (i === n) {
          const r = await evalAt(me.path[n - 1].fen, ms);
          if (!live()) return;
          if (!r) throw Error('no result');
          ev[n] = r;
        } else {
          const r = await around(me.path[i], ms);
          if (!live()) return;
          if (!r) throw Error('no result ' + i);
          ev[i] = r[0];
        }
      }
      me.ev = ev;
      me.out = Review.reviewGame(me.path, ev);
      me.stage = 'done';
      me.at = 0;
      if (me.from) (me.from === 'play' ? play : game).rv = me;
      clear();
      draw();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      if (me.from) {
        (me.from === 'play' ? play : game).err = broken();
        backToGame();
        cardOn = true;
        card();
        return;
      }
      rv = own = newRv({ text: me.text, deep: me.deep, err: broken() });
      draw();
    }
  }
  // Retry a mistake: the best move passes at once, the engine compares any other move
  async function retry(r) {
    const me = rv,
      t = me.try,
      i = me.at - 1,
      e = me.path[i],
      o = me.out.moves[i],
      uci = r.from + r.to + (r.promotion || ''),
      g = new Chess(e.before),
      m = g.move(r.san),
      fen = g.fen(),
      ep = epoch,
      live = () => rv === me && me.try === t && epoch === ep;
    clear();
    const good = (h, x) => {
        t.ok = true;
        t.fen = fen;
        t.last = createMoveRecord(e.before, m, fen);
        t.msg = [h, x];
      },
      why = cap(explainMove(e.before, uci, me.path[i - 1]?.move).reasons.join(', ')) + '.';
    if (uci === o.best) good('Correct: ' + r.san, why);
    else if (uci === e.uci) t.msg = [r.san + ' was played in the game', 'Try another move.', true];
    else {
      t.wait = true;
      t.msg = ['Checking ' + r.san, 'One moment.'];
      draw();
      try {
        const a = await evalAt(fen, 600);
        if (!live()) return;
        if (!a) throw Error('no result');
        const w = Review.winChance(a[0].cp),
          loss = o.before - (e.color === 'w' ? w : 100 - w),
          best = formatLine(e.before, [o.best], 1);
        if (loss < 5)
          good(
            r.san + ' works',
            why +
              (loss < 2
                ? "\nAs good as Stockfish's choice."
                : '\n' + best + ' is slightly better.'),
          );
        else
          t.msg = [
            r.san + ' is not it',
            a[0].uci
              ? colorName(opponent(e.color)) +
                ' answers ' +
                formatLine(fen, [a[0].uci], 1) +
                '. ' +
                cap(explainMove(fen, a[0].uci, m).reasons.join(', ')) +
                '.'
              : 'This move leads to a draw.',
            true,
          ];
      } catch (x) {
        console.error(x);
        if (!live()) return;
        t.msg = ['Could not check this move', broken(), true];
      }
      t.wait = false;
    }
    draw();
  }

  // ---------- Openings ----------
  const learned = (o) => o.lines.filter((l) => done.has(l.id)).length,
    prog = (o) =>
      `<div class="bar" role="img" aria-label="${learned(o)} of ${o.lines.length} lessons learned"><i style="width:${(learned(o) / o.lines.length) * 100}%"></i></div>`;
  const OPTABS = () => [
    ['op', 'Lessons'],
    ['mix', 'Random'],
    ...(O.side === 'b' ? [['white', 'Explore']] : []),
    ['quiz', 'Quiz'],
    ['plans', 'Plans'],
  ];
  function hubPanel() {
    head('Openings', 'Pick an opening to learn.');
    $('extra').innerHTML =
      '<div class="stack">' +
      OPENINGS.map(
        (o) =>
          `<button class="op" data-op="${o.id}">${mini(o.fen)}<div><h3>${o.title}</h3><p>${o.about}</p>${prog(o)}<p>${learned(o)} of ${o.lines.length} lessons learned</p></div></button>`,
      ).join('') +
      '</div>';
  }
  function opPanel() {
    head(
      O.title,
      `${learned(O)} of ${O.lines.length} lessons learned` +
        (bests[O.id] ? `, best quiz score ${bests[O.id]}/10` : ''),
      'hub',
    );
    tabs(OPTABS(), 'op');
    const y = opPanel.y || 0;
    $('extra').innerHTML =
      '<div class="stack">' +
      O.units
        .map(
          (u) =>
            `<div class="unit"><h3>${u.title}</h3><p>${u.about}</p><div class="opts">${u.lines.map((l) => `<button data-l="${l.id}">${l.name}${done.has(l.id) ? '<em>✓ Learned</em>' : ''}</button>`).join('')}</div>${u.guide ? `<details><summary>Plans in this line</summary><div class="notes">${u.guide.map(([h, t]) => `<div><h4>${h}</h4><p>${cap(t)}</p></div>`).join('')}</div></details>` : ''}</div>`,
        )
        .join('') +
      '</div>';
    const nx = O.lines.find((l) => !done.has(l.id));
    $('nav').innerHTML =
      (nx
        ? B('opnext', 'Continue: ' + nx.name, 'go')
        : B('mixgo', 'Practice at random', 'go', !pool().length)) + B('reset', 'Reset progress');
  }
  function plansPanel() {
    head(O.title, 'What to aim for in the middlegame, and how to study.', 'hub');
    tabs(OPTABS(), 'plans');
    $('extra').innerHTML =
      '<div class="notes" style="padding:0">' +
      O.ideas.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
      '<h3 style="font-size:17px">Suggested order</h3>' +
      O.order.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
      '</div>';
  }
  function lessonPanel(last, t) {
    const end = ply >= L.m.length,
      M = mode === 'mix',
      dr = drilling(),
      slips = errs === 1 ? '1 mistake' : errs + ' mistakes';
    head(
      M ? (end ? `Round ${mix.n}: ${L.name}` : `Random round ${mix.n}`) : L.name,
      M ? `This round, play: ${cue()}` : L.goal,
      'op',
    );
    if (!M)
      tabs(
        [
          ['learn', 'Learn'],
          ['drill', 'Practice'],
        ],
        mode,
      );
    if (note) say(note[0], note[1], { bad: note[2] });
    else if (M && end)
      say(
        errs ? `Round over, ${slips}` : 'Round over, no mistakes',
        `Clean rounds: ${mix.clean} of ${mix.n}. ` + (last.text || ''),
      );
    else if (dr && end)
      say(
        errs ? `Lesson over, ${slips}` : 'Lesson over, no mistakes',
        (last.text ? last.text + ' ' : '') +
          (errs ? 'Try once more for a clean run.' : 'You are ready for the next lesson.'),
      );
    else if (!ply)
      say(
        dr ? `You play ${colorName(L.side)}` : 'Start the lesson',
        dr
          ? 'Play the moves from memory. The other side moves by itself.'
          : 'Press Next, or use the left and right arrow keys.',
      );
    else
      say(
        moveNumber(ply - 1) + last.san,
        (last.text || (dr ? '' : 'Main-line move.')) + (t ? ' Your move.' : ''),
      );
    moveList(dr ? L.m.slice(0, ply) : L.m, ply, null, dr);
    $('nav').innerHTML =
      mode === 'learn'
        ? I('xfirst', 'Start over', !ply) +
          I('xprev', 'Previous', !ply) +
          (end ? B('todrill', 'Practice this lesson', 'go') : B('vnext', 'Next', 'go'))
        : M
          ? B('setup', 'Choose lessons') +
            (end ? B('mixgo', 'Next round', 'go') : B('hint', 'Hint', '', !t))
          : B('restart', 'Start over') +
            (end ? B('nextl', 'Next lesson', 'go') : B('hint', 'Hint', '', !t));
  }
  function quizPanel() {
    const q = cur();
    head(
      q ? `Question ${quiz.n + 1} of ${quiz.q.length}` : 'Quiz result',
      q
        ? `You play ${colorName(q.l.side)} in ${q.l.name}`
        : `Your best score is ${bests[O.id] || 0}`,
      'op',
    );
    if (!q) {
      say(
        `${quiz.score} out of ${quiz.q.length}`,
        quiz.score >= 8
          ? 'Passed. You know the main lines well, so try adding a new one.'
          : 'Practice the lessons you missed, then try again.',
      );
      $('nav').innerHTML = B('again', 'New quiz', 'go') + B('toop', 'Back to lessons');
      return;
    }
    if (quiz.ans)
      say(
        quiz.right ? `Correct: ${quiz.ans}` : `The answer is ${q.l.m[q.i].san}`,
        (quiz.right && quiz.ans !== q.l.m[q.i].san
          ? `This lesson plays ${q.l.m[q.i].san}, but your move is also in the course. `
          : '') + q.l.m[q.i].text,
        { bad: !quiz.right },
      );
    else
      say(
        'What is the best move?',
        (q.i ? `Your opponent just played ${moveNumber(q.i - 1)}${q.l.m[q.i - 1].san}. ` : '') +
          'Play it on the board. You get one try.',
      );
    $('nav').innerHTML = quiz.ans
      ? B('qn', quiz.n + 1 < quiz.q.length ? 'Next question' : 'See result', 'go big')
      : B('qs', 'Show the answer');
  }
  function mixPanel(last, t) {
    if (mix.on) return lessonPanel(last, t);
    const c = pool().length;
    head(
      O.title,
      `You play ${colorName(O.side)}. The site picks a random line and plays the other side.`,
      'hub',
    );
    tabs(OPTABS(), 'mix');
    say(
      `${c} of ${O.own.length} lessons selected`,
      'Each round tells you which line to play, but not what your opponent will do.',
    );
    $('extra').innerHTML =
      '<div id="pick">' +
      O.units
        .map((u) => {
          const a = u.lines.filter((l) => l.side === O.side);
          return a.length
            ? `<fieldset><label class="u"><input type="checkbox" id="u-${u.id}" ${a.every((l) => chosen.has(l.id)) ? 'checked' : ''}>${u.title}</label>${a.map((l) => `<label class="l"><input type="checkbox" id="m-${l.id}" ${chosen.has(l.id) ? 'checked' : ''}>${l.name}</label>`).join('')}</fieldset>`
            : '';
        })
        .join('') +
      '</div>';
    for (const u of O.units) {
      const a = u.lines.filter((l) => l.side === O.side),
        k = a.filter((l) => chosen.has(l.id)).length;
      if ($('u-' + u.id)) $('u-' + u.id).indeterminate = k > 0 && k < a.length;
    }
    $('nav').innerHTML =
      B('mall', 'All') +
      B('mnone', 'None') +
      B('mnew', 'Not learned yet') +
      B('mixgo', 'Start', 'go big', !c);
  }
  function mixNext() {
    if (!mix) mix = { on: false, n: 0, clean: 0, bag: [] };
    if (!mix.bag.length) {
      const prev = L;
      mix.bag = pool();
      shuffle(mix.bag);
      if (mix.n && mix.bag.length > 1 && mix.bag.at(-1) === prev) mix.bag.unshift(mix.bag.pop());
    }
    mode = 'mix';
    L = mix.bag.pop();
    mix.on = true;
    mix.n++;
    ply = errs = 0;
    clear();
    draw();
    auto();
  }
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  };

  // ---------- Explore: you play White, Black answers from the course or Stockfish ----------
  function whitePanel(last) {
    const g = game,
      o = g.opts,
      n = g.path.length,
      w = g.path[n - 2],
      mine = last?.color === 'w',
      next = !o && !mine ? moves(pos()) : [],
      end = ended(g);
    head(
      O.title,
      'You play White. Black answers from the course when it can, and Stockfish answers the rest.',
      'hub',
    );
    tabs(OPTABS(), 'white');
    const wt = w?.off && w.text ? w.text + '\n' : '',
      tail =
        next.length || end || last?.eng || !last
          ? ''
          : '\nThat is the end of this course line. Keep playing and Stockfish will answer.';
    if (end) say(moveNumber(n - 1) + last.san + ', ' + low(end), last.text);
    else if (g.fail) say('Stockfish is not available', g.fail, { bad: true });
    else if (o)
      say(
        `${moveNumber(n - 1)}${last.san}: Black has ${o.length} good answers`,
        (last.text ? last.text + '\n' : '') +
          (o[0].eng
            ? 'Stockfish rates these about the same. Which one should Black play?'
            : 'Which line should Black play?'),
      );
    else if (!last) say('Play any White move', 'Use the board, or pick a move below.');
    else if (mine)
      say(
        moveNumber(n - 1) + last.san,
        g.wait ? engMsg || g.wait : last.text || 'Black is thinking',
      );
    else
      say(
        'Black plays ' + moveNumber(n - 1) + last.san,
        wt + (last.text || 'Main-line move.') + tail,
      );
    if (o) {
      const t = o[0].eng ? o.map((m) => m.score) : names(o);
      $('extra').innerHTML =
        `<div class="opts">${o.map((m, i) => `<button data-o="${i}"><b>${moveNumber(n)}${m.san}: ${esc(t[i])}</b>${esc(m.text)}</button>`).join('')}</div>`;
    } else if (next.length)
      $('extra').innerHTML =
        `<p class="cap2" style="margin-bottom:6px">White moves covered in the course</p><div class="opts small">${next.map((m) => `<button data-w="${m.san}">${m.san}</button>`).join('')}</div>`;
    moveList(g.path, n, null, true);
    $('nav').innerHTML =
      (g.fail ? B('wretry', 'Try again', 'go') : '') +
      B('wnew', 'New game', '', !n) +
      B('wundo', 'Take back', '', !n) +
      (end ? B('greview', 'Game Review', 'go', n < 2) : B('finish', 'Finish', 'go', n < 2));
  }
  function reply() {
    halt();
    const o = moves(pos());
    if (ended(game)) {
      draw();
      return;
    }
    if (o.length > 1) game.opts = o;
    else if (o.length)
      timer = setTimeout(() => {
        game.path.push(o[0]);
        clear();
        draw();
      }, 700);
    else {
      ask();
      return;
    }
    draw();
  }
  // Stockfish answers for Black: rate White's last move first, then find up to 3 replies with close scores
  async function ask() {
    const g = game,
      job = g.job,
      live = () => game === g && g.job === job,
      last = g.path.at(-1);
    g.wait = 'Getting Stockfish ready';
    draw();
    try {
      await engine();
      if (!live()) return;
      g.wait = 'This move is not in the course. Stockfish is thinking for Black.';
      draw();
      const [was] = await Engine.analyse(last.before, 600, 1, live);
      if (!live()) return;
      const res = await Engine.analyse(last.fen, 1300, 3, live);
      if (!live()) return;
      if (!res.length) throw Error('no move');
      const loss = was ? was.cp - res[0].cp : 0,
        best = was && formatLine(last.before, was.pv, 1);
      if (last.off)
        last.text =
          (loss >= 50 && was.uci !== last.from + last.to
            ? `This White move is a mistake. ${best} is better. `
            : '') + `Evaluation: ${describeScore(res[0].cp)}.`;
      const o = res
        .filter((x) => (Math.abs(x.cp) < 90000 ? x.cp - res[0].cp <= 25 : x === res[0]))
        .map((x) => {
          const e = explainMove(last.fen, x.uci, last.move),
            l = formatLine(last.fen, x.pv, 5);
          return {
            san: e.move.san,
            from: e.move.from,
            to: e.move.to,
            color: 'b',
            before: last.fen,
            fen: e.fenAfter,
            marks: [],
            eng: true,
            move: e.move,
            score: describeScore(x.cp),
            text: cap(e.reasons.join(', ')) + '.' + (x.pv.length > 1 ? ` Likely line: ${l}` : ''),
          };
        });
      g.wait = null;
      if (o.length > 1) g.opts = o;
      else g.path.push(o[0]);
      clear();
      draw();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      g.wait = null;
      g.fail = broken() + ' You can also take back and play a course move.';
      draw();
    }
  }
  function white(mv) {
    const before = pos();
    let e = moves(before).find((m) => m.san === mv.san);
    if (!e) {
      const g = new Chess(before),
        m = g.move(mv.san);
      e = {
        san: m.san,
        from: m.from,
        to: m.to,
        color: 'w',
        before,
        fen: g.fen(),
        text: '',
        marks: [],
        off: true,
        move: m,
      };
    }
    game.path.push(e);
    clear();
    reply();
  }

  // ---------- moving pieces ----------
  const clear = () => {
    sel = promo = null;
    cardOn = false;
    hint = miss = 0;
    note = null;
    tipU = '';
  };
  function auto() {
    clearTimeout(timer);
    if (!drilling()) return;
    if (ply >= L.m.length) {
      if (!errs) {
        if (mode === 'mix') mix.clean++;
        if (!done.has(L.id)) {
          done.add(L.id);
          save();
        }
        draw();
      }
      return;
    }
    if (L.m[ply].color !== L.side)
      timer = setTimeout(
        () => {
          ply++;
          clear();
          draw();
          auto();
        },
        ply ? 650 : 350,
      );
  }
  function answer(san) {
    const q = cur();
    quiz.ans = san || '-';
    quiz.right = !!san && q.ok.has(san);
    if (quiz.right) quiz.score++;
    clear();
    draw();
  }
  function tryMove(from, to, up) {
    const t = target(),
      g = new Chess(pos()),
      r = g.move({ from, to, promotion: up || 'q' });
    if (!t || !r) return false;
    sel = null;
    if (r.promotion && !up && /white|play|review/.test(mode)) {
      promo = [from, to];
      draw();
      return true;
    }
    if (mode === 'quiz') {
      answer(r.san);
      return true;
    }
    if (mode === 'play') {
      playMove(r);
      return true;
    }
    if (mode === 'review') {
      retry(r);
      return true;
    }
    if (mode === 'white') {
      white(r);
      return true;
    }
    if (r.san === t.san) {
      ply++;
      clear();
      draw();
      auto();
      return true;
    }
    const also = O.book.get(L.side + positionKey(t.before))?.ok.has(r.san);
    if (!also) {
      errs++;
      miss++;
      if (miss > 1) hint = Math.max(hint, 1);
      if (miss > 2) hint = 2;
    }
    note = also
      ? [
          `${r.san} is also playable`,
          'It belongs to another lesson, but ' +
            (mode === 'mix' ? `this round is ${cue()}` : 'this lesson uses a different move') +
            '. Try again.',
        ]
      : [
          `${r.san} is not the course move`,
          miss > 1
            ? 'The square with the red frame is a hint.'
            : mode === 'mix'
              ? `Try again. This round, play ${cue()}.`
              : 'Try again. Remember the plan: ' + L.goal + '.',
          true,
        ];
    draw();
    return true;
  }
  function pick(s) {
    const t = target();
    if (!t) return;
    if (sel && sel !== s && tryMove(sel, s)) return;
    const p = new Chess(pos()).get(s);
    sel = p && p.color === t.color && sel !== s ? s : null;
    draw();
  }
  const at = (e) =>
    document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#board button')?.dataset.s;
  const drop = () => {
      $('ghost')?.remove();
      $('board').querySelector('.lift')?.classList.remove('lift');
    },
    drag = (e) => {
      const g = $('ghost');
      if (g) g.style.transform = `translate(${e.clientX - g.w / 2}px,${e.clientY - g.w / 2}px)`;
    };
  $('board').addEventListener('pointerdown', (e) => {
    if (e.button || !target()) return;
    const s = at(e);
    if (!s) return;
    e.preventDefault();
    const again = sel === s;
    down = { s, again };
    if (!again) pick(s);
    if (sel === s) {
      const b = $('board').querySelector(`[data-s=${s}]`),
        p = b.querySelector('svg.p'),
        w = b.getBoundingClientRect().width,
        g = document.createElement('div');
      g.id = 'ghost';
      g.w = w;
      g.style.width = g.style.height = w + 'px';
      g.innerHTML = p.outerHTML;
      g.hidden = true;
      document.body.append(g);
      drag(e);
    }
  });
  addEventListener('pointermove', (e) => {
    const g = $('ghost');
    if (!g || !down) return;
    if (g.hidden && at(e) !== down.s) {
      g.hidden = false;
      $('board').querySelector(`[data-s=${down.s}]`)?.classList.add('lift');
    }
    drag(e);
  });
  addEventListener('pointerup', (e) => {
    if (!down) return;
    const s = at(e),
      d = down;
    down = null;
    drop();
    if (s === d.s) {
      if (d.again) {
        sel = null;
        draw();
      }
      return;
    }
    if (sel === d.s) {
      quick = true;
      if (!s || !tryMove(d.s, s)) {
        sel = null;
        draw();
      }
      quick = false;
    }
  });
  addEventListener('pointercancel', () => {
    down = null;
    drop();
  });
  $('board').addEventListener('click', (e) => {
    if (e.detail === 0) {
      const s = e.target.closest('button')?.dataset.s;
      if (s) pick(s);
    }
  }); // Enter/Space from the keyboard

  // ---------- navigation and buttons ----------
  const go = (n) => {
      const v = view();
      if (v) {
        v.try = null;
        v.at = Math.max(0, Math.min(v.path.length, n));
        if (v === play) turnBoard();
      } else ply = Math.max(0, Math.min(L.m.length, n));
      clear();
      draw();
    },
    here = () => (view() ? view().at : ply);
  function show(m) {
    halt();
    quiz = mix = game = null;
    mode = m;
    clear();
    draw();
    $('body').scrollTop = 0;
  }
  function openLesson(id, m = 'learn') {
    L = lines.find((l) => l.id === id);
    O = L.o;
    ply = errs = 0;
    show(m);
    auto();
  }
  const TAB = {
    vs: () => {
      opt.vs = true;
      play.flip = opt.side === 'b';
      save();
      draw();
    },
    both: () => {
      opt.vs = false;
      play.flip = false;
      save();
      draw();
    },
    op: () => show('op'),
    plans: () => show('plans'),
    mix: () => {
      halt();
      quiz = game = null;
      mix = { on: false, n: 0, clean: 0, bag: [] };
      mode = 'mix';
      ply = errs = 0;
      clear();
      draw();
    },
    white: () => {
      halt();
      quiz = mix = null;
      mode = 'white';
      game = newGo();
      clear();
      draw();
    },
    quiz: () => {
      halt();
      mix = game = null;
      const a = [...O.book.values()].filter((x) => x.i > 2);
      shuffle(a);
      quiz = { q: a.slice(0, 10), n: 0, score: 0, ans: null, right: false };
      mode = 'quiz';
      clear();
      draw();
    },
    learn: () => openLesson(L.id),
    drill: () => openLesson(L.id, 'drill'),
  };
  function goto(h) {
    if (location.hash === '#' + h) route();
    else location.hash = h;
  }
  function route() {
    const h = location.hash.slice(1);
    if (h === 'review') {
      show('review');
    } else if (h === 'openings') show('hub');
    else if (OPENINGS.some((o) => o.id === h)) {
      O = OPENINGS.find((o) => o.id === h);
      show('op');
    } else if (lines.some((l) => l.id === h)) openLesson(h);
    else {
      if (mode === 'review' && rv.from === 'play') {
        backToGame();
        return;
      }
      show('play');
      botMove();
    }
  }
  $('back').onclick = () => {
    const t = $('back').dataset.to;
    if (t === 'game') backToGame();
    else if (t === 'hub') goto('openings');
    else goto(O.id);
  };
  let sure = 0;
  const act = {
    xfirst: () => go(0),
    xprev: () => go(here() - 1),
    xnext: () => go(here() + 1),
    xlast: () => go(1e9),
    vnext: () => go(here() + 1),
    xflip: () => {
      const v = view();
      v.flip = !v.flip;
      draw();
    },
    pstart: startPlay,
    pback: () => {
      play = play.old;
      turnBoard();
      clear();
      cardOff = 'play' + play.path.map((m) => m.san).join(' ') + play.over;
      save();
      draw();
      botMove();
    },
    pnew: () => {
      halt();
      const old = play.path.length ? play : play.old;
      if (old) old.old = null;
      play = newPlay({ old, flip: opt.vs && opt.side === 'b' });
      clear();
      save();
      draw();
    },
    pretry: () => {
      halt();
      play.fail = '';
      for (const e of play.path) if (!e.g) e.gp = false;
      draw();
      botMove();
    },
    pundo: () => {
      halt();
      const p = play.path;
      p.pop();
      if (play.bot !== null) while (p.length && p.at(-1).color === play.you) p.pop();
      play.at = p.length;
      turnBoard();
      clear();
      save();
      draw();
      botMove();
    },
    presign: (e) => {
      if (sure !== 1) {
        sure = 1;
        e.textContent = 'Resign?';
        setTimeout(() => {
          sure = 0;
          if ($('presign')) $('presign').textContent = 'Resign';
        }, 3000);
        return;
      }
      sure = 0;
      halt();
      play.over = play.you;
      play.at = play.path.length;
      clear();
      save();
      draw();
    },
    phint: async () => {
      const fen = pos(),
        g = play;
      try {
        const r = await evalAt(fen);
        if (r && play === g && mode === 'play' && pos() === fen && target()) {
          tipU = r[0].uci;
          hint = 2;
          draw();
        }
      } catch (e) {
        console.error(e);
        g.fail = broken();
        draw();
      }
    },
    finish: () => {
      cardOn = true;
      card();
    },
    greview: gameReview,
    rvback: backToGame,
    rvpgn: () => {
      const r = Review.readPgn(rv.text);
      if (!r.err && r.path.length < 2) r.err = 'The game needs at least 2 moves.';
      if (r.err) {
        rv.err = r.err;
        draw();
        return;
      }
      rv.err = '';
      startReview(r.path, r.names);
    },
    rvstop: () => {
      if (rv.from) backToGame();
      else {
        halt();
        clear();
        draw();
      }
    },
    rvnew: () => {
      rv = own = newRv({ text: rv.text, deep: rv.deep });
      clear();
      draw();
    },
    rvsum: () => go(0),
    rvshow: () => go(rv.at),
    rvtry: () => {
      rv.try = {};
      clear();
      draw();
    },
    rvkey: () => {
      const j = rv.out.moves.findIndex((x, j) => j >= rv.at && KEYS.includes(x.c));
      go(j < 0 ? 0 : j + 1);
    },
    rvcont: () => {
      const old = play.path.length ? play : null;
      if (old) old.old = null;
      play = newPlay({
        stage: 'on',
        path: buildPath(rv.path.slice(0, rv.at).map((m) => m.san)),
        at: rv.at,
        flip: rv.flip,
        old,
      });
      cardOff = 'play' + play.path.map((m) => m.san).join(' ');
      rv = own;
      save();
      mode = 'play';
      goto('play');
    },
    opnext: () => goto(O.lines.find((l) => !done.has(l.id)).id),
    toop: () => goto(O.id),
    todrill: TAB.drill,
    restart: TAB.drill,
    nextl: () => goto(O.lines[(O.lines.indexOf(L) + 1) % O.lines.length].id),
    hint: () => {
      hint = Math.min(2, hint + 1);
      errs++;
      draw();
    },
    setup: TAB.mix,
    mixgo: () => {
      if (!mix) {
        halt();
        quiz = game = null;
      }
      mixNext();
    },
    mall: () => {
      for (const l of O.own) chosen.add(l.id);
      save();
      draw();
    },
    mnone: () => {
      for (const l of O.own) chosen.delete(l.id);
      save();
      draw();
    },
    mnew: () => {
      for (const l of O.own) done.has(l.id) ? chosen.delete(l.id) : chosen.add(l.id);
      save();
      draw();
    },
    again: TAB.quiz,
    qs: () => answer(null),
    qn: () => {
      quiz.n++;
      quiz.ans = null;
      if (quiz.n >= quiz.q.length && quiz.score > (bests[O.id] || 0)) {
        bests[O.id] = quiz.score;
        save();
      }
      clear();
      draw();
    },
    wnew: TAB.white,
    wretry: reply,
    wundo: () => {
      halt();
      const p = game.path;
      do p.pop();
      while (p.length && p.at(-1).color === 'w');
      clear();
      draw();
    },
    reset: (e) => {
      if (sure !== 2) {
        sure = 2;
        e.textContent = 'Press again to confirm';
        setTimeout(() => {
          sure = 0;
          if ($('reset')) $('reset').textContent = 'Reset progress';
        }, 3000);
        return;
      }
      sure = 0;
      for (const l of O.lines) done.delete(l.id);
      bests[O.id] = 0;
      save();
      draw();
    },
  };
  $('nav').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) act[b.id]?.(b);
  });
  $('tabs').addEventListener('click', (e) => {
    const k = e.target.dataset.tab;
    if (k) TAB[k]();
  });
  document.querySelector('.side').addEventListener('click', (e) => {
    const a = e.target.closest('a[id]');
    if (a) {
      e.preventDefault();
      if (a.id === 's-review' && mode === 'review' && rv.from) {
        backToGame();
      }
      if (a.id === 's-review') rv = own;
      goto(a.id.slice(2));
    }
  });
  const spot = (e) => {
    const g = e.target.closest?.('#graph');
    if (!g) return null;
    const b = g.getBoundingClientRect(),
      n = rv.path.length;
    return { g, b, i: Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))) };
  };
  $('extra').addEventListener('click', (e) => {
    const s = spot(e);
    if (s) {
      go(s.i);
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.q !== undefined) {
      const p = promo;
      promo = null;
      if (d.q) tryMove(p[0], p[1], d.q);
      else draw();
    } else if (d.w) white({ san: d.w });
    else if (d.o) {
      const m = game.opts[d.o];
      game.opts = null;
      game.path.push(m);
      clear();
      draw();
    } else if (d.bot) {
      opt.bot = +d.bot;
      save();
      draw();
      $('extra').querySelector(`[data-bot="${d.bot}"]`).focus();
    } else if (d.side) {
      opt.side = d.side;
      save();
      play.flip = d.side === 'b';
      draw();
      $('extra').querySelector(`[data-side="${d.side}"]`).focus();
    } else if (d.op) goto(d.op);
    else if (d.l) goto(d.l);
  });
  $('extra').addEventListener('input', (e) => {
    if (e.target.id === 'pgn') rv.text = e.target.value;
  });
  $('extra').addEventListener('change', (e) => {
    const id = e.target.id,
      on = e.target.checked;
    if (id === 'pgn') return;
    if (id === 'spd') {
      rv.deep = on;
      return;
    }
    if (id.startsWith('o-')) {
      opt[id.slice(2)] = on;
      if (id === 'o-flip') turnBoard();
      if (id === 'o-hint') {
        tipU = '';
        hint = 0;
      }
      save();
      draw();
      botMove();
    } else
      for (const l of id.startsWith('u-')
        ? O.units.find((u) => u.id === id.slice(2)).lines.filter((l) => l.side === O.side)
        : O.own.filter((l) => l.id === id.slice(2)))
        on ? chosen.add(l.id) : chosen.delete(l.id);
    if (mode === 'mix') {
      const y = $('body').scrollTop;
      save();
      draw();
      $('body').scrollTop = y;
    }
    $(id)?.focus({ preventScroll: true });
  });
  $('extra').addEventListener('pointermove', (e) => {
    const s = spot(e);
    if (!s) return;
    const t = s.g.querySelector('.tip');
    t.hidden = false;
    t.textContent =
      (s.i ? moveNumber(s.i - 1) + rv.path[s.i - 1].san + ' ' : 'Start: ') + state(rv.ev[s.i][0]);
    t.style.left =
      Math.max(
        0,
        Math.min(s.b.width - t.offsetWidth - 4, e.clientX - s.b.left - t.offsetWidth / 2),
      ) + 'px';
  });
  $('extra').addEventListener('pointerout', () => {
    const t = $('graph')?.querySelector('.tip');
    if (t) t.hidden = true;
  });
  $('moves').addEventListener('click', (e) => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (p) go(+p);
  });
  $('card').addEventListener('click', (e) => {
    const i = e.target.id;
    if (i === 'c-yes') gameReview();
    if (i === 'c-no') {
      closeCard();
      draw();
    }
    if (i === 'c-new') {
      closeCard();
      mode === 'white' ? TAB.white() : act.pnew();
    }
  });
  addEventListener('hashchange', route);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('card').hidden) {
      closeCard();
      draw();
      return;
    }
    const v = view();
    if (
      e.target.matches?.('input,textarea') ||
      !(
        mode === 'learn' ||
        (mode === 'play' && play.stage === 'on') ||
        (mode === 'review' && v?.stage === 'done' && !v.try)
      )
    )
      return;
    if (e.key === 'ArrowRight') {
      go(here() + 1);
      e.preventDefault();
    }
    if (e.key === 'ArrowLeft') {
      go(here() - 1);
      e.preventDefault();
    }
  });
  if (play.path.length) cardOff = 'play' + play.path.map((m) => m.san).join(' ') + play.over;
  if (mode === 'play') turnBoard();
  route();
}
