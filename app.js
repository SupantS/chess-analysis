// Connects state, logic, the two views and the modes: prepares the course, draws the screen, passes on what the
// user does and changes between screens. What belongs to one mode only is in js/mode-*.js.
'use strict';
ChessApp.modes ??= {};

// Play: a game against the computer or between two players, with coach, evaluation bar and hints.
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
ChessApp.modes.play = (app) => {
  const {
    START_FEN,
    colorName,
    opponent,
    moveNumber,
    applyUci,
    createMoveRecord,
    findEnding,
    escapeHtml,
    capitalize,
  } = ChessApp.utils;
  const { formatLine, explainMove } = ChessApp.explain;
  const { state, analysis, boardView, ui, openingBook, review } = ChessApp;
  const { GRADES, gradeBadge, pieceSvg } = boardView;
  const {
    button,
    iconButton,
    toggle,
    showHeader,
    showTabs,
    showMessage,
    showMoves,
    showContent,
    showButtons,
  } = ui;
  // noise: picks among all moves with that much random error (in 1/100 pawn). elo: Stockfish's own rating limit.
  const BOTS = [
    { p: 'p', name: 'Pawn', lvl: 'Beginner', noise: 240 },
    { p: 'n', name: 'Knight', lvl: 'Casual', noise: 100 },
    { p: 'b', name: 'Bishop', lvl: 'Level 1400', elo: 1400 },
    { p: 'r', name: 'Rook', lvl: 'Level 1800', elo: 1800 },
    { p: 'q', name: 'Queen', lvl: 'Level 2200', elo: 2200 },
    { p: 'k', name: 'King', lvl: 'Full strength' },
  ];

  // ---------- what the board shows ----------

  const position = () => (state.play.at ? state.play.path[state.play.at - 1].fen : START_FEN);
  // Whose move the user may make now, with the squares of the hint, or null
  function target() {
    const { play } = state;
    if (play.stage !== 'on' || (state.isAtEnd() && findEnding(play))) return null;
    const game = new Chess(position());
    const color = game.turn();
    if (game.game_over()) return null;
    if (play.bot !== null && (!state.isAtEnd() || color !== play.you)) return null;
    return { color, from: state.hintMove.slice(0, 2), to: state.hintMove.slice(2, 4) };
  }

  function view() {
    const { play, options } = state;
    const last = play.path[play.at - 1];
    const grades = new Map();
    if (options.coach && last) {
      const yours = play.path[play.at - 2];
      if (play.bot !== null && yours?.g && yours.color === play.you && last.to !== yours.to)
        grades.set(yours.to, yours.g.c);
      if (last.g) grades.set(last.to, last.g.c);
    }
    const hasBar = play.stage === 'on' && options.bar;
    const score = hasBar ? analysis.knownResult(position())?.[0] || null : undefined;
    return { last, flip: play.flip, grades, players: players(), score };
  }

  // Names of you and the computer, or nothing for two players
  function players() {
    const { play, options } = state;
    const isPlaying = play.stage === 'on';
    const bot = isPlaying ? play.bot : options.vs ? options.bot : null;
    if (bot === null) return undefined;
    const you = isPlaying ? play.you : options.side === 'b' ? 'b' : 'w';
    const { name, lvl, p } = BOTS[bot];
    const computer = { name: `${name} (${lvl.toLowerCase()})`, piece: p, thinking: play.busy };
    return { [you]: { name: 'You' }, [opponent(you)]: computer };
  }

  // ---------- analysis while playing ----------

  const isShown = (g) => state.mode === 'play' && state.play === g;
  // Asks the engine for what is still missing on the screen
  function analyse() {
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
      const inBook = openingBook.isBookUpTo(g.path, i);
      state.setGrade(g, e, r, review.gradeMove(e, r[0], r[1], previous, previous?.g, inBook));
      if (isShown(g)) app.refresh();
    } catch (x) {
      console.error(x);
      state.setGameError(g, app.engineProblem(x));
      if (isShown(g)) app.refresh();
    }
  }

  // Fills the evaluation bar once the result is there
  function evaluateShownPosition() {
    const g = state.play,
      fen = position();
    if (analysis.knownResult(fen)) return;
    const isWaiting = analysis.isPending(fen); // someone else asked for it and handles errors
    if (!isWaiting && g.fail) return;
    analysis
      .analysePosition(fen)
      .then((r) => {
        if (r && isShown(g) && position() === fen) boardView.showEvaluation(r[0], state.play.flip);
      })
      .catch((e) => {
        if (isWaiting) return;
        console.error(e);
        if (state.play !== g || g.fail) return;
        state.setGameError(g, app.engineProblem(e));
        if (state.mode === 'play') app.refresh();
      });
  }

  // ---------- panel ----------

  const both = () => (state.play.stage === 'on' ? state.play.bot === null : !state.options.vs);
  const switches = () =>
    toggle('o-coach', state.options.coach, 'Coach', 'Explains every move as you play') +
    toggle('o-bar', state.options.bar, 'Evaluation bar', 'Shows who is ahead') +
    (both()
      ? toggle('o-hint', state.options.hint, 'Hints', 'Adds a button that shows a good move') +
        toggle(
          'o-flip',
          state.options.flip,
          'Auto-flip board',
          'Turns the board to the side to move',
        )
      : '');

  function playPanel(last) {
    if (state.play.stage === 'setup') {
      showHeader(
        'Play chess',
        state.options.vs
          ? 'Choose an opponent and start.'
          : 'Move both sides, on your own or with a friend.',
      );
      showTabs(
        [
          ['vs', 'Computer'],
          ['both', 'Two players'],
        ],
        state.options.vs ? 'vs' : 'both',
      );
      showContent(
        '<div class="stack">' +
          (state.options.vs
            ? `<div class="bots">${BOTS.map((b, i) => `<button data-bot="${i}" aria-pressed="${i === state.options.bot}"><span class="ava">${pieceSvg({ type: b.p, color: 'b' })}</span><b>${b.name}</b>${b.lvl}</button>`).join('')}</div><div class="seg" role="group" aria-label="Your color">${[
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
          '</div></div>',
      );
      showButtons(
        button('pstart', 'Play', 'go big') +
          (state.play.old ? button('pback', 'Restore last game') : ''),
      );
      return;
    }
    const n = state.play.path.length,
      end = findEnding(state.play),
      bot = state.play.bot !== null ? BOTS[state.play.bot] : null,
      i = state.play.at - 1,
      name = openingBook.findName(state.play.path.slice(0, state.play.at)),
      G = new Chess(position()),
      turn = G.turn();
    showHeader(
      bot ? 'You vs ' + bot.name : 'Two players',
      name || (bot ? bot.lvl : 'Step back at any time to try another line.'),
    );
    const showEnd = end && state.isAtEnd();
    let foe = '';
    if (app.loadingText()) showMessage(app.loadingText(), 'You can keep playing while it loads.');
    else if (state.play.fail)
      showMessage('Stockfish is not available', state.play.fail, { bad: true });
    else if (state.options.coach) {
      const tell = (j, spoil) => {
        const e = state.play.path[j];
        if (e.g)
          showMessage(
            e.san + ' is ' + GRADES[e.g.c][2],
            app.describeMove(state.play.path, j, e.g, e.ev[0], e.ev[1], spoil),
            {
              c: e.g.c,
              ev: e.ev[1][0],
              bad: app.isBad(e.g.c),
            },
          );
        else showMessage(moveNumber(j) + e.san, 'Looking at this move');
      };
      if (!last)
        showMessage(
          bot && state.play.you === 'b' ? 'Good luck' : colorName(turn) + ' to move',
          bot && state.play.you === 'b'
            ? bot.name + ' starts.'
            : 'Play a move and I will tell you what I think of it.',
        );
      // in a computer game keep talking about your move, and add the reply underneath
      else if (bot && last.color !== state.play.you && i > 0) {
        tell(i - 1, true);
        const e = last;
        foe = `<div class="foe">${e.g ? gradeBadge(e.g.c) : ''}<div><b>${bot.name} played ${moveNumber(i)}${e.san}</b><br>${e.g ? escapeHtml(app.describeMove(state.play.path, i, e.g, e.ev[0], e.ev[1], showEnd)).replace(/\n/g, ' ') : 'Looking at this move'}</div></div>`;
      } else tell(i, !bot || last.color === state.play.you);
    }
    showContent(
      foe +
        (state.hintMove && state.hintLevel
          ? `<p class="cap2" style="margin-top:8px">Hint: ${escapeHtml(formatLine(position(), [state.hintMove], 1))}. ${escapeHtml(capitalize(explainMove(position(), state.hintMove, last?.move)?.reasons.join(', ') || ''))}.</p>`
          : '') +
        `<div>${switches()}</div>`,
    );
    showMoves(
      state.play.path,
      state.play.at,
      state.options.coach ? (j) => state.play.path[j].g?.c : null,
    );
    showButtons(
      iconButton('xfirst', 'First move', !state.play.at) +
        iconButton('xprev', 'Back', !state.play.at) +
        iconButton('xnext', 'Forward', state.isAtEnd()) +
        iconButton('xlast', 'Last move', state.isAtEnd()) +
        iconButton('xflip', 'Flip board') +
        (state.play.fail ? button('pretry', 'Try again', 'go') : '') +
        (end
          ? button('pnew', 'New game') + button('greview', 'Game Review', 'go', n < 2)
          : bot
            ? button('phint', 'Hint', '', !app.target()) +
              button('pundo', 'Take back', '', n < (state.play.you === 'w' ? 1 : 2)) +
              button('presign', 'Resign', '', !n)
            : (state.options.hint ? button('phint', 'Hint', '', !app.target()) : '') +
              button('pundo', 'Take back', '', !n) +
              button('pnew', 'New game') +
              button('finish', 'Finish', 'go', n < 2)),
    );
  }

  // ---------- playing ----------

  function startPlay() {
    app.halt();
    state.startGame();
    app.save();
    app.refresh();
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
    app.refresh();
    try {
      await analysis.prepare();
      if (!ok()) return;
      if (state.options.coach && n) {
        await coach(g, n - 1);
        if (!ok()) return;
        // the engine failed: wait for Try again
        if (g.fail) {
          state.setThinking(g, false);
          app.refresh();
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
      app.save();
      app.refresh();
    } catch (e) {
      console.error(e);
      if (ok()) {
        state.setThinking(g, false);
        state.setGameError(g, app.engineProblem(e));
        app.refresh();
      }
    }
  }

  function playMove(r) {
    let record = null; // the same move as before is only replayed
    if (state.play.path[state.play.at]?.san !== r.san || state.play.bot !== null) {
      const before = position(),
        G = new Chess(before),
        m = G.move(r.san);
      record = createMoveRecord(before, m, G.fen());
    }
    state.playMove(record);
    app.save();
    app.refresh();
    botMove();
  }

  const choosePlayers = (againstComputer) => () => {
    state.choosePlayers(againstComputer);
    app.save();
    app.refresh();
  };
  // Shows the game again, and lets the computer move if it is its turn
  function resume() {
    app.refresh();
    botMove();
  }

  // Names and side for the card and the review of this game
  function gameInfo() {
    const { play, options } = state;
    const isComputerGame = play.bot !== null;
    return {
      you: isComputerGame ? play.you : '',
      isFinalPosition: state.isAtEnd(),
      names: isComputerGame
        ? { [play.you]: 'You', [opponent(play.you)]: BOTS[play.bot].name }
        : null,
      flip: play.flip && (isComputerGame || !options.flip),
    };
  }

  const actions = {
    pstart: startPlay,
    pback: () => {
      state.restoreOldGame();
      app.save();
      app.refresh();
      botMove();
    },
    pnew: () => {
      app.halt();
      state.openGameSetup();
      app.save();
      app.refresh();
    },
    pretry: () => {
      app.halt();
      state.clearGameError();
      app.refresh();
      botMove();
    },
    pundo: () => {
      app.halt();
      state.takeBack();
      app.save();
      app.refresh();
      botMove();
    },
    presign: (clicked) => {
      if (!ui.isConfirmed(clicked, 'Resign?')) return;
      app.halt();
      state.resign();
      app.save();
      app.refresh();
    },
    phint: async () => {
      const fen = position(),
        g = state.play;
      try {
        const r = await analysis.analysePosition(fen);
        if (r && isShown(g) && position() === fen && app.target()) {
          state.showHint(r[0].uci);
          app.refresh();
        }
      } catch (e) {
        console.error(e);
        state.setGameError(g, app.engineProblem(e));
        app.refresh();
      }
    },
  };
  const content = {
    click(event) {
      const { bot, side } = event.target.closest('button')?.dataset || {};
      if (bot) state.setOption('bot', +bot);
      else if (side) state.chooseSide(side);
      else return;
      app.save();
      app.refresh();
      ui.focusContent(bot ? `[data-bot="${bot}"]` : `[data-side="${side}"]`);
    },
    change(event) {
      const { id, checked } = event.target;
      state.setOption(id.slice(2), checked); // the switches are called o-coach, o-bar, ...
      if (id === 'o-flip') state.faceSideToMove();
      if (id === 'o-hint') state.hideHint();
      app.save();
      app.refresh();
      botMove();
      ui.focusContent('#' + id, { preventScroll: true });
    },
  };

  return {
    screens: ['play'],
    section: () => 'play',
    opponentCount: BOTS.length,
    open() {
      app.openScreen('play');
      botMove();
    },
    position,
    target,
    view,
    render: playPanel,
    analyse,
    choosesPromotion: () => true,
    move: playMove,
    canStep: () => state.play.stage === 'on',
    resume,
    gameInfo,
    newGame: actions.pnew,
    actions,
    tabs: { vs: choosePlayers(true), both: choosePlayers(false) },
    content,
  };
};

// Review: checks a whole game with Stockfish, shows the result move by move and lets the user retry mistakes.
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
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
    const { try: retrying, path, at, out } = state.review;
    if (!retrying || retrying.wait || retrying.ok) return null;
    const { best } = out.moves[at - 1];
    return { color: path[at - 1].color, from: best.slice(0, 2), to: best.slice(2, 4) };
  }

  function view() {
    const shown = shownReview();
    if (!shown) return { last: null, flip: false };
    const { path, at, flip, out, ev, names, try: retrying } = shown;
    const last = retrying?.last || path[at - (retrying ? 2 : 1)];
    const players = { w: names?.w && { name: names.w }, b: names?.b && { name: names.b } };
    if (shown.stage !== 'done' || retrying) return { last, flip, players };
    const rated = at ? out.moves[at - 1] : null;
    return {
      last,
      flip,
      players,
      score: ev[at][0],
      grades: new Map(rated ? [[last.to, rated.c]] : []),
      marks: rated?.loss ? [rated.best.slice(0, 4)] : [],
      markColor: rated ? '#2f7d1f' : undefined,
    };
  }

  // ---------- panel ----------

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
      o = state.review.out.moves[i],
      t = state.review.try;
    if (t) {
      showMessage(
        t.msg ? t.msg[0] : 'Find a better move than ' + state.review.path[i].san,
        t.msg
          ? t.msg[1]
          : 'You play ' + colorName(state.review.path[i].color) + '. Move on the board.',
        { bad: t.msg?.[2], c: t.ok ? 'best' : '' },
      );
      showButtons(
        t.ok
          ? button('rvkey', 'Next key moment') + button('rvshow', 'Back to review', 'go')
          : button('hint', 'Hint', '', t.wait) + button('rvshow', 'Show the answer'),
      );
      return;
    }
    const a = state.review.out.acc,
      f = (x) => (x === null ? '-' : x.toFixed(1)),
      more = state.review.out.moves.some((x, j) => j >= state.review.at && KEYS.includes(x.c)),
      ctl =
        iconButton('xfirst', 'First move', !state.review.at) +
        iconButton('xprev', 'Back', !state.review.at) +
        iconButton('xnext', 'Forward', state.review.at >= m) +
        iconButton('xlast', 'Last move', state.review.at >= m) +
        iconButton('xflip', 'Flip board');
    if (!state.review.at) {
      const worst = state.review.out.moves.reduce(
          (b, x, j) => (x.loss > (b < 0 ? 9.99 : state.review.out.moves[b].loss) ? j : b),
          -1,
        ),
        cnt = (c, s) =>
          state.review.out.moves.filter((x, j) => x.c === c && state.review.path[j].color === s)
            .length;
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
          describeResult(state.review.ev[m][0]) +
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
      state.review.path[i].san + ' is ' + GRADES[o.c][2],
      app.describeMove(state.review.path, i, o, state.review.ev[i], state.review.ev[i + 1]),
      {
        c: o.c,
        ev: state.review.ev[i + 1][0],
        bad: app.isBad(o.c),
      },
    );
    showContent(
      graph() +
        (o.loss
          ? '<p class="cap2" style="margin-top:6px">The green arrow is the best move in the position before this one.</p>'
          : ''),
    );
    showMoves(state.review.path, state.review.at, (j) => state.review.out.moves[j].c);
    showButtons(
      ctl +
        (app.isBad(o.c) ? button('rvtry', 'Retry', 'go') : '') +
        button('rvkey', 'Next key moment', app.isBad(o.c) ? '' : 'go', !more) +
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
    if (game.rv && same(game.rv.path, game.path)) {
      app.halt();
      state.openReview(game.rv);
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
      const j = state.review.out.moves.findIndex(
        (x, j) => j >= state.review.at && KEYS.includes(x.c),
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
    return { g, b, i: Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))) };
  };
  const content = {
    click(event) {
      const s = spot(event);
      if (s) app.goTo(s.i);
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

// Openings: the list, lessons, practice, random rounds, the quiz and Explore (you play White against the course).
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
ChessApp.modes.openings = (app) => {
  const { START_FEN, colorName, moveNumber, positionKey, findEnding, escapeHtml, capitalize } =
    ChessApp.utils;
  const { describeScore, formatLine, explainMove } = ChessApp.explain;
  const { state, analysis, ui } = ChessApp;
  const { miniBoard } = ChessApp.boardView;
  const {
    button,
    iconButton,
    showHeader,
    showTabs,
    showMessage,
    showMoves,
    showContent,
    showButtons,
  } = ui;
  const low = (s) => s[0].toLowerCase() + s.slice(1);
  let timer = 0; // the next move that is played by itself

  // The question on the screen, or null
  const cur = () => (state.mode === 'quiz' ? state.quiz.q[state.quiz.n] : null);
  // How a random round tells which line to play
  const cue = () => state.lesson.cue || (state.lesson.sys || [state.lesson.name]).join(' › ');

  // ---------- what the board shows ----------

  function position() {
    const { mode, lesson, step } = state;
    const question = cur();
    if (question) {
      const move = question.l.m[question.i];
      return state.quiz.ans ? move.fen : move.before;
    }
    if (mode === 'white') return state.explore.path.at(-1)?.fen || START_FEN;
    if (mode === 'op' || mode === 'plans') return state.opening.fen;
    const isLesson = mode === 'learn' || state.isPractising();
    return isLesson && step ? lesson.m[step - 1].fen : START_FEN;
  }

  // The move to find, or just {color: 'w'} in Explore, where every move is allowed
  function target() {
    const { mode, lesson, step, explore } = state;
    const question = cur();
    if (question) return state.quiz.ans ? null : question.l.m[question.i];
    if (mode === 'white') {
      const game = new Chess(position());
      const isYourTurn = !explore.opts && !explore.wait && game.turn() === 'w';
      return isYourTurn && !game.game_over() ? { color: 'w' } : null;
    }
    const next = state.isPractising() ? lesson.m[step] : null;
    return next?.color === lesson.side ? next : null;
  }

  function view() {
    const { mode, lesson, step, opening } = state;
    const question = cur();
    if (question) {
      const { l: asked, i } = question;
      const last = asked.m[state.quiz.ans ? i : i - 1];
      return { last, flip: asked.side === 'b', marks: state.quiz.ans ? last.marks : [] };
    }
    if (mode === 'white') {
      const last = state.explore.path.at(-1);
      return { last, flip: false, marks: last?.marks };
    }
    const isLesson = mode === 'learn' || state.isPractising();
    const last = isLesson ? lesson.m[step - 1] : null;
    let flip = false;
    if (mode === 'learn' || mode === 'drill') flip = lesson.side === 'b';
    else if (['mix', 'op', 'plans'].includes(mode)) flip = opening.side === 'b';
    return { last, flip, marks: mode === 'learn' ? last?.marks : [] };
  }

  // ---------- opening pages ----------

  const learned = (o) => o.lines.filter((l) => state.learned.has(l.id)).length;
  const prog = (o) =>
    `<div class="bar" role="img" aria-label="${learned(o)} of ${o.lines.length} lessons learned"><i style="width:${(learned(o) / o.lines.length) * 100}%"></i></div>`;
  const OPTABS = () => [
    ['op', 'Lessons'],
    ['mix', 'Random'],
    ...(state.opening.side === 'b' ? [['white', 'Explore']] : []),
    ['quiz', 'Quiz'],
    ['plans', 'Plans'],
  ];

  function hubPanel() {
    showHeader('Openings', 'Pick an opening to learn.');
    showContent(
      '<div class="stack">' +
        OPENINGS.map(
          (o) =>
            `<button class="op" data-op="${o.id}">${miniBoard(o.fen)}<div><h3>${o.title}</h3><p>${o.about}</p>${prog(o)}<p>${learned(o)} of ${o.lines.length} lessons learned</p></div></button>`,
        ).join('') +
        '</div>',
    );
  }

  function opPanel() {
    showHeader(
      state.opening.title,
      `${learned(state.opening)} of ${state.opening.lines.length} lessons learned` +
        (state.bestScores[state.opening.id]
          ? `, best quiz score ${state.bestScores[state.opening.id]}/10`
          : ''),
      'hub',
    );
    showTabs(OPTABS(), 'op');
    showContent(
      '<div class="stack">' +
        state.opening.units
          .map(
            (u) =>
              `<div class="unit"><h3>${u.title}</h3><p>${u.about}</p><div class="opts">${u.lines.map((l) => `<button data-l="${l.id}">${l.name}${state.learned.has(l.id) ? '<em>✓ Learned</em>' : ''}</button>`).join('')}</div>${u.guide ? `<details><summary>Plans in this line</summary><div class="notes">${u.guide.map(([h, t]) => `<div><h4>${h}</h4><p>${capitalize(t)}</p></div>`).join('')}</div></details>` : ''}</div>`,
          )
          .join('') +
        '</div>',
    );
    const nx = state.opening.lines.find((l) => !state.learned.has(l.id));
    showButtons(
      (nx
        ? button('opnext', 'Continue: ' + nx.name, 'go')
        : button('mixgo', 'Practice at random', 'go', !state.lessonPool().length)) +
        button('reset', 'Reset progress'),
    );
  }

  function plansPanel() {
    showHeader(state.opening.title, 'What to aim for in the middlegame, and how to study.', 'hub');
    showTabs(OPTABS(), 'plans');
    showContent(
      '<div class="notes" style="padding:0">' +
        state.opening.ideas.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
        '<h3 style="font-size:17px">Suggested order</h3>' +
        state.opening.order.map(([h, t]) => `<div><h4>${h}</h4><p>${t}</p></div>`).join('') +
        '</div>',
    );
  }

  // ---------- lessons, practice and random rounds ----------

  function lessonPanel(last, t) {
    const end = state.step >= state.lesson.m.length,
      M = state.mode === 'mix',
      dr = state.isPractising(),
      slips = state.mistakes === 1 ? '1 mistake' : state.mistakes + ' mistakes';
    showHeader(
      M
        ? end
          ? `Round ${state.round.n}: ${state.lesson.name}`
          : `Random round ${state.round.n}`
        : state.lesson.name,
      M ? `This round, play: ${cue()}` : state.lesson.goal,
      'op',
    );
    if (!M)
      showTabs(
        [
          ['learn', 'Learn'],
          ['drill', 'Practice'],
        ],
        state.mode,
      );
    if (state.feedback)
      showMessage(state.feedback[0], state.feedback[1], { bad: state.feedback[2] });
    else if (M && end)
      showMessage(
        state.mistakes ? `Round over, ${slips}` : 'Round over, no mistakes',
        `Clean rounds: ${state.round.clean} of ${state.round.n}. ` + (last.text || ''),
      );
    else if (dr && end)
      showMessage(
        state.mistakes ? `Lesson over, ${slips}` : 'Lesson over, no mistakes',
        (last.text ? last.text + ' ' : '') +
          (state.mistakes
            ? 'Try once more for a clean run.'
            : 'You are ready for the next lesson.'),
      );
    else if (!state.step)
      showMessage(
        dr ? `You play ${colorName(state.lesson.side)}` : 'Start the lesson',
        dr
          ? 'Play the moves from memory. The other side moves by itself.'
          : 'Press Next, or use the left and right arrow keys.',
      );
    else
      showMessage(
        moveNumber(state.step - 1) + last.san,
        (last.text || (dr ? '' : 'Main-line move.')) + (t ? ' Your move.' : ''),
      );
    showMoves(dr ? state.lesson.m.slice(0, state.step) : state.lesson.m, state.step, null, dr);
    showButtons(
      state.mode === 'learn'
        ? iconButton('xfirst', 'Start over', !state.step) +
            iconButton('xprev', 'Previous', !state.step) +
            (end ? button('todrill', 'Practice this lesson', 'go') : button('vnext', 'Next', 'go'))
        : M
          ? button('setup', 'Choose lessons') +
            (end ? button('mixgo', 'Next round', 'go') : button('hint', 'Hint', '', !t))
          : button('restart', 'Start over') +
            (end ? button('nextl', 'Next lesson', 'go') : button('hint', 'Hint', '', !t)),
    );
  }

  function mixPanel(last, t) {
    if (state.round.on) return lessonPanel(last, t);
    const c = state.lessonPool().length;
    showHeader(
      state.opening.title,
      `You play ${colorName(state.opening.side)}. The site picks a random line and plays the other side.`,
      'hub',
    );
    showTabs(OPTABS(), 'mix');
    showMessage(
      `${c} of ${state.opening.own.length} lessons selected`,
      'Each round tells you which line to play, but not what your opponent will do.',
    );
    const list = showContent(
      '<div id="pick">' +
        state.opening.units
          .map((u) => {
            const a = u.lines.filter((l) => l.side === state.opening.side);
            return a.length
              ? `<fieldset><label class="u"><input type="checkbox" id="u-${u.id}" ${a.every((l) => state.selectedLessons.has(l.id)) ? 'checked' : ''}>${u.title}</label>${a.map((l) => `<label class="l"><input type="checkbox" id="m-${l.id}" ${state.selectedLessons.has(l.id) ? 'checked' : ''}>${l.name}</label>`).join('')}</fieldset>`
              : '';
          })
          .join('') +
        '</div>',
    );
    for (const u of state.opening.units) {
      const a = u.lines.filter((l) => l.side === state.opening.side),
        k = a.filter((l) => state.selectedLessons.has(l.id)).length;
      const box = list.querySelector('#u-' + u.id);
      if (box) box.indeterminate = k > 0 && k < a.length;
    }
    showButtons(
      button('mall', 'All') +
        button('mnone', 'None') +
        button('mnew', 'Not learned yet') +
        button('mixgo', 'Start', 'go big', !c),
    );
  }

  function mixNext() {
    state.startNextRound();
    app.refresh();
    auto();
  }

  // In practice the other side moves by itself; at the end the lesson counts as learned
  function auto() {
    clearTimeout(timer);
    if (!state.isPractising()) return;
    if (state.step >= state.lesson.m.length) {
      if (!state.mistakes) {
        if (state.mode === 'mix') state.countCleanRound();
        if (!state.learned.has(state.lesson.id)) {
          state.markLearned(state.lesson.id);
          app.save();
        }
        app.refresh();
      }
      return;
    }
    if (state.lesson.m[state.step].color !== state.lesson.side)
      timer = setTimeout(
        () => {
          state.advanceLesson();
          app.refresh();
          auto();
        },
        state.step ? 650 : 350,
      );
  }

  function tryLessonMove(r, t) {
    if (r.san === t.san) {
      state.advanceLesson();
      app.refresh();
      auto();
      return;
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
    app.refresh();
  }

  // ---------- quiz ----------

  function quizPanel() {
    const q = cur();
    showHeader(
      q ? `Question ${state.quiz.n + 1} of ${state.quiz.q.length}` : 'Quiz result',
      q
        ? `You play ${colorName(q.l.side)} in ${q.l.name}`
        : `Your best score is ${state.bestScores[state.opening.id] || 0}`,
      'op',
    );
    if (!q) {
      showMessage(
        `${state.quiz.score} out of ${state.quiz.q.length}`,
        state.quiz.score >= 8
          ? 'Passed. You know the main lines well, so try adding a new one.'
          : 'Practice the lessons you missed, then try again.',
      );
      showButtons(button('again', 'New quiz', 'go') + button('toop', 'Back to lessons'));
      return;
    }
    if (state.quiz.ans)
      showMessage(
        state.quiz.right ? `Correct: ${state.quiz.ans}` : `The answer is ${q.l.m[q.i].san}`,
        (state.quiz.right && state.quiz.ans !== q.l.m[q.i].san
          ? `This lesson plays ${q.l.m[q.i].san}, but your move is also in the course. `
          : '') + q.l.m[q.i].text,
        { bad: !state.quiz.right },
      );
    else
      showMessage(
        'What is the best move?',
        (q.i ? `Your opponent just played ${moveNumber(q.i - 1)}${q.l.m[q.i - 1].san}. ` : '') +
          'Play it on the board. You get one try.',
      );
    showButtons(
      state.quiz.ans
        ? button(
            'qn',
            state.quiz.n + 1 < state.quiz.q.length ? 'Next question' : 'See result',
            'go big',
          )
        : button('qs', 'Show the answer'),
    );
  }

  function answer(san) {
    state.answerQuestion(san);
    app.refresh();
  }

  // ---------- Explore: you play White, Black answers from the course or Stockfish ----------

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

  function whitePanel(last) {
    const g = state.explore,
      o = g.opts,
      n = g.path.length,
      w = g.path[n - 2],
      mine = last?.color === 'w',
      next = !o && !mine ? app.course.movesFrom(position()) : [],
      end = findEnding(g);
    showHeader(
      state.opening.title,
      'You play White. Black answers from the course when it can, and Stockfish answers the rest.',
      'hub',
    );
    showTabs(OPTABS(), 'white');
    const wt = w?.off && w.text ? w.text + '\n' : '',
      tail =
        next.length || end || last?.eng || !last
          ? ''
          : '\nThat is the end of this course line. Keep playing and Stockfish will answer.';
    if (end) showMessage(moveNumber(n - 1) + last.san + ', ' + low(end), last.text);
    else if (g.fail) showMessage('Stockfish is not available', g.fail, { bad: true });
    else if (o)
      showMessage(
        `${moveNumber(n - 1)}${last.san}: Black has ${o.length} good answers`,
        (last.text ? last.text + '\n' : '') +
          (o[0].eng
            ? 'Stockfish rates these about the same. Which one should Black play?'
            : 'Which line should Black play?'),
      );
    else if (!last) showMessage('Play any White move', 'Use the board, or pick a move below.');
    else if (mine)
      showMessage(
        moveNumber(n - 1) + last.san,
        g.wait ? app.loadingText() || g.wait : last.text || 'Black is thinking',
      );
    else
      showMessage(
        'Black plays ' + moveNumber(n - 1) + last.san,
        wt + (last.text || 'Main-line move.') + tail,
      );
    if (o) {
      const t = o[0].eng ? o.map((m) => m.score) : names(o);
      showContent(
        `<div class="opts">${o.map((m, i) => `<button data-o="${i}"><b>${moveNumber(n)}${m.san}: ${escapeHtml(t[i])}</b>${escapeHtml(m.text)}</button>`).join('')}</div>`,
      );
    } else if (next.length)
      showContent(
        `<p class="cap2" style="margin-bottom:6px">White moves covered in the course</p><div class="opts small">${next.map((m) => `<button data-w="${m.san}">${m.san}</button>`).join('')}</div>`,
      );
    showMoves(g.path, n, null, true);
    showButtons(
      (g.fail ? button('wretry', 'Try again', 'go') : '') +
        button('wnew', 'New game', '', !n) +
        button('wundo', 'Take back', '', !n) +
        (end
          ? button('greview', 'Game Review', 'go', n < 2)
          : button('finish', 'Finish', 'go', n < 2)),
    );
  }

  function reply() {
    app.halt();
    const o = app.course.movesFrom(position());
    if (findEnding(state.explore)) {
      app.refresh();
      return;
    }
    if (o.length > 1) state.updateExplore(state.explore, { opts: o });
    else if (o.length)
      timer = setTimeout(() => {
        state.addExploreMove(state.explore, o[0]);
        app.refresh();
      }, 700);
    else {
      ask();
      return;
    }
    app.refresh();
  }

  // Stockfish answers for Black: rate White's last move first, then find up to 3 replies with close scores
  async function ask() {
    const g = state.explore,
      job = g.job,
      live = () => state.explore === g && g.job === job,
      last = g.path.at(-1);
    state.updateExplore(g, { wait: 'Getting Stockfish ready' });
    app.refresh();
    try {
      await analysis.prepare();
      if (!live()) return;
      state.updateExplore(g, {
        wait: 'This move is not in the course. Stockfish is thinking for Black.',
      });
      app.refresh();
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
            text:
              capitalize(e.reasons.join(', ')) +
              '.' +
              (x.pv.length > 1 ? ` Likely line: ${l}` : ''),
          };
        });
      state.updateExplore(g, { wait: null });
      if (o.length > 1) {
        state.updateExplore(g, { opts: o });
        state.resetBoard();
      } else state.addExploreMove(g, o[0]);
      app.refresh();
    } catch (e) {
      console.error(e);
      if (!live()) return;
      state.updateExplore(g, {
        wait: null,
        fail: app.engineProblem(e) + ' You can also take back and play a course move.',
      });
      app.refresh();
    }
  }

  function white(mv) {
    const before = position();
    let e = app.course.movesFrom(before).find((m) => m.san === mv.san);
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

  // ---------- what the user does ----------

  function openLesson(id, m = 'learn') {
    state.startLesson(app.course.lessons.find((l) => l.id === id));
    app.openScreen(m);
    auto();
  }

  // Leaves the current screen and opens another one that needs its own state
  const enter = (open) => () => {
    app.halt();
    open();
    app.refresh();
  };
  const tabs = {
    op: () => app.openScreen('op'),
    plans: () => app.openScreen('plans'),
    mix: enter(state.openRandomPractice),
    white: enter(state.openExplore),
    quiz: enter(state.startQuiz),
    learn: () => openLesson(state.lesson.id),
    drill: () => openLesson(state.lesson.id, 'drill'),
  };
  const actions = {
    opnext: () => app.goToAddress(state.opening.lines.find((l) => !state.learned.has(l.id)).id),
    toop: () => app.goToAddress(state.opening.id),
    todrill: tabs.drill,
    restart: tabs.drill,
    nextl: () =>
      app.goToAddress(
        state.opening.lines[
          (state.opening.lines.indexOf(state.lesson) + 1) % state.opening.lines.length
        ].id,
      ),
    setup: tabs.mix,
    mixgo: () => {
      if (!state.round) {
        app.halt();
        state.openRandomPractice();
      }
      mixNext();
    },
    mall: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, true);
      app.save();
      app.refresh();
    },
    mnone: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, false);
      app.save();
      app.refresh();
    },
    mnew: () => {
      for (const l of state.opening.own) state.selectLesson(l.id, !state.learned.has(l.id));
      app.save();
      app.refresh();
    },
    again: tabs.quiz,
    qs: () => answer(null),
    qn: () => {
      if (state.nextQuestion()) app.save();
      app.refresh();
    },
    wnew: tabs.white,
    wretry: reply,
    wundo: () => {
      app.halt();
      state.takeBackExplore();
      app.refresh();
    },
    reset: (clicked) => {
      if (!ui.isConfirmed(clicked, 'Press again to confirm')) return;
      state.resetProgress();
      app.save();
      app.refresh();
    },
  };
  const content = {
    click(event) {
      const d = event.target.closest('button')?.dataset;
      if (!d) return;
      if (d.w) white({ san: d.w });
      else if (d.o) {
        state.chooseReply(d.o);
        app.refresh();
      } else if (d.op) app.goToAddress(d.op);
      else if (d.l) app.goToAddress(d.l);
    },
    // Lessons for random practice: u-... selects a whole group, m-... one lesson
    change(event) {
      const { id, checked } = event.target;
      const name = id.slice(2);
      const { units, own, side } = state.opening;
      const changed = id.startsWith('u-')
        ? units.find((unit) => unit.id === name).lines.filter((lesson) => lesson.side === side)
        : own.filter((lesson) => lesson.id === name);
      for (const lesson of changed) state.selectLesson(lesson.id, checked);
      app.save();
      ui.keepScroll(app.refresh);
      ui.focusContent('#' + id, { preventScroll: true });
    },
  };

  const PANELS = {
    hub: hubPanel,
    op: opPanel,
    plans: plansPanel,
    quiz: quizPanel,
    mix: mixPanel,
    white: whitePanel,
    learn: lessonPanel,
    drill: lessonPanel,
  };
  return {
    screens: Object.keys(PANELS),
    section: () => 'openings',
    // Opens the page of this address. Returns false if it does not belong here.
    open(address) {
      const opening = OPENINGS.find(({ id }) => id === address);
      if (address === 'openings') app.openScreen('hub');
      else if (opening) {
        state.setOpening(opening);
        app.openScreen('op');
      } else if (app.course.lessons.some(({ id }) => id === address)) openLesson(address);
      else return false;
      return true;
    },
    stop: () => clearTimeout(timer),
    position,
    target,
    view,
    render: (last, next) => PANELS[state.mode](last, next),
    choosesPromotion: () => state.mode === 'white',
    move(move, expected) {
      if (state.mode === 'quiz') answer(move.san);
      else if (state.mode === 'white') white(move);
      else tryLessonMove(move, expected);
    },
    canStep: () => state.mode === 'learn',
    // Back from the review of an Explore game
    resume() {
      if (state.explore.path.at(-1)?.color === 'w') reply();
      else app.refresh();
    },
    gameInfo: () => ({
      you: 'w',
      isFinalPosition: true,
      names: { w: 'You', b: 'Course' },
      flip: false,
    }),
    newGame: tabs.white,
    actions,
    tabs,
    content,
  };
};

{
  const { START_FEN, colorName, positionKey, buildPath, findEnding, capitalize } = ChessApp.utils;
  const { formatLine, explainMove } = ChessApp.explain;
  const { state, storage, analysis, boardView, ui } = ChessApp;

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
  const lessons = [];
  for (const o of OPENINGS) {
    o.fen = o.moves ? buildPath(o.moves.split(' ')).at(-1).fen : START_FEN;
    o.lines = o.units.flatMap((u) => u.lines);
    o.own = o.lines.filter((l) => l.side === o.side);
    o.book = new Map();
    for (const l of o.lines) {
      l.o = o;
      l.m = parse(l);
      lessons.push(l);
      ChessApp.openingBook.addLine(l.m.map((m) => m.san));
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
  for (const l of lessons)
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
  const course = {
    lessons,
    movesFrom: (fen) => [...(tree.get(positionKey(fen))?.values() || [])],
    textFor: (move) => tree.get(positionKey(move.before))?.get(move.san)?.text || '',
  };

  // ---------- modes ----------
  // What a mode may use besides the shared modules. Modes never call each other.
  const app = {
    course,
    save,
    refresh, // draw, then ask the engine for what is missing
    halt, // drop all running work
    target, // the move the user may make now, or null
    goTo, // show the position after this many moves
    openScreen,
    goToAddress,
    showCard,
    loadingText,
    engineProblem,
    describeMove,
    isBad,
    resume: () => currentMode().resume(), // go on after a review
    gameInfo: () => currentMode().gameInfo(),
  };
  // What a mode offers:
  //   screens            values of state.mode that belong to it
  //   section()          entry of the menu to mark: 'play', 'review' or 'openings'
  //   position()         FEN on the board
  //   target()           {color, from, to} the user may move, from and to are the hint; or null
  //   view()             {last, flip, grades, marks, markColor, players, score} for the board.
  //                      score: null while the engine is thinking, undefined for no evaluation bar
  //   render(last, target)   fills the panel
  //   move(move, target)     the user made a legal move
  //   choosesPromotion()     whether to ask for the piece
  //   canStep()              whether the arrow keys move through the game
  //   actions, tabs          functions by button ID and by tab name
  //   content                functions by event type, for what the panel contains
  // Only where needed: analyse() after drawing, stop() when work is dropped,
  //   resume(), gameInfo() -> {you, isFinalPosition, names, flip} and newGame() for games that can be reviewed
  const modes = {
    play: ChessApp.modes.play(app),
    review: ChessApp.modes.review(app),
    openings: ChessApp.modes.openings(app),
  };
  const modeOfScreen = new Map(
    Object.values(modes).flatMap((mode) => mode.screens.map((screen) => [screen, mode])),
  );
  const currentMode = () => modeOfScreen.get(state.mode);

  // ---------- state ----------
  const { opponentCount } = modes.play;
  state.restore(storage.load(), { opening: OPENINGS[0], lessons, botCount: opponentCount });

  let saveProblem = ''; // why the last save failed, or ''
  // Saves everything. If the browser refuses, the site goes on and says so until a later save works.
  function save() {
    const problem = storage.save(state.snapshot());
    if (problem !== saveProblem) ui.showSaveProblem(problem);
    saveProblem = problem;
  }

  // ---------- engine messages ----------
  // What to tell the user when the engine failed
  function engineProblem(error) {
    if (location.protocol === 'file:')
      return 'Browsers block the engine when the file is opened directly. Open it with start.bat or use the link.';
    return error.name === 'EngineLoadError'
      ? 'The chess engine could not be loaded. Check your internet connection and try again.'
      : 'Stockfish could not load or finish. Please try again.';
  }
  function loadingText() {
    const percent = analysis.loadingPercent();
    return percent === null ? '' : `Loading Stockfish ${percent}% (7 MB, first time only)`;
  }

  // Drops all running work, for example when another screen opens
  function halt() {
    for (const mode of Object.values(modes)) mode.stop?.();
    analysis.cancelAll();
    state.cancelWork();
  }

  // ---------- explaining a move (while playing and in the review) ----------
  function isBad(grade) {
    return ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(grade);
  }
  // spoil=false hides how to punish the move (used for the computer's mistakes while you play)
  function describeMove(path, i, o, A, Bv, spoil = true) {
    const e = path[i],
      prev = path[i - 1]?.move,
      t = [],
      why = (f, u, l) => capitalize(explainMove(f, u, l)?.reasons.join(', ') || ''),
      dot = (s) => s && s + '.',
      mine = dot(why(e.before, e.uci, prev)),
      lessonText = course.textFor(e),
      best = o.loss ? formatLine(e.before, [o.best], 1) : '';
    if (o.c === 'book') {
      const n = ChessApp.openingBook.findName(path.slice(0, i + 1));
      t.push(n ? n + '.' : '', lessonText || mine);
    } else if (isBad(o.c)) {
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
      t.push(lessonText || mine);
      if (o.loss && best && spoil) t.push('Stockfish slightly prefers ' + best + '.');
    }
    return t.filter(Boolean).join('\n');
  }

  // ---------- drawing ----------
  // Shows the current state, then asks the engine for what is still missing on the screen
  function refresh() {
    draw();
    currentMode().analyse?.();
  }

  function target() {
    return state.promotion ? null : currentMode().target();
  }

  // Draws the whole screen from the state. Changes nothing and starts nothing.
  function draw() {
    const mode = currentMode();
    const game = new Chess(mode.position());
    const next = target();
    const { last, flip, grades, marks, markColor, players, score } = mode.view();
    const player = (color) => ({ name: colorName(color), piece: 'p', ...players?.[color] });

    ui.showMode(state.mode, mode.section());
    boardView.showBoard({
      game,
      flip,
      last,
      selected: state.selected,
      canMove: !!next,
      hint: next && [state.hintLevel > 0 && next.from, state.hintLevel > 1 && next.to],
      grades: grades || new Map(),
      marks: marks || [],
      markColor: markColor || '#e08a00',
    });
    boardView.showPlayers(game, flip, { w: player('w'), b: player('b') });
    if (score) boardView.showEvaluation(score, flip);
    else if (score === null) boardView.keepEvaluation(flip);
    else boardView.hideEvaluation();

    ui.clearPanel();
    mode.render(last, next);
    if (state.promotion) ui.showPromotion();
    showCard();
  }

  // The card shown when a game ends
  function showCard() {
    const game = state.playedGame();
    const canShow = game && !state.promotion && (game.path.length > 1 || game.over);
    if (!canShow) {
      ui.hideCard();
      return;
    }
    const { you, isFinalPosition } = app.gameInfo();
    const end = findEnding(game);
    if (!state.cardOpen && !(end && isFinalPosition && !state.isCardClosed())) {
      ui.hideCard();
      return;
    }
    ui.showCard({
      end,
      winner: state.winner(game),
      you,
      error: game.err,
      canReview: game.path.length > 1,
    });
  }

  // ---------- moving pieces ----------
  // promotion: the chosen piece, if the user was asked. Returns false if the move is not possible.
  function tryMove(from, to, promotion) {
    const mode = currentMode();
    const next = target();
    const move = new Chess(mode.position()).move({ from, to, promotion: promotion || 'q' });
    if (!next || !move) return false;
    state.select(null);
    if (move.promotion && !promotion && mode.choosesPromotion()) {
      state.askPromotion(from, to);
      refresh();
    } else mode.move(move, next);
    return true;
  }

  // The user clicked a square: move the selected piece there, or select what stands on it
  function pick(square) {
    const next = target();
    if (!next) return;
    const { selected } = state;
    if (selected && selected !== square && tryMove(selected, square)) return;
    const piece = new Chess(currentMode().position()).get(square);
    const canSelect = piece && piece.color === next.color && state.selected !== square;
    state.select(canSelect ? square : null);
    refresh();
  }

  function unselect() {
    state.select(null);
    refresh();
  }

  boardView.bind({
    canMove: () => !!target(),
    isSelected: (square) => state.selected === square,
    pick,
    unselect,
    // to is undefined when the piece was dropped outside the board
    drop(from, to) {
      if (!to || !tryMove(from, to)) unselect();
    },
  });

  // ---------- navigation ----------
  function goTo(count) {
    state.goTo(count);
    refresh();
  }
  const step = (by) => goTo((state.viewedGame()?.at ?? state.step) + by);

  function openScreen(screen) {
    halt();
    state.openScreen(screen);
    refresh();
    ui.scrollToTop();
  }

  function goToAddress(address) {
    if (location.hash === '#' + address) openAddress();
    else location.hash = address;
  }
  // Opens the screen of the address in the browser: #review, #openings, an opening, a lesson, or else Play
  function openAddress() {
    const address = location.hash.slice(1);
    if (address === 'review') openScreen('review');
    else if (modes.openings.open(address)) return;
    else if (state.mode === 'review' && state.review.from === 'play') modes.review.backToGame();
    else modes.play.open();
  }

  // ---------- what the user does ----------
  // Buttons that more than one mode shows
  const sharedActions = {
    xfirst: () => goTo(0),
    xprev: () => step(-1),
    xnext: () => step(1),
    xlast: () => goTo(1e9),
    vnext: () => step(1),
    xflip() {
      state.flipBoard();
      refresh();
    },
    hint() {
      state.giveHint();
      refresh();
    },
    finish() {
      state.openCard();
      showCard();
    },
    greview: modes.review.reviewPlayedGame,
  };

  // Returns true if the event was the choice of a piece for a promotion
  function choosePromotion(event) {
    const choice = event.type === 'click' && event.target.closest('[data-q]');
    if (!choice) return false;
    const [from, to] = state.takePromotion();
    const piece = choice.dataset.q;
    if (piece) tryMove(from, to, piece);
    else refresh();
    return true;
  }

  ui.bind({
    openSection(name) {
      if (name === 'review') modes.review.showOwnReview();
      goToAddress(name);
    },
    goBack(to) {
      if (to === 'game') modes.review.backToGame();
      else goToAddress(to === 'hub' ? 'openings' : state.opening.id);
    },
    openTab: (name) => currentMode().tabs[name](),
    press: (id, button) => (currentMode().actions[id] || sharedActions[id])?.(button),
    useContent(event) {
      if (!choosePromotion(event)) currentMode().content[event.type]?.(event);
    },
    goToMove: goTo,
    reviewGame: modes.review.reviewPlayedGame,
    closeCard() {
      state.closeCard();
      refresh();
    },
    newGame() {
      state.closeCard();
      currentMode().newGame();
    },
    canStep: () => currentMode().canStep(),
    step,
  });

  addEventListener('hashchange', openAddress);
  analysis.onLoadingProgress(draw);
  openAddress();
}
