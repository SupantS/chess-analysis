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
    const [best = ''] = state.hintMoves;
    return { color, from: best.slice(0, 2), to: best.slice(2, 4) };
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
    // One move is shown by its two squares; several also need arrows
    const marks = state.hintMoves.length > 1 ? state.hintMoves : [];
    return { last, flip: play.flip, grades, players: players(), score, marks };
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
  async function coach(game, index) {
    const record = game.path[index];
    if (!record || record.grade || record.isGrading) return;
    state.setGrading(record, true);
    try {
      const analyses = await analysis.analyseMove(record);
      if (!analyses) {
        state.setGrading(record, false);
        return;
      }
      const previous = game.path[index - 1];
      const inBook = openingBook.isBookUpTo(game.path, index);
      state.setGrade(
        game,
        record,
        analyses,
        review.gradeMove(record, analyses[0], analyses[1], previous, previous?.grade, inBook),
      );
      if (isShown(game)) app.refresh();
    } catch (error) {
      console.error(error);
      state.setGameError(game, app.engineProblem(error));
      if (isShown(game)) app.refresh();
    }
  }

  // Fills the evaluation bar once the result is there
  function evaluateShownPosition() {
    const game = state.play,
      fen = position();
    if (analysis.knownResult(fen)) return;
    const isWaiting = analysis.isPending(fen); // someone else asked for it and handles errors
    if (!isWaiting && game.fail) return;
    analysis
      .analysePosition(fen)
      .then((lines) => {
        if (lines && isShown(game) && position() === fen)
          boardView.showEvaluation(lines[0], state.play.flip);
      })
      .catch((error) => {
        if (isWaiting) return;
        console.error(error);
        if (state.play !== game || game.fail) return;
        state.setGameError(game, app.engineProblem(error));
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

  function hintHtml(last) {
    const moves = state.hintMoves.map((uci) => {
      const reasons = explainMove(position(), uci, last?.move)?.reasons.join(', ') || '';
      return `${escapeHtml(formatLine(position(), [uci], 1))}. ${escapeHtml(capitalize(reasons))}.`;
    });
    if (!moves.length) return '';
    const text =
      moves.length > 1
        ? 'Hint: these moves are about equally good.<br>' + moves.join('<br>')
        : 'Hint: ' + moves[0];
    return `<p class="cap2" style="margin-top:8px">${text}</p>`;
  }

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
            ? `<div class="bots">${BOTS.map((opponentInfo, index) => `<button data-bot="${index}" aria-pressed="${index === state.options.bot}"><span class="ava">${pieceSvg({ type: opponentInfo.piece, color: 'b' })}</span><b>${opponentInfo.name}</b>${opponentInfo.level}</button>`).join('')}</div><div class="seg" role="group" aria-label="Your color">${[
                ['w', 'White'],
                ['r', 'Random'],
                ['b', 'Black'],
              ]
                .map(
                  ([side, name]) =>
                    `<button data-side="${side}" aria-pressed="${state.options.side === side}">${name}</button>`,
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
    const moveCount = state.play.path.length,
      end = findEnding(state.play),
      bot = state.play.bot !== null ? BOTS[state.play.bot] : null,
      index = state.play.at - 1,
      name = openingBook.findName(state.play.path.slice(0, state.play.at)),
      board = new Chess(position()),
      turn = board.turn();
    showHeader(
      bot ? 'You vs ' + bot.name : 'Two players',
      name || (bot ? bot.level : 'Step back at any time to try another line.'),
    );
    const showEnd = end && state.isAtEnd();
    let reply = '';
    if (app.loadingText()) showMessage(app.loadingText(), 'You can keep playing while it loads.');
    else if (state.play.fail)
      showMessage('Stockfish is not available', state.play.fail, { bad: true });
    else if (state.options.coach) {
      const tell = (moveIndex, spoil) => {
        const record = state.play.path[moveIndex];
        if (record.grade)
          showMessage(
            record.san + ' is ' + GRADES[record.grade.name][2],
            app.describeMove(
              state.play.path,
              moveIndex,
              record.grade,
              record.analyses[0],
              record.analyses[1],
              spoil,
            ),
            {
              grade: record.grade.name,
              score: record.analyses[1][0],
              bad: app.isBad(record.grade.name),
            },
          );
        else showMessage(moveNumber(moveIndex) + record.san, 'Looking at this move');
      };
      if (!last)
        showMessage(
          bot && state.play.you === 'b' ? 'Good luck' : colorName(turn) + ' to move',
          bot && state.play.you === 'b'
            ? bot.name + ' starts.'
            : 'Play a move and I will tell you what I think of it.',
        );
      // in a computer game keep talking about your move, and add the reply underneath
      else if (bot && last.color !== state.play.you && index > 0) {
        tell(index - 1, true);
        const record = last;
        reply = `<div class="foe">${record.grade ? gradeBadge(record.grade.name) : ''}<div><b>${bot.name} played ${moveNumber(index)}${record.san}</b><br>${record.grade ? escapeHtml(app.describeMove(state.play.path, index, record.grade, record.analyses[0], record.analyses[1], showEnd)).replace(/\n/g, ' ') : 'Looking at this move'}</div></div>`;
      } else tell(index, !bot || last.color === state.play.you);
    }
    showContent(reply + hintHtml(last) + `<div>${switches()}</div>`);
    showMoves(
      state.play.path,
      state.play.at,
      state.options.coach ? (moveIndex) => state.play.path[moveIndex].grade?.name : null,
    );
    showButtons(
      iconButton('xfirst', 'First move', !state.play.at) +
        iconButton('xprev', 'Back', !state.play.at) +
        iconButton('xnext', 'Forward', state.isAtEnd()) +
        iconButton('xlast', 'Last move', state.isAtEnd()) +
        iconButton('xflip', 'Flip board') +
        (state.play.fail ? button('pretry', 'Try again', 'go') : '') +
        (end
          ? button('pnew', 'New game') + button('greview', 'Game Review', 'go', moveCount < 2)
          : bot
            ? button('phint', 'Hint', '', !app.target()) +
              button('pundo', 'Take back', '', moveCount < (state.play.you === 'w' ? 1 : 2)) +
              button('presign', 'Resign', '', !moveCount)
            : (state.options.hint ? button('phint', 'Hint', '', !app.target()) : '') +
              button('pundo', 'Take back', '', !moveCount) +
              button('pnew', 'New game') +
              button('finish', 'Finish', 'go', moveCount < 2)),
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
    const game = state.play,
      moveCount = game.path.length,
      fen = game.path.at(-1)?.fen || START_FEN;
    if (
      state.mode !== 'play' ||
      game.stage !== 'on' ||
      game.bot === null ||
      findEnding(game) ||
      new Chess(fen).turn() === game.you ||
      game.busy
    )
      return;
    const level = BOTS[game.bot],
      session = analysis.currentSession(),
      isCurrent = () =>
        state.play === game &&
        analysis.isCurrent(session) &&
        game.path.length === moveCount &&
        !game.over,
      started = Date.now();
    state.setThinking(game, true);
    app.refresh();
    try {
      await analysis.prepare();
      if (!isCurrent()) return;
      if (state.options.coach && moveCount) {
        await coach(game, moveCount - 1);
        if (!isCurrent()) return;
        // the engine failed: wait for Try again
        if (game.fail) {
          state.setThinking(game, false);
          app.refresh();
          return;
        }
      }
      const lines = await analysis.analyse(
        fen,
        level.elo ? 350 : 900,
        level.noise ? 80 : 1,
        isCurrent,
        level.noise ? { depth: 4 } : level.elo ? { elo: level.elo } : {},
      );
      if (!isCurrent()) return;
      let uci = lines.move;
      if (level.noise) {
        const sign = colorName(new Chess(fen).turn()) === 'White' ? 1 : -1,
          random = () =>
            Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random());
        uci = lines
          .map((line) => [
            Math.max(-1500, Math.min(1500, sign * line.cp)) + level.noise * random(),
            line.uci,
          ])
          .sort((first, second) => second[0] - first[0])[0]?.[1];
      }
      const wait = 500 - (Date.now() - started);
      if (wait > 0) await new Promise((done) => setTimeout(done, wait));
      if (!isCurrent()) return;
      const board = new Chess(fen),
        move = applyUci(board, uci || '');
      if (!move) throw Error('no move');
      state.addComputerMove(game, createMoveRecord(fen, move, board.fen()));
      app.save();
      app.refresh();
    } catch (error) {
      console.error(error);
      if (isCurrent()) {
        state.setThinking(game, false);
        state.setGameError(game, app.engineProblem(error));
        app.refresh();
      }
    }
  }

  function playMove(chosen) {
    let record = null; // the same move as before is only replayed
    if (state.play.path[state.play.at]?.san !== chosen.san || state.play.bot !== null) {
      const before = position(),
        game = new Chess(before),
        move = game.move(chosen.san);
      record = createMoveRecord(before, move, game.fen());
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
        game = state.play;
      try {
        const lines = await analysis.analysePosition(fen);
        if (lines && isShown(game) && position() === fen && app.target()) {
          const best = lines[0].uci;
          state.showHint([best]);
          app.refresh();
          const session = analysis.currentSession();
          const isWanted = () =>
            analysis.isCurrent(session) && isShown(game) && position() === fen && !!state.hintLevel;
          const moves = await analysis.findSimilarMoves(fen, best, isWanted);
          if (moves.length > 1 && isWanted()) {
            state.showHint(moves);
            app.refresh();
          }
        }
      } catch (error) {
        console.error(error);
        state.setGameError(game, app.engineProblem(error));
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
