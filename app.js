// Connects state, logic, the two views and the modes: prepares the course, draws the screen, passes on what the
// user does and changes between screens. What belongs to one mode only is in js/mode-*.js.
'use strict';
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
      l.opening = o;
      l.moves = parse(l);
      lessons.push(l);
      ChessApp.openingBook.addLine(l.moves.map((m) => m.san));
      // every move the opening teaches in each position, used to mark the quiz
      l.moves.forEach((m, i) => {
        if (m.color !== l.side) return;
        const k = l.side + positionKey(m.before);
        if (!o.book.has(k)) o.book.set(k, { lesson: l, index: i, accepted: new Set() });
        o.book.get(k).accepted.add(m.san);
      });
    }
  }
  // Course trees, one for each opening: position -> moves, from its lessons where the learner plays Black
  const trees = new Map(OPENINGS.map((opening) => [opening, new Map()]));
  for (const l of lessons)
    if (l.side === 'b')
      for (const m of l.moves) {
        const tree = trees.get(l.opening);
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
    // Moves that this opening teaches in a position
    movesFrom: (opening, fen) => [...(trees.get(opening).get(positionKey(fen))?.values() || [])],
    // The longest text about a move in any opening
    textFor(move) {
      const key = positionKey(move.before);
      const texts = [...trees.values()].map((tree) => tree.get(key)?.get(move.san)?.text || '');
      return texts.reduce((longest, text) => (text.length > longest.length ? text : longest), '');
    },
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
    if (o.name === 'book') {
      const n = ChessApp.openingBook.findName(path.slice(0, i + 1));
      t.push(n ? n + '.' : '', lessonText || mine);
    } else if (isBad(o.name)) {
      if (!spoil) {
        t.push(mine, 'It is not the best move. Look for a strong reply.');
      } else {
        if (o.name === 'miss')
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
      if (o.name === 'brilliant')
        t.push('It lets a piece be taken, yet it is the best move or just as good.');
      if (o.name === 'great') t.push('Every other move is clearly worse.');
      if (o.name === 'forced') t.push('The only legal move.');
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
