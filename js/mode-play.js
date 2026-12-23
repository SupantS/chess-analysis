// Play: a game against the computer or between two players, with coach, evaluation bar and hints.
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
globalThis.ChessApp ??= {};
ChessApp.modes ??= {};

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
    { piece: 'p', name: 'Pawn', level: 'Beginner', noise: 240 },
    { piece: 'n', name: 'Knight', level: 'Casual', noise: 100 },
    { piece: 'b', name: 'Bishop', level: 'Level 1400', elo: 1400 },
    { piece: 'r', name: 'Rook', level: 'Level 1800', elo: 1800 },
    { piece: 'q', name: 'Queen', level: 'Level 2200', elo: 2200 },
    { piece: 'k', name: 'King', level: 'Full strength' },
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
      if (play.bot !== null && yours?.grade && yours.color === play.you && last.to !== yours.to)
        grades.set(yours.to, yours.grade.name);
      if (last.grade) grades.set(last.to, last.grade.name);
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
    const { name, level, piece } = BOTS[bot];
    const computer = { name: `${name} (${level.toLowerCase()})`, piece, thinking: play.busy };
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
    if (!e || e.grade || e.isGrading) return;
    state.setGrading(e, true);
    try {
      const r = await analysis.analyseMove(e);
      if (!r) {
        state.setGrading(e, false);
        return;
      }
      const previous = g.path[i - 1];
      const inBook = openingBook.isBookUpTo(g.path, i);
      state.setGrade(g, e, r, review.gradeMove(e, r[0], r[1], previous, previous?.grade, inBook));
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
            ? `<div class="bots">${BOTS.map((b, i) => `<button data-bot="${i}" aria-pressed="${i === state.options.bot}"><span class="ava">${pieceSvg({ type: b.piece, color: 'b' })}</span><b>${b.name}</b>${b.level}</button>`).join('')}</div><div class="seg" role="group" aria-label="Your color">${[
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
      name || (bot ? bot.level : 'Step back at any time to try another line.'),
    );
    const showEnd = end && state.isAtEnd();
    let foe = '';
    if (app.loadingText()) showMessage(app.loadingText(), 'You can keep playing while it loads.');
    else if (state.play.fail)
      showMessage('Stockfish is not available', state.play.fail, { bad: true });
    else if (state.options.coach) {
      const tell = (j, spoil) => {
        const e = state.play.path[j];
        if (e.grade)
          showMessage(
            e.san + ' is ' + GRADES[e.grade.name][2],
            app.describeMove(state.play.path, j, e.grade, e.analyses[0], e.analyses[1], spoil),
            {
              grade: e.grade.name,
              score: e.analyses[1][0],
              bad: app.isBad(e.grade.name),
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
        foe = `<div class="foe">${e.grade ? gradeBadge(e.grade.name) : ''}<div><b>${bot.name} played ${moveNumber(i)}${e.san}</b><br>${e.grade ? escapeHtml(app.describeMove(state.play.path, i, e.grade, e.analyses[0], e.analyses[1], showEnd)).replace(/\n/g, ' ') : 'Looking at this move'}</div></div>`;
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
      state.options.coach ? (j) => state.play.path[j].grade?.name : null,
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
