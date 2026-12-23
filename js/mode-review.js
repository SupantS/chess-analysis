// Review: checks a whole game with Stockfish, shows the result move by move and lets the user retry mistakes.
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
globalThis.ChessApp ??= {};
ChessApp.modes ??= {};

ChessApp.modes.review = (app) => {
  const {
    START_FEN,
    colorName,
    opponent,
    moveNumber,
    createMoveRecord,
    buildPath,
    escapeHtml,
    capitalize,
  } = ChessApp.utils;
  const { describeScore, formatLine, explainMove } = ChessApp.explain;
  const { readPgn, reviewGame, winChance } = ChessApp.review;
  const { state, analysis, ui, openingBook } = ChessApp;
  const { GRADES, gradeBadge } = ChessApp.boardView;
  const {
    button,
    iconButton,
    toggle,
    showHeader,
    showMessage,
    showMoves,
    showContent,
    showButtons,
  } = ui;
  // Grades that count as a key moment
  const KEYS = ['brilliant', 'great', 'mistake', 'miss', 'blunder'];
  const describeResult = (x) => (x.uci ? describeScore(x.cp) : x.cp ? 'checkmate' : 'a draw');

  // ---------- what the board shows ----------

  // The review with a game to show, or null while the user is still entering one
  const shownReview = () => (state.review.stage === 'setup' ? null : state.review);

  function position() {
    const shown = shownReview();
    if (!shown) return START_FEN;
    const { path, at } = shown;
    if (shown.try) return shown.try.fen || path[at - 1].before;
    return at ? path[at - 1].fen : START_FEN;
  }

  // During Retry the user looks for the best move; it is also the hint
  function target() {
    const { try: retrying, path, at, result } = state.review;
    if (!retrying || retrying.wait || retrying.isSolved) return null;
    const { best } = result.moves[at - 1];
    return { color: path[at - 1].color, from: best.slice(0, 2), to: best.slice(2, 4) };
  }

  function view() {
    const shown = shownReview();
    if (!shown) return { last: null, flip: false };
    const { path, at, flip, result, analyses, names, try: retrying } = shown;
    const last = retrying?.last || path[at - (retrying ? 2 : 1)];
    const players = { w: names?.w && { name: names.w }, b: names?.b && { name: names.b } };
    if (shown.stage !== 'done' || retrying) return { last, flip, players };
    const rated = at ? result.moves[at - 1] : null;
    return {
      last,
      flip,
      players,
      score: analyses[at][0],
      grades: new Map(rated ? [[last.to, rated.name]] : []),
      marks: rated?.loss ? [rated.best.slice(0, 4)] : [],
      markColor: rated ? '#2f7d1f' : undefined,
    };
  }

  // ---------- panel ----------

  function graph() {
    const W = state.review.result.chances,
      n = state.review.path.length,
      x = (i) => (i / n) * 100;
    return (
      '<div id="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Winning chances over the game; the white area is White"><polygon fill="#fff" points="0,100 ' +
      W.map((w, i) => x(i).toFixed(2) + ',' + (100 - w).toFixed(2)).join(' ') +
      ' 100,100"/><path d="M0 50H100" stroke="#8d8983" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>' +
      state.review.result.moves
        .map((m, i) =>
          KEYS.includes(m.name)
            ? `<span class="dot c-${m.name}" style="left:${x(i + 1)}%;top:${Math.max(8, Math.min(92, 100 - W[i + 1]))}%"></span>`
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
      showHeader('Game Review', 'Paste a game from chess.com or Lichess.');
      if (state.review.err)
        showMessage('Could not review this game', state.review.err, { bad: true });
      else
        showMessage(
          'Which game shall we look at?',
          'I check every move, show the good and bad ones, and what to play instead. Games you play here offer a review when they end.',
        );
      const form = showContent(
        `<label for="pgn">Game PGN</label><textarea id="pgn" rows="7" placeholder="1. e4 c5 2. Nf3 d6 ..." spellcheck="false"></textarea>${toggle('spd', state.review.deep, 'Deep review', 'About 1 second per position instead of 0.3')}`,
      );
      form.querySelector('#pgn').value = state.review.text;
      showButtons(button('rvpgn', 'Start review', 'go big'));
      return;
    }
    showHeader(
      'Game Review',
      [
        nm.w || nm.b ? (nm.w || 'White') + ' vs ' + (nm.b || 'Black') : '',
        openingBook.findName(state.review.path),
      ]
        .filter(Boolean)
        .join(' · ') || Math.ceil(m / 2) + ' moves',
      state.review.from ? 'game' : '',
    );
    if (state.review.stage === 'run') {
      showMessage('Reviewing the game', app.loadingText() || state.review.msg);
      showContent(
        `<div class="bar" role="progressbar" aria-label="Progress" aria-valuenow="${state.review.pct}"><i style="width:${state.review.pct}%"></i></div>`,
      );
      showMoves(state.review.path, state.review.at, null, true);
      showButtons(button('rvstop', 'Cancel'));
      return;
    }
    const i = state.review.at - 1,
      o = state.review.result.moves[i],
      t = state.review.try;
    if (t) {
      showMessage(
        t.msg ? t.msg[0] : 'Find a better move than ' + state.review.path[i].san,
        t.msg
          ? t.msg[1]
          : 'You play ' + colorName(state.review.path[i].color) + '. Move on the board.',
        { bad: t.msg?.[2], grade: t.isSolved ? 'best' : '' },
      );
      showButtons(
        t.isSolved
          ? button('rvkey', 'Next key moment') + button('rvshow', 'Back to review', 'go')
          : button('hint', 'Hint', '', t.wait) + button('rvshow', 'Show the answer'),
      );
      return;
    }
    const a = state.review.result.accuracy,
      f = (x) => (x === null ? '-' : x.toFixed(1)),
      more = state.review.result.moves.some(
        (x, j) => j >= state.review.at && KEYS.includes(x.name),
      ),
      ctl =
        iconButton('xfirst', 'First move', !state.review.at) +
        iconButton('xprev', 'Back', !state.review.at) +
        iconButton('xnext', 'Forward', state.review.at >= m) +
        iconButton('xlast', 'Last move', state.review.at >= m) +
        iconButton('xflip', 'Flip board');
    if (!state.review.at) {
      const worst = state.review.result.moves.reduce(
          (b, x, j) => (x.loss > (b < 0 ? 9.99 : state.review.result.moves[b].loss) ? j : b),
          -1,
        ),
        cnt = (c, s) =>
          state.review.result.moves.filter(
            (x, j) => x.name === c && state.review.path[j].color === s,
          ).length;
      showMessage(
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
          describeResult(state.review.analyses[m][0]) +
          '.',
      );
      showContent(
        graph() +
          `<table class="sum" style="margin-top:10px"><thead><tr><th></th><th scope="col">${escapeHtml(nm.w || 'White')}</th><th scope="col">${escapeHtml(nm.b || 'Black')}</th></tr></thead><tbody><tr class="acc"><th scope="row">Accuracy</th><td><b>${f(a.w)}</b></td><td><b class="k">${f(a.b)}</b></td></tr>` +
          Object.keys(GRADES)
            .map((c) => [c, cnt(c, 'w'), cnt(c, 'b')])
            .filter((x) => x[1] + x[2])
            .map(
              ([c, w, b]) =>
                `<tr><th scope="row"><span>${gradeBadge(c)}${GRADES[c][1]}</span></th><td>${w}</td><td>${b}</td></tr>`,
            )
            .join('') +
          '</tbody></table>',
      );
      showButtons(
        button('vnext', 'Start', 'go big') +
          (state.review.from
            ? button('rvback', 'Back to game')
            : button('rvnew', 'Review another game')) +
          button('rvkey', 'Key moments', '', !more),
      );
      return;
    }
    showMessage(
      state.review.path[i].san + ' is ' + GRADES[o.name][2],
      app.describeMove(
        state.review.path,
        i,
        o,
        state.review.analyses[i],
        state.review.analyses[i + 1],
      ),
      {
        grade: o.name,
        score: state.review.analyses[i + 1][0],
        bad: app.isBad(o.name),
      },
    );
    showContent(
      graph() +
        (o.loss
          ? '<p class="cap2" style="margin-top:6px">The green arrow is the best move in the position before this one.</p>'
          : ''),
    );
    showMoves(state.review.path, state.review.at, (j) => state.review.result.moves[j].name);
    showButtons(
      ctl +
        (app.isBad(o.name) ? button('rvtry', 'Retry', 'go') : '') +
        button('rvkey', 'Next key moment', app.isBad(o.name) ? '' : 'go', !more) +
        button('rvsum', 'Summary') +
        (state.review.from === 'white' ? '' : button('rvcont', 'Play from here')),
    );
  }

  // ---------- reviewing ----------

  // Reviews the game that is being played, or opens its review if there is one already
  function reviewPlayedGame() {
    const game = state.playedGame();
    const from = state.mode;
    if (!game || game.path.length < 2) return;
    const { names, flip } = app.gameInfo();
    state.closeCard();
    if (game.review && same(game.review.path, game.path)) {
      app.halt();
      state.openReview(game.review);
      app.refresh();
    } else startReview(game.path, names, { from, flip });
  }

  const same = (a, b) => a.length === b.length && a.every((m, i) => m.san === b[i].san);
  // back from an embedded review to the mode it was opened from
  function backToGame() {
    const { from } = state.review;
    app.halt();
    state.leaveReview(from);
    app.resume();
  }

  async function startReview(path, names, o = {}) {
    app.halt();
    const me = state.startReview({ path: buildPath(path.map((m) => m.san)), names, ...o }),
      session = analysis.currentSession(),
      live = () => state.review === me && analysis.isCurrent(session),
      n = me.path.length;
    app.refresh();
    try {
      await analysis.prepare();
      const ev = [],
        ms = me.deep ? 1000 : 300;
      if (me.deep) analysis.clearCache();
      // from the last move to the first, so the engine can reuse what it already worked out
      for (let i = n; i >= 0; i--) {
        if (!live()) return;
        state.setReviewProgress(me, n - i, n + 1);
        app.refresh();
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
      state.finishReview(me, ev, reviewGame(me.path, ev));
      app.refresh();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      state.failReview(me, app.engineProblem(e));
      if (me.from) {
        backToGame();
        state.openCard();
        app.showCard();
        return;
      }
      app.refresh();
    }
  }

  // Retry a mistake: the best move passes at once, the engine compares any other move
  async function retry(r) {
    const me = state.review,
      t = me.try,
      i = me.at - 1,
      e = me.path[i],
      o = me.result.moves[i],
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
        state.updateRetry(t, { isSolved: true, fen, last, msg: [title, text] });
      },
      why = capitalize(explainMove(e.before, uci, me.path[i - 1]?.move).reasons.join(', ')) + '.';
    if (uci === o.best) good('Correct: ' + r.san, why);
    else if (uci === e.uci) tell(r.san + ' was played in the game', 'Try another move.', true);
    else {
      state.updateRetry(t, { wait: true });
      tell('Checking ' + r.san, 'One moment.');
      app.refresh();
      try {
        const a = await analysis.analysePosition(fen, 600);
        if (!live()) return;
        if (!a) throw Error('no result');
        const w = winChance(a[0].cp),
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
                  capitalize(explainMove(fen, a[0].uci, m).reasons.join(', ')) +
                  '.'
              : 'This move leads to a draw.',
            true,
          );
      } catch (x) {
        console.error(x);
        if (!live()) return;
        tell('Could not check this move', app.engineProblem(x), true);
      }
      state.updateRetry(t, { wait: false });
    }
    app.refresh();
  }

  // ---------- what the user does ----------

  const actions = {
    rvback: backToGame,
    rvpgn: () => {
      const r = readPgn(state.review.text);
      if (!r.err && r.path.length < 2) r.err = 'The game needs at least 2 moves.';
      if (r.err) {
        state.setReviewInput({ err: r.err });
        app.refresh();
        return;
      }
      state.setReviewInput({ err: '' });
      startReview(r.path, r.names);
    },
    rvstop: () => {
      if (state.review.from) backToGame();
      else {
        app.halt();
        state.resetBoard();
        app.refresh();
      }
    },
    rvnew: () => {
      state.newReviewSetup();
      app.refresh();
    },
    rvsum: () => app.goTo(0),
    rvshow: () => app.goTo(state.review.at),
    rvtry: () => {
      state.startRetry();
      app.refresh();
    },
    rvkey: () => {
      const j = state.review.result.moves.findIndex(
        (x, j) => j >= state.review.at && KEYS.includes(x.name),
      );
      app.goTo(j < 0 ? 0 : j + 1);
    },
    rvcont: () => {
      state.playFromReview();
      app.save();
      app.goToAddress('play');
    },
  };
  // The position in the graph under the pointer
  const spot = (e) => {
    const g = e.target.closest?.('#graph');
    if (!g) return null;
    const b = g.getBoundingClientRect(),
      n = state.review.path.length;
    return {
      graph: g,
      box: b,
      index: Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))),
    };
  };
  const content = {
    click(event) {
      const s = spot(event);
      if (s) app.goTo(s.index);
    },
    input(event) {
      if (event.target.id === 'pgn') state.setReviewInput({ text: event.target.value });
    },
    change(event) {
      if (event.target.id === 'spd') state.setReviewInput({ deep: event.target.checked });
    },
    pointermove(e) {
      const s = spot(e);
      if (!s) return;
      const t = s.graph.querySelector('.tip');
      t.hidden = false;
      t.textContent =
        (s.index ? moveNumber(s.index - 1) + state.review.path[s.index - 1].san + ' ' : 'Start: ') +
        describeResult(state.review.analyses[s.index][0]);
      t.style.left =
        Math.max(
          0,
          Math.min(s.box.width - t.offsetWidth - 4, e.clientX - s.box.left - t.offsetWidth / 2),
        ) + 'px';
    },
    pointerout(event) {
      const tip = event.currentTarget.querySelector('#graph .tip');
      if (tip) tip.hidden = true;
    },
  };

  return {
    screens: ['review'],
    section() {
      const { from } = state.review;
      if (!from) return 'review';
      return from === 'play' ? 'play' : 'openings';
    },
    position,
    target,
    view,
    render: reviewPanel,
    choosesPromotion: () => true,
    move: retry,
    canStep: () => state.review.stage === 'done' && !state.review.try,
    reviewPlayedGame,
    backToGame,
    // The Review entry of the menu always leads to the review of a pasted game
    showOwnReview() {
      if (state.mode === 'review' && state.review.from) backToGame();
      state.showOwnReview();
    },
    actions,
    content,
  };
};
