'use strict';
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
    findEnding,
  } = ChessApp.utils;
  const { describeScore, formatLine, explainMove } = ChessApp.explain;
  const { state, storage, analysis } = ChessApp;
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
  state.restore(storage.load(), { opening: OPENINGS[0], lessons: lines, botCount: BOTS.length });
  // Saves everything. If the browser refuses, the site goes on and says so until a later save works.
  function save() {
    const problem = storage.save(state.snapshot());
    if (problem !== saveProblem) showSaveProblem(problem);
    saveProblem = problem;
  }
  function showSaveProblem(problem) {
    const reasons = {
      full: "This browser's storage is full. Free some space, then make another move or change to try again.",
      blocked:
        'This browser does not let the site store data. Allow site data for this page, or leave private browsing.',
    };
    $('notice').hidden = !problem;
    $('notice').innerHTML = problem
      ? `<b>Not saved</b> You can keep playing, but recent changes will be lost when you close or reload this page. ${reasons[problem]}`
      : '';
  }

  // Things that only matter while something is on the screen
  let timer = 0; // the next automatic move
  let saveProblem = ''; // why the last save failed, or ''
  let dragging = null; // {square, wasSelected} while a piece is held
  let shownFen = ''; // the position drawn last
  let skipAnimation = false; // after a drop the piece is already in place
  let confirming = 0; // which button waits for a second click: 1 Resign, 2 Reset progress
  const drilling = state.isPractising;
  const view = state.viewedGame;
  const cue = () => state.lesson.cue || (state.lesson.sys || [state.lesson.name]).join(' › ');
  const cur = () => (state.mode === 'quiz' ? state.quiz.q[state.quiz.n] : null);
  const pos = () => {
    const q = cur();
    if (q) return state.quiz.ans ? q.l.m[q.i].fen : q.l.m[q.i].before;
    const v = view();
    if (v)
      return v.try ? v.try.fen || v.path[v.at - 1].before : v.at ? v.path[v.at - 1].fen : START_FEN;
    if (state.mode === 'white') return state.explore.path.at(-1)?.fen || START_FEN;
    if (state.mode === 'op' || state.mode === 'plans') return state.opening.fen;
    if (state.mode === 'learn' || drilling())
      return state.step ? state.lesson.m[state.step - 1].fen : START_FEN;
    return START_FEN;
  };
  const target = () => {
    if (state.promotion) return null;
    const q = cur();
    if (q) return state.quiz.ans ? null : q.l.m[q.i];
    if (state.mode === 'review') {
      const t = state.review.try,
        b = t && state.review.out.moves[state.review.at - 1].best;
      return t && !t.wait && !t.ok
        ? {
            color: state.review.path[state.review.at - 1].color,
            from: b.slice(0, 2),
            to: b.slice(2, 4),
          }
        : null;
    }
    if (state.mode === 'play') {
      if (state.play.stage !== 'on' || (state.isAtEnd() && findEnding(state.play))) return null;
      const G = new Chess(pos()),
        c = G.turn();
      if (G.game_over() || (state.play.bot !== null && (!state.isAtEnd() || c !== state.play.you)))
        return null;
      return { color: c, from: state.hintMove.slice(0, 2), to: state.hintMove.slice(2, 4) };
    }
    if (state.mode === 'white') {
      const g = new Chess(pos());
      return !state.explore.opts && !state.explore.wait && g.turn() === 'w' && !g.game_over()
        ? { color: 'w' }
        : null;
    }
    return drilling() && state.lesson.m[state.step]?.color === state.lesson.side
      ? state.lesson.m[state.step]
      : null;
  };

  // ---------- starting analysis ----------
  // What to tell the user when the engine failed
  function broken(error) {
    if (location.protocol === 'file:')
      return 'Browsers block the engine when the file is opened directly. Open it with start.bat or use the link.';
    return error.name === 'EngineLoadError'
      ? 'The chess engine could not be loaded. Check your internet connection and try again.'
      : 'Stockfish could not load or finish. Please try again.';
  }
  const loadingText = () => {
    const percent = analysis.loadingPercent();
    return percent === null ? '' : `Loading Stockfish ${percent}% (7 MB, first time only)`;
  };
  const isShown = (g) => state.mode === 'play' && state.play === g;

  // Shows the current state, then asks the engine for what is still missing on the screen
  function refresh() {
    draw();
    analyseShownGame();
  }
  function analyseShownGame() {
    if (state.mode !== 'play' || state.play.stage !== 'on') return;
    if (state.options.coach && state.play.at) {
      coach(state.play, state.play.at - 2);
      coach(state.play, state.play.at - 1);
    }
    if (state.options.bar) evaluateShownPosition();
  }

  // Grades one move of a game for the coach
  async function coach(g, i) {
    const e = g.path[i];
    if (!e || e.g || e.gp) return;
    state.setGrading(e, true);
    try {
      const r = await analysis.analyseMove(e);
      if (!r) {
        state.setGrading(e, false);
        return;
      }
      const previous = g.path[i - 1];
      const inBook = OpeningBook.isBookUpTo(g.path, i);
      state.setGrade(g, e, r, Review.gradeMove(e, r[0], r[1], previous, previous?.g, inBook));
      if (isShown(g)) refresh();
    } catch (x) {
      console.error(x);
      state.setGameError(g, broken(x));
      if (isShown(g)) refresh();
    }
  }

  // Fills the evaluation bar once the result is there
  function evaluateShownPosition() {
    const g = state.play,
      fen = pos();
    if (analysis.knownResult(fen)) return;
    const isWaiting = analysis.isPending(fen); // someone else asked for it and handles errors
    if (!isWaiting && g.fail) return;
    analysis
      .analysePosition(fen)
      .then((r) => {
        if (r && isShown(g) && pos() === fen) bar(r[0], isFlipped());
      })
      .catch((e) => {
        if (isWaiting) return;
        console.error(e);
        if (state.play !== g || g.fail) return;
        state.setGameError(g, broken(e));
        if (state.mode === 'play') refresh();
      });
  }

  // Drops all running work, for example when another screen opens
  function halt() {
    clearTimeout(timer);
    analysis.cancelAll();
    state.cancelWork();
  }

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
  function isFlipped() {
    const game = view();
    if (game) return game.flip;
    const q = cur();
    if (q) return q.l.side === 'b';
    if (state.mode === 'learn' || state.mode === 'drill') return state.lesson.side === 'b';
    return /^(mix|op|plans)$/.test(state.mode) && state.opening.side === 'b';
  }
  // Draws the whole screen from the state. Changes nothing and starts nothing.
  function draw() {
    document.body.dataset.mode = state.mode;
    const q = cur(),
      fen = pos(),
      g = new Chess(fen),
      t = target(),
      V = view(),
      live = state.mode === 'play' && state.options.coach;
    const flip = isFlipped();
    const last = q
      ? state.quiz.ans
        ? q.l.m[q.i]
        : q.l.m[q.i - 1]
      : V
        ? V.try?.last || V.path[V.at - (V.try ? 2 : 1)]
        : state.mode === 'white'
          ? state.explore.path.at(-1)
          : state.mode === 'learn' || drilling()
            ? state.lesson.m[state.step - 1]
            : null;
    const rated =
        state.mode === 'review' && V?.stage === 'done' && !V.try && V.at
          ? V.out.moves[V.at - 1]
          : null,
      bad = new Map();
    if (rated) bad.set(last.to, rated.c);
    if (live && state.play.at) {
      const p = state.play.path[state.play.at - 2];
      if (state.play.bot !== null && p?.g && p.color === state.play.you && last.to !== p.to)
        bad.set(p.to, p.g.c);
      if (last.g) bad.set(last.to, last.g.c);
    }
    const legal = state.selected
        ? g.moves({ square: state.selected, verbose: true }).map((m) => m.to)
        : [],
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
          s === state.selected ? 'sel' : '',
          legal.includes(s) ? 'to' + (p ? ' full' : '') : '',
          t && ((state.hintLevel > 0 && s === t.from) || (state.hintLevel > 1 && s === t.to))
            ? 'hint'
            : '',
        ].join(' ');
        h += `<button class="${cl}" data-s="${s}" tabindex="${t ? 0 : -1}" aria-label="${s}${p ? ' ' + (p.color === 'w' ? 'white ' : 'black ') + PIECE_NAMES[p.type] : ''}">${p ? svg(p) : ''}${bad.has(s) ? badge(bad.get(s)) : ''}${c ? '' : `<i class="r">${k}</i>`}${r < 7 ? '' : `<i class="f">${F[f]}</i>`}</button>`;
      }
    const xy = (s) => {
      const f = F.indexOf(s[0]),
        k = +s[1];
      return flip ? [7.5 - f, k - 0.5] : [f + 0.5, 8.5 - k];
    };
    const marks =
        (state.mode === 'learn' || state.mode === 'white' || (q && state.quiz.ans)) && last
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
      shownFen === last.before &&
      fen === last.fen &&
      !skipAnimation &&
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
    shownFen = fen;
    skipAnimation = false;
    strips(g, flip);
    evalBar(fen, flip, V);
    const sec =
      state.mode === 'play' || (state.mode === 'review' && state.review.from === 'play')
        ? 'play'
        : state.mode === 'review' && !state.review.from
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
    })[state.mode](last, t);
    if (state.promotion)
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
      rn = state.mode === 'review' ? state.review.names || {} : {},
      bot =
        state.mode === 'play'
          ? state.play.stage === 'on'
            ? state.play.bot
            : state.options.vs
              ? state.options.bot
              : null
          : null,
      me = state.play.stage === 'on' ? state.play.you : state.options.side === 'b' ? 'b' : 'w';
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
        )}${d > 0 ? `<i>+${d}</i>` : ''}</div></div>${b && state.play.busy ? '<span class="dot">thinking</span>' : ''}`;
    };
    $('p-top').innerHTML = strip(flip ? 'w' : 'b');
    $('p-bot').innerHTML = strip(flip ? 'b' : 'w');
  }
  function evalBar(fen, flip, V) {
    const el = $('ev');
    const inGame = state.mode === 'play' && state.play.stage === 'on' && state.options.bar;
    let x = null;
    if (state.mode === 'review' && V?.stage === 'done' && !V.try) x = V.ev[V.at][0];
    else if (inGame) x = analysis.knownResult(fen)?.[0];
    if (x) bar(x, flip);
    else if (inGame)
      el.className = 'on ' + (flip ? 'flip' : ''); // keep the last value while thinking
    else {
      el.className = '';
      el.innerHTML = '';
    }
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
  const describeResult = (x) => (x.uci ? describeScore(x.cp) : x.cp ? 'checkmate' : 'a draw');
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
  const both = () => (state.play.stage === 'on' ? state.play.bot === null : !state.options.vs);
  const switches = () =>
    sw('o-coach', state.options.coach, 'Coach', 'Explains every move as you play') +
    sw('o-bar', state.options.bar, 'Evaluation bar', 'Shows who is ahead') +
    (both()
      ? sw('o-hint', state.options.hint, 'Hints', 'Adds a button that shows a good move') +
        sw('o-flip', state.options.flip, 'Auto-flip board', 'Turns the board to the side to move')
      : '');
  function playPanel(last) {
    if (state.play.stage === 'setup') {
      head(
        'Play chess',
        state.options.vs
          ? 'Choose an opponent and start.'
          : 'Move both sides, on your own or with a friend.',
      );
      tabs(
        [
          ['vs', 'Computer'],
          ['both', 'Two players'],
        ],
        state.options.vs ? 'vs' : 'both',
      );
      $('extra').innerHTML =
        '<div class="stack">' +
        (state.options.vs
          ? `<div class="bots">${BOTS.map((b, i) => `<button data-bot="${i}" aria-pressed="${i === state.options.bot}"><span class="ava">${svg({ type: b.p, color: 'b' })}</span><b>${b.name}</b>${b.lvl}</button>`).join('')}</div><div class="seg" role="group" aria-label="Your color">${[
              ['w', 'White'],
              ['r', 'Random'],
              ['b', 'Black'],
            ]
              .map(
                ([k, n]) =>
                  `<button data-side="${k}" aria-pressed="${state.options.side === k}">${n}</button>`,
              )
              .join('')}</div>`
          : '') +
        '<div>' +
        switches() +
        '</div></div>';
      $('nav').innerHTML =
        B('pstart', 'Play', 'go big') + (state.play.old ? B('pback', 'Restore last game') : '');
      return;
    }
    const n = state.play.path.length,
      end = findEnding(state.play),
      bot = state.play.bot !== null ? BOTS[state.play.bot] : null,
      i = state.play.at - 1,
      name = OpeningBook.findName(state.play.path.slice(0, state.play.at)),
      G = new Chess(pos()),
      turn = G.turn();
    head(
      bot ? 'You vs ' + bot.name : 'Two players',
      name || (bot ? bot.lvl : 'Step back at any time to try another line.'),
    );
    const showEnd = end && state.isAtEnd();
    let foe = '';
    if (loadingText()) say(loadingText(), 'You can keep playing while it loads.');
    else if (state.play.fail) say('Stockfish is not available', state.play.fail, { bad: true });
    else if (state.options.coach) {
      const tell = (j, spoil) => {
        const e = state.play.path[j];
        if (e.g)
          say(
            e.san + ' is ' + C[e.g.c][2],
            describe(state.play.path, j, e.g, e.ev[0], e.ev[1], spoil),
            {
              c: e.g.c,
              ev: e.ev[1][0],
              bad: BAD.includes(e.g.c),
            },
          );
        else say(moveNumber(j) + e.san, 'Looking at this move');
      };
      if (!last)
        say(
          bot && state.play.you === 'b' ? 'Good luck' : colorName(turn) + ' to move',
          bot && state.play.you === 'b'
            ? bot.name + ' starts.'
            : 'Play a move and I will tell you what I think of it.',
        );
      // in a computer game keep talking about your move, and add the reply underneath
      else if (bot && last.color !== state.play.you && i > 0) {
        tell(i - 1, true);
        const e = last;
        foe = `<div class="foe">${e.g ? badge(e.g.c) : ''}<div><b>${bot.name} played ${moveNumber(i)}${e.san}</b><br>${e.g ? esc(describe(state.play.path, i, e.g, e.ev[0], e.ev[1], showEnd)).replace(/\n/g, ' ') : 'Looking at this move'}</div></div>`;
      } else tell(i, !bot || last.color === state.play.you);
    }
    $('extra').innerHTML =
      foe +
      (state.hintMove && state.hintLevel
        ? `<p class="cap2" style="margin-top:8px">Hint: ${esc(formatLine(pos(), [state.hintMove], 1))}. ${esc(cap(explainMove(pos(), state.hintMove, last?.move)?.reasons.join(', ') || ''))}.</p>`
        : '') +
      `<div>${switches()}</div>`;
    moveList(
      state.play.path,
      state.play.at,
      state.options.coach ? (j) => state.play.path[j].g?.c : null,
    );
    $('nav').innerHTML =
      I('xfirst', 'First move', !state.play.at) +
      I('xprev', 'Back', !state.play.at) +
      I('xnext', 'Forward', state.isAtEnd()) +
      I('xlast', 'Last move', state.isAtEnd()) +
      I('xflip', 'Flip board') +
      (state.play.fail ? B('pretry', 'Try again', 'go') : '') +
      (end
        ? B('pnew', 'New game') + B('greview', 'Game Review', 'go', n < 2)
        : bot
          ? B('phint', 'Hint', '', !target()) +
            B('pundo', 'Take back', '', n < (state.play.you === 'w' ? 1 : 2)) +
            B('presign', 'Resign', '', !n)
          : (state.options.hint ? B('phint', 'Hint', '', !target()) : '') +
            B('pundo', 'Take back', '', !n) +
            B('pnew', 'New game') +
            B('finish', 'Finish', 'go', n < 2));
  }
  function startPlay() {
    halt();
    state.startGame();
    save();
    refresh();
    botMove();
  }
  // Weak levels choose among all moves with random error, stronger ones use Stockfish's rating limit
  async function botMove() {
    const g = state.play,
      n = g.path.length,
      fen = g.path.at(-1)?.fen || START_FEN;
    if (
      state.mode !== 'play' ||
      g.stage !== 'on' ||
      g.bot === null ||
      findEnding(g) ||
      new Chess(fen).turn() === g.you ||
      g.busy
    )
      return;
    const b = BOTS[g.bot],
      session = analysis.currentSession(),
      ok = () => state.play === g && analysis.isCurrent(session) && g.path.length === n && !g.over,
      t0 = Date.now();
    state.setThinking(g, true);
    refresh();
    try {
      await analysis.prepare();
      if (!ok()) return;
      if (state.options.coach && n) {
        await coach(g, n - 1);
        if (!ok()) return;
        // the engine failed: wait for Try again
        if (g.fail) {
          state.setThinking(g, false);
          refresh();
          return;
        }
      }
      const r = await analysis.analyse(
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
      state.addComputerMove(g, createMoveRecord(fen, m, G.fen()));
      save();
      refresh();
    } catch (e) {
      console.error(e);
      if (ok()) {
        state.setThinking(g, false);
        state.setGameError(g, broken(e));
        refresh();
      }
    }
  }
  function playMove(r) {
    let record = null; // the same move as before is only replayed
    if (state.play.path[state.play.at]?.san !== r.san || state.play.bot !== null) {
      const before = pos(),
        G = new Chess(before),
        m = G.move(r.san);
      record = createMoveRecord(before, m, G.fen());
    }
    state.playMove(record);
    save();
    refresh();
    botMove();
  }

  // ---------- the card shown when a game ends ----------
  function card() {
    const g = state.playedGame(),
      el = $('card');
    let on = false,
      end = '';
    if (g && !state.promotion && (g.path.length > 1 || g.over)) {
      end = findEnding(g);
      on =
        state.cardOpen ||
        (end && (state.mode === 'white' || state.isAtEnd()) && !state.isCardClosed());
    }
    if (!on) {
      el.hidden = true;
      return;
    }
    const was = el.hidden,
      w = state.winner(g),
      me = state.mode === 'white' ? 'w' : g.bot !== null ? g.you : '',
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
  function gameReview() {
    const g = state.playedGame(),
      from = state.mode;
    if (!g || g.path.length < 2) return;
    state.closeCard();
    const b = from === 'play' && g.bot !== null ? BOTS[g.bot].name : null,
      nm = b
        ? { [g.you]: 'You', [opponent(g.you)]: b }
        : from === 'white'
          ? { w: 'You', b: 'Course' }
          : null;
    if (g.rv && same(g.rv.path, g.path)) {
      halt();
      state.openReview(g.rv);
      refresh();
    } else
      startReview(g.path, nm, {
        from,
        flip: !!g.flip && !(from === 'play' && g.bot === null && state.options.flip),
      });
  }
  const same = (a, b) => a.length === b.length && a.every((m, i) => m.san === b[i].san);
  // back from an embedded review to the mode it was opened from
  function backToGame() {
    const f = state.review.from;
    halt();
    state.leaveReview(f);
    if (f === 'white' && state.explore.path.at(-1)?.color === 'w') reply();
    else {
      refresh();
      botMove();
    }
  }

  // ---------- Game Review ----------
  function graph() {
    const W = state.review.out.W,
      n = state.review.path.length,
      x = (i) => (i / n) * 100;
    return (
      '<div id="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Winning chances over the game; the white area is White"><polygon fill="#fff" points="0,100 ' +
      W.map((w, i) => x(i).toFixed(2) + ',' + (100 - w).toFixed(2)).join(' ') +
      ' 100,100"/><path d="M0 50H100" stroke="#8d8983" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>' +
      state.review.out.moves
        .map((m, i) =>
          KEYS.includes(m.c)
            ? `<span class="dot c-${m.c}" style="left:${x(i + 1)}%;top:${Math.max(8, Math.min(92, 100 - W[i + 1]))}%"></span>`
            : '',
        )
        .join('') +
      `<span class="now" style="left:${x(state.review.at)}%"></span><span class="tip" hidden></span></div>`
    );
  }
  function reviewPanel() {
    const m = state.review.path.length,
      nm = state.review.names || {};
    if (state.review.stage === 'setup') {
      head('Game Review', 'Paste a game from chess.com or Lichess.');
      if (state.review.err) say('Could not review this game', state.review.err, { bad: true });
      else
        say(
          'Which game shall we look at?',
          'I check every move, show the good and bad ones, and what to play instead. Games you play here offer a review when they end.',
        );
      $('extra').innerHTML =
        `<label for="pgn">Game PGN</label><textarea id="pgn" rows="7" placeholder="1. e4 c5 2. Nf3 d6 ..." spellcheck="false"></textarea>${sw('spd', state.review.deep, 'Deep review', 'About 1 second per position instead of 0.3')}`;
      $('pgn').value = state.review.text;
      $('nav').innerHTML = B('rvpgn', 'Start review', 'go big');
      return;
    }
    head(
      'Game Review',
      [
        nm.w || nm.b ? (nm.w || 'White') + ' vs ' + (nm.b || 'Black') : '',
        OpeningBook.findName(state.review.path),
      ]
        .filter(Boolean)
        .join(' · ') || Math.ceil(m / 2) + ' moves',
      state.review.from ? 'game' : '',
    );
    if (state.review.stage === 'run') {
      say('Reviewing the game', loadingText() || state.review.msg);
      $('extra').innerHTML =
        `<div class="bar" role="progressbar" aria-label="Progress" aria-valuenow="${state.review.pct}"><i style="width:${state.review.pct}%"></i></div>`;
      moveList(state.review.path, state.review.at, null, true);
      $('nav').innerHTML = B('rvstop', 'Cancel');
      return;
    }
    const i = state.review.at - 1,
      o = state.review.out.moves[i],
      t = state.review.try;
    if (t) {
      say(
        t.msg ? t.msg[0] : 'Find a better move than ' + state.review.path[i].san,
        t.msg
          ? t.msg[1]
          : 'You play ' + colorName(state.review.path[i].color) + '. Move on the board.',
        { bad: t.msg?.[2], c: t.ok ? 'best' : '' },
      );
      $('nav').innerHTML = t.ok
        ? B('rvkey', 'Next key moment') + B('rvshow', 'Back to review', 'go')
        : B('hint', 'Hint', '', t.wait) + B('rvshow', 'Show the answer');
      return;
    }
    const a = state.review.out.acc,
      f = (x) => (x === null ? '-' : x.toFixed(1)),
      more = state.review.out.moves.some((x, j) => j >= state.review.at && KEYS.includes(x.c)),
      ctl =
        I('xfirst', 'First move', !state.review.at) +
        I('xprev', 'Back', !state.review.at) +
        I('xnext', 'Forward', state.review.at >= m) +
        I('xlast', 'Last move', state.review.at >= m) +
        I('xflip', 'Flip board');
    if (!state.review.at) {
      const worst = state.review.out.moves.reduce(
          (b, x, j) => (x.loss > (b < 0 ? 9.99 : state.review.out.moves[b].loss) ? j : b),
          -1,
        ),
        cnt = (c, s) =>
          state.review.out.moves.filter((x, j) => x.c === c && state.review.path[j].color === s)
            .length;
      say(
        'Here is how the game went',
        (worst < 0
          ? 'No clear mistakes in this game.'
          : 'The biggest turning point was ' +
            moveNumber(worst) +
            state.review.path[worst].san +
            ' by ' +
            colorName(state.review.path[worst].color) +
            '.') +
          '\nFinal position: ' +
          describeResult(state.review.ev[m][0]) +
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
        (state.review.from ? B('rvback', 'Back to game') : B('rvnew', 'Review another game')) +
        B('rvkey', 'Key moments', '', !more);
      return;
    }
    say(
      state.review.path[i].san + ' is ' + C[o.c][2],
      describe(state.review.path, i, o, state.review.ev[i], state.review.ev[i + 1]),
      {
        c: o.c,
        ev: state.review.ev[i + 1][0],
        bad: BAD.includes(o.c),
      },
    );
    $('extra').innerHTML =
      graph() +
      (o.loss
        ? '<p class="cap2" style="margin-top:6px">The green arrow is the best move in the position before this one.</p>'
        : '');
    moveList(state.review.path, state.review.at, (j) => state.review.out.moves[j].c);
    $('nav').innerHTML =
      ctl +
      (BAD.includes(o.c) ? B('rvtry', 'Retry', 'go') : '') +
      B('rvkey', 'Next key moment', BAD.includes(o.c) ? '' : 'go', !more) +
      B('rvsum', 'Summary') +
      (state.review.from === 'white' ? '' : B('rvcont', 'Play from here'));
  }
  async function startReview(path, names, o = {}) {
    halt();
    const me = state.startReview({ path: buildPath(path.map((m) => m.san)), names, ...o }),
      session = analysis.currentSession(),
      live = () => state.review === me && analysis.isCurrent(session),
      n = me.path.length;
    refresh();
    try {
      await analysis.prepare();
      const ev = [],
        ms = me.deep ? 1000 : 300;
      if (me.deep) analysis.clearCache();
      // from the last move to the first, so the engine can reuse what it already worked out
      for (let i = n; i >= 0; i--) {
        if (!live()) return;
        state.setReviewProgress(me, n - i, n + 1);
        refresh();
        if (i === n) {
          const r = await analysis.analysePosition(me.path[n - 1].fen, ms);
          if (!live()) return;
          if (!r) throw Error('no result');
          ev[n] = r;
        } else {
          const r = await analysis.analyseMove(me.path[i], ms);
          if (!live()) return;
          if (!r) throw Error('no result ' + i);
          ev[i] = r[0];
        }
      }
      state.finishReview(me, ev, Review.reviewGame(me.path, ev));
      refresh();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      state.failReview(me, broken(e));
      if (me.from) {
        backToGame();
        state.openCard();
        card();
        return;
      }
      refresh();
    }
  }
  // Retry a mistake: the best move passes at once, the engine compares any other move
  async function retry(r) {
    const me = state.review,
      t = me.try,
      i = me.at - 1,
      e = me.path[i],
      o = me.out.moves[i],
      uci = r.from + r.to + (r.promotion || ''),
      g = new Chess(e.before),
      m = g.move(r.san),
      fen = g.fen(),
      session = analysis.currentSession(),
      live = () => state.review === me && me.try === t && analysis.isCurrent(session);
    state.resetBoard();
    const tell = (title, text, bad) => state.updateRetry(t, { msg: [title, text, bad] }),
      good = (title, text) => {
        const last = createMoveRecord(e.before, m, fen);
        state.updateRetry(t, { ok: true, fen, last, msg: [title, text] });
      },
      why = cap(explainMove(e.before, uci, me.path[i - 1]?.move).reasons.join(', ')) + '.';
    if (uci === o.best) good('Correct: ' + r.san, why);
    else if (uci === e.uci) tell(r.san + ' was played in the game', 'Try another move.', true);
    else {
      state.updateRetry(t, { wait: true });
      tell('Checking ' + r.san, 'One moment.');
      refresh();
      try {
        const a = await analysis.analysePosition(fen, 600);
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
          tell(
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
          );
      } catch (x) {
        console.error(x);
        if (!live()) return;
        tell('Could not check this move', broken(x), true);
      }
      state.updateRetry(t, { wait: false });
    }
    refresh();
  }

  // ---------- Openings ----------
  const learned = (o) => o.lines.filter((l) => state.learned.has(l.id)).length,
    prog = (o) =>
      `<div class="bar" role="img" aria-label="${learned(o)} of ${o.lines.length} lessons learned"><i style="width:${(learned(o) / o.lines.length) * 100}%"></i></div>`;
  const OPTABS = () => [
    ['op', 'Lessons'],
    ['mix', 'Random'],
    ...(state.opening.side === 'b' ? [['white', 'Explore']] : []),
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
      state.opening.title,
      `${learned(state.opening)} of ${state.opening.lines.length} lessons learned` +
        (state.bestScores[state.opening.id]
          ? `, best quiz score ${state.bestScores[state.opening.id]}/10`
          : ''),
      'hub',
    );
    tabs(OPTABS(), 'op');
    const y = opPanel.y || 0;
    $('extra').innerHTML =
      '<div class="stack">' +
      state.opening.units
        .map(
          (u) =>
            `<div class="unit"><h3>${u.title}</h3><p>${u.about}</p><div class="opts">${u.lines.map((l) => `<button data-l="${l.id}">${l.name}${state.learned.has(l.id) ? '<em>✓ Learned</em>' : ''}</button>`).join('')}</div>${u.guide ? `<details><summary>Plans in this line</summary><div class="notes">${u.guide.map(([h, t]) => `<div><h4>${h}</h4><p>${cap(t)}</p></div>`).join('')}</div></details>` : ''}</div>`,
        )
        .join('') +
      '</div>';
    const nx = state.opening.lines.find((l) => !state.learned.has(l.id));
    $('nav').innerHTML =
      (nx
        ? B('opnext', 'Continue: ' + nx.name, 'go')
        : B('mixgo', 'Practice at random', 'go', !state.lessonPool().length)) +
      B('reset', 'Reset progress');
  }
  function plansPanel() {
    head(state.opening.title, 'What to aim for in the middlegame, and how to study.', 'hub');
    tabs(OPTABS(), 'plans');
    $('extra').innerHTML =
      '<div class="notes" style="padding:0">' +
      state.opening.ideas.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
      '<h3 style="font-size:17px">Suggested order</h3>' +
      state.opening.order.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
      '</div>';
  }
  function lessonPanel(last, t) {
    const end = state.step >= state.lesson.m.length,
      M = state.mode === 'mix',
      dr = drilling(),
      slips = state.mistakes === 1 ? '1 mistake' : state.mistakes + ' mistakes';
    head(
      M
        ? end
          ? `Round ${state.round.n}: ${state.lesson.name}`
          : `Random round ${state.round.n}`
        : state.lesson.name,
      M ? `This round, play: ${cue()}` : state.lesson.goal,
      'op',
    );
    if (!M)
      tabs(
        [
          ['learn', 'Learn'],
          ['drill', 'Practice'],
        ],
        state.mode,
      );
    if (state.feedback) say(state.feedback[0], state.feedback[1], { bad: state.feedback[2] });
    else if (M && end)
      say(
        state.mistakes ? `Round over, ${slips}` : 'Round over, no mistakes',
        `Clean rounds: ${state.round.clean} of ${state.round.n}. ` + (last.text || ''),
      );
    else if (dr && end)
      say(
        state.mistakes ? `Lesson over, ${slips}` : 'Lesson over, no mistakes',
        (last.text ? last.text + ' ' : '') +
          (state.mistakes
            ? 'Try once more for a clean run.'
            : 'You are ready for the next lesson.'),
      );
    else if (!state.step)
      say(
        dr ? `You play ${colorName(state.lesson.side)}` : 'Start the lesson',
        dr
          ? 'Play the moves from memory. The other side moves by itself.'
          : 'Press Next, or use the left and right arrow keys.',
      );
    else
      say(
        moveNumber(state.step - 1) + last.san,
        (last.text || (dr ? '' : 'Main-line move.')) + (t ? ' Your move.' : ''),
      );
    moveList(dr ? state.lesson.m.slice(0, state.step) : state.lesson.m, state.step, null, dr);
    $('nav').innerHTML =
      state.mode === 'learn'
        ? I('xfirst', 'Start over', !state.step) +
          I('xprev', 'Previous', !state.step) +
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
      q ? `Question ${state.quiz.n + 1} of ${state.quiz.q.length}` : 'Quiz result',
      q
        ? `You play ${colorName(q.l.side)} in ${q.l.name}`
        : `Your best score is ${state.bestScores[state.opening.id] || 0}`,
      'op',
    );
    if (!q) {
      say(
        `${state.quiz.score} out of ${state.quiz.q.length}`,
        state.quiz.score >= 8
          ? 'Passed. You know the main lines well, so try adding a new one.'
          : 'Practice the lessons you missed, then try again.',
      );
      $('nav').innerHTML = B('again', 'New quiz', 'go') + B('toop', 'Back to lessons');
      return;
    }
    if (state.quiz.ans)
      say(
        state.quiz.right ? `Correct: ${state.quiz.ans}` : `The answer is ${q.l.m[q.i].san}`,
        (state.quiz.right && state.quiz.ans !== q.l.m[q.i].san
          ? `This lesson plays ${q.l.m[q.i].san}, but your move is also in the course. `
          : '') + q.l.m[q.i].text,
        { bad: !state.quiz.right },
      );
    else
      say(
        'What is the best move?',
        (q.i ? `Your opponent just played ${moveNumber(q.i - 1)}${q.l.m[q.i - 1].san}. ` : '') +
          'Play it on the board. You get one try.',
      );
    $('nav').innerHTML = state.quiz.ans
      ? B('qn', state.quiz.n + 1 < state.quiz.q.length ? 'Next question' : 'See result', 'go big')
      : B('qs', 'Show the answer');
  }
  function mixPanel(last, t) {
    if (state.round.on) return lessonPanel(last, t);
    const c = state.lessonPool().length;
    head(
      state.opening.title,
      `You play ${colorName(state.opening.side)}. The site picks a random line and plays the other side.`,
      'hub',
    );
    tabs(OPTABS(), 'mix');
    say(
      `${c} of ${state.opening.own.length} lessons selected`,
      'Each round tells you which line to play, but not what your opponent will do.',
    );
    $('extra').innerHTML =
      '<div id="pick">' +
      state.opening.units
        .map((u) => {
          const a = u.lines.filter((l) => l.side === state.opening.side);
          return a.length
            ? `<fieldset><label class="u"><input type="checkbox" id="u-${u.id}" ${a.every((l) => state.selectedLessons.has(l.id)) ? 'checked' : ''}>${u.title}</label>${a.map((l) => `<label class="l"><input type="checkbox" id="m-${l.id}" ${state.selectedLessons.has(l.id) ? 'checked' : ''}>${l.name}</label>`).join('')}</fieldset>`
            : '';
        })
        .join('') +
      '</div>';
    for (const u of state.opening.units) {
      const a = u.lines.filter((l) => l.side === state.opening.side),
        k = a.filter((l) => state.selectedLessons.has(l.id)).length;
      if ($('u-' + u.id)) $('u-' + u.id).indeterminate = k > 0 && k < a.length;
    }
    $('nav').innerHTML =
      B('mall', 'All') +
      B('mnone', 'None') +
      B('mnew', 'Not learned yet') +
      B('mixgo', 'Start', 'go big', !c);
  }
  function mixNext() {
    state.startNextRound();
    refresh();
    auto();
  }

  // ---------- Explore: you play White, Black answers from the course or Stockfish ----------
  function whitePanel(last) {
    const g = state.explore,
      o = g.opts,
      n = g.path.length,
      w = g.path[n - 2],
      mine = last?.color === 'w',
      next = !o && !mine ? moves(pos()) : [],
      end = findEnding(g);
    head(
      state.opening.title,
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
        g.wait ? loadingText() || g.wait : last.text || 'Black is thinking',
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
    if (findEnding(state.explore)) {
      refresh();
      return;
    }
    if (o.length > 1) state.updateExplore(state.explore, { opts: o });
    else if (o.length)
      timer = setTimeout(() => {
        state.addExploreMove(state.explore, o[0]);
        refresh();
      }, 700);
    else {
      ask();
      return;
    }
    refresh();
  }
  // Stockfish answers for Black: rate White's last move first, then find up to 3 replies with close scores
  async function ask() {
    const g = state.explore,
      job = g.job,
      live = () => state.explore === g && g.job === job,
      last = g.path.at(-1);
    state.updateExplore(g, { wait: 'Getting Stockfish ready' });
    refresh();
    try {
      await analysis.prepare();
      if (!live()) return;
      state.updateExplore(g, {
        wait: 'This move is not in the course. Stockfish is thinking for Black.',
      });
      refresh();
      const [was] = await analysis.analyse(last.before, 600, 1, live);
      if (!live()) return;
      const res = await analysis.analyse(last.fen, 1300, 3, live);
      if (!live()) return;
      if (!res.length) throw Error('no move');
      const loss = was ? was.cp - res[0].cp : 0,
        best = was && formatLine(last.before, was.pv, 1);
      if (last.off)
        state.setMoveText(
          last,
          (loss >= 50 && was.uci !== last.from + last.to
            ? `This White move is a mistake. ${best} is better. `
            : '') + `Evaluation: ${describeScore(res[0].cp)}.`,
        );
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
      state.updateExplore(g, { wait: null });
      if (o.length > 1) {
        state.updateExplore(g, { opts: o });
        state.resetBoard();
      } else state.addExploreMove(g, o[0]);
      refresh();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      state.updateExplore(g, {
        wait: null,
        fail: broken(e) + ' You can also take back and play a course move.',
      });
      refresh();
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
    state.addExploreMove(state.explore, e);
    reply();
  }

  // ---------- moving pieces ----------
  function auto() {
    clearTimeout(timer);
    if (!drilling()) return;
    if (state.step >= state.lesson.m.length) {
      if (!state.mistakes) {
        if (state.mode === 'mix') state.countCleanRound();
        if (!state.learned.has(state.lesson.id)) {
          state.markLearned(state.lesson.id);
          save();
        }
        refresh();
      }
      return;
    }
    if (state.lesson.m[state.step].color !== state.lesson.side)
      timer = setTimeout(
        () => {
          state.advanceLesson();
          refresh();
          auto();
        },
        state.step ? 650 : 350,
      );
  }
  function answer(san) {
    state.answerQuestion(san);
    refresh();
  }
  function tryMove(from, to, up) {
    const t = target(),
      g = new Chess(pos()),
      r = g.move({ from, to, promotion: up || 'q' });
    if (!t || !r) return false;
    state.select(null);
    if (r.promotion && !up && /white|play|review/.test(state.mode)) {
      state.askPromotion(from, to);
      refresh();
      return true;
    }
    if (state.mode === 'quiz') {
      answer(r.san);
      return true;
    }
    if (state.mode === 'play') {
      playMove(r);
      return true;
    }
    if (state.mode === 'review') {
      retry(r);
      return true;
    }
    if (state.mode === 'white') {
      white(r);
      return true;
    }
    if (r.san === t.san) {
      state.advanceLesson();
      refresh();
      auto();
      return true;
    }
    const also = state.opening.book.get(state.lesson.side + positionKey(t.before))?.ok.has(r.san);
    if (!also) state.countWrongMove();
    state.setFeedback(
      also
        ? [
            `${r.san} is also playable`,
            'It belongs to another lesson, but ' +
              (state.mode === 'mix'
                ? `this round is ${cue()}`
                : 'this lesson uses a different move') +
              '. Try again.',
          ]
        : [
            `${r.san} is not the course move`,
            state.wrongTries > 1
              ? 'The square with the red frame is a hint.'
              : state.mode === 'mix'
                ? `Try again. This round, play ${cue()}.`
                : 'Try again. Remember the plan: ' + state.lesson.goal + '.',
            true,
          ],
    );
    refresh();
    return true;
  }
  function pick(s) {
    const t = target();
    if (!t) return;
    if (state.selected && state.selected !== s && tryMove(state.selected, s)) return;
    const p = new Chess(pos()).get(s);
    state.select(p && p.color === t.color && state.selected !== s ? s : null);
    refresh();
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
    const wasSelected = state.selected === s;
    dragging = { square: s, wasSelected };
    if (!wasSelected) pick(s);
    if (state.selected === s) {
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
    if (!g || !dragging) return;
    if (g.hidden && at(e) !== dragging.square) {
      g.hidden = false;
      $('board').querySelector(`[data-s=${dragging.square}]`)?.classList.add('lift');
    }
    drag(e);
  });
  addEventListener('pointerup', (e) => {
    if (!dragging) return;
    const s = at(e),
      { square, wasSelected } = dragging;
    dragging = null;
    drop();
    if (s === square) {
      if (wasSelected) {
        state.select(null);
        refresh();
      }
      return;
    }
    if (state.selected === square) {
      skipAnimation = true;
      if (!s || !tryMove(square, s)) {
        state.select(null);
        refresh();
      }
      skipAnimation = false;
    }
  });
  addEventListener('pointercancel', () => {
    dragging = null;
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
      state.goTo(n);
      refresh();
    },
    here = () => (view() ? view().at : state.step);
  function show(m) {
    halt();
    state.openScreen(m);
    refresh();
    $('body').scrollTop = 0;
  }
  function openLesson(id, m = 'learn') {
    state.startLesson(lines.find((l) => l.id === id));
    show(m);
    auto();
  }
  // Leaves the current screen and opens another one that needs its own state
  const enter = (open) => () => {
    halt();
    open();
    refresh();
  };
  const choosePlayers = (againstComputer) => () => {
    state.choosePlayers(againstComputer);
    save();
    refresh();
  };
  const TAB = {
    vs: choosePlayers(true),
    both: choosePlayers(false),
    op: () => show('op'),
    plans: () => show('plans'),
    mix: enter(state.openRandomPractice),
    white: enter(state.openExplore),
    quiz: enter(state.startQuiz),
    learn: () => openLesson(state.lesson.id),
    drill: () => openLesson(state.lesson.id, 'drill'),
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
      state.setOpening(OPENINGS.find((o) => o.id === h));
      show('op');
    } else if (lines.some((l) => l.id === h)) openLesson(h);
    else {
      if (state.mode === 'review' && state.review.from === 'play') {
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
    else goto(state.opening.id);
  };
  const act = {
    xfirst: () => go(0),
    xprev: () => go(here() - 1),
    xnext: () => go(here() + 1),
    xlast: () => go(1e9),
    vnext: () => go(here() + 1),
    xflip: () => {
      state.flipBoard();
      refresh();
    },
    pstart: startPlay,
    pback: () => {
      state.restoreOldGame();
      save();
      refresh();
      botMove();
    },
    pnew: () => {
      halt();
      state.openGameSetup();
      save();
      refresh();
    },
    pretry: () => {
      halt();
      state.clearGameError();
      refresh();
      botMove();
    },
    pundo: () => {
      halt();
      state.takeBack();
      save();
      refresh();
      botMove();
    },
    presign: (e) => {
      if (confirming !== 1) {
        confirming = 1;
        e.textContent = 'Resign?';
        setTimeout(() => {
          confirming = 0;
          if ($('presign')) $('presign').textContent = 'Resign';
        }, 3000);
        return;
      }
      confirming = 0;
      halt();
      state.resign();
      save();
      refresh();
    },
    phint: async () => {
      const fen = pos(),
        g = state.play;
      try {
        const r = await analysis.analysePosition(fen);
        if (r && isShown(g) && pos() === fen && target()) {
          state.showHint(r[0].uci);
          refresh();
        }
      } catch (e) {
        console.error(e);
        state.setGameError(g, broken(e));
        refresh();
      }
    },
    finish: () => {
      state.openCard();
      card();
    },
    greview: gameReview,
    rvback: backToGame,
    rvpgn: () => {
      const r = Review.readPgn(state.review.text);
      if (!r.err && r.path.length < 2) r.err = 'The game needs at least 2 moves.';
      if (r.err) {
        state.setReviewInput({ err: r.err });
        refresh();
        return;
      }
      state.setReviewInput({ err: '' });
      startReview(r.path, r.names);
    },
    rvstop: () => {
      if (state.review.from) backToGame();
      else {
        halt();
        state.resetBoard();
        refresh();
      }
    },
    rvnew: () => {
      state.newReviewSetup();
      refresh();
    },
    rvsum: () => go(0),
    rvshow: () => go(state.review.at),
    rvtry: () => {
      state.startRetry();
      refresh();
    },
    rvkey: () => {
      const j = state.review.out.moves.findIndex(
        (x, j) => j >= state.review.at && KEYS.includes(x.c),
      );
      go(j < 0 ? 0 : j + 1);
    },
    rvcont: () => {
      state.playFromReview();
      save();
      goto('play');
    },
    opnext: () => goto(state.opening.lines.find((l) => !state.learned.has(l.id)).id),
    toop: () => goto(state.opening.id),
    todrill: TAB.drill,
    restart: TAB.drill,
    nextl: () =>
      goto(
        state.opening.lines[
          (state.opening.lines.indexOf(state.lesson) + 1) % state.opening.lines.length
        ].id,
      ),
    hint: () => {
      state.giveHint();
      refresh();
    },
    setup: TAB.mix,
    mixgo: () => {
      if (!state.round) {
        halt();
        state.openRandomPractice();
      }
      mixNext();
    },
    mall: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, true);
      save();
      refresh();
    },
    mnone: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, false);
      save();
      refresh();
    },
    mnew: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, !state.learned.has(l.id));
      save();
      refresh();
    },
    again: TAB.quiz,
    qs: () => answer(null),
    qn: () => {
      if (state.nextQuestion()) save();
      refresh();
    },
    wnew: TAB.white,
    wretry: reply,
    wundo: () => {
      halt();
      state.takeBackExplore();
      refresh();
    },
    reset: (e) => {
      if (confirming !== 2) {
        confirming = 2;
        e.textContent = 'Press again to confirm';
        setTimeout(() => {
          confirming = 0;
          if ($('reset')) $('reset').textContent = 'Reset progress';
        }, 3000);
        return;
      }
      confirming = 0;
      state.resetProgress();
      save();
      refresh();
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
      if (a.id === 's-review' && state.mode === 'review' && state.review.from) {
        backToGame();
      }
      if (a.id === 's-review') state.showOwnReview();
      goto(a.id.slice(2));
    }
  });
  const spot = (e) => {
    const g = e.target.closest?.('#graph');
    if (!g) return null;
    const b = g.getBoundingClientRect(),
      n = state.review.path.length;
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
      const p = state.takePromotion();
      if (d.q) tryMove(p[0], p[1], d.q);
      else refresh();
    } else if (d.w) white({ san: d.w });
    else if (d.o) {
      state.chooseReply(d.o);
      refresh();
    } else if (d.bot) {
      state.setOption('bot', +d.bot);
      save();
      refresh();
      $('extra').querySelector(`[data-bot="${d.bot}"]`).focus();
    } else if (d.side) {
      state.chooseSide(d.side);
      save();
      refresh();
      $('extra').querySelector(`[data-side="${d.side}"]`).focus();
    } else if (d.op) goto(d.op);
    else if (d.l) goto(d.l);
  });
  $('extra').addEventListener('input', (e) => {
    if (e.target.id === 'pgn') state.setReviewInput({ text: e.target.value });
  });
  $('extra').addEventListener('change', (e) => {
    const id = e.target.id,
      on = e.target.checked;
    if (id === 'pgn') return;
    if (id === 'spd') {
      state.setReviewInput({ deep: on });
      return;
    }
    if (id.startsWith('o-')) {
      state.setOption(id.slice(2), on);
      if (id === 'o-flip') state.faceSideToMove();
      if (id === 'o-hint') state.hideHint();
      save();
      refresh();
      botMove();
    } else
      for (const l of id.startsWith('u-')
        ? state.opening.units
            .find((u) => u.id === id.slice(2))
            .lines.filter((l) => l.side === state.opening.side)
        : state.opening.own.filter((l) => l.id === id.slice(2)))
        state.selectLesson(l.id, on);
    if (state.mode === 'mix') {
      const y = $('body').scrollTop;
      save();
      refresh();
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
      (s.i ? moveNumber(s.i - 1) + state.review.path[s.i - 1].san + ' ' : 'Start: ') +
      describeResult(state.review.ev[s.i][0]);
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
      state.closeCard();
      refresh();
    }
    if (i === 'c-new') {
      state.closeCard();
      state.mode === 'white' ? TAB.white() : act.pnew();
    }
  });
  addEventListener('hashchange', route);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('card').hidden) {
      state.closeCard();
      refresh();
      return;
    }
    const v = view();
    if (
      e.target.matches?.('input,textarea') ||
      !(
        state.mode === 'learn' ||
        (state.mode === 'play' && state.play.stage === 'on') ||
        (state.mode === 'review' && v?.stage === 'done' && !v.try)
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
  analysis.onLoadingProgress(draw);
  route();
}
