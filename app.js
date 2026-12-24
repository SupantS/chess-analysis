// Connects state, logic, the two views and the modes: prepares the course, draws the screen, passes on what the
// user does and changes between screens. What belongs to one mode only is in js/mode-*.js.
'use strict';
{
  const { START_FEN, colorName, positionKey, buildPath, findEnding, capitalize } = ChessApp.utils;
  const { formatLine, explainMove } = ChessApp.explain;
  const { state, storage, analysis, boardView, ui } = ChessApp;

  // ---------- opening library ----------
  // Turns the text of a lesson into moves with comments, arrows and squares
  const parse = (lesson) => {
    const game = new Chess(),
      moves = [];
    for (const token of lesson.pgn.matchAll(/\{([^}]*)\}|([^\s{}]+)/g)) {
      if (token[1] !== undefined) {
        const commented = moves[moves.length - 1];
        commented.marks = [...token[1].matchAll(/@([a-h1-8]+)/g)].map((mark) => mark[1]);
        commented.text = token[1].replace(/\s*@[a-h1-8]+/g, '').trim();
        continue;
      }
      const before = game.fen(),
        move = game.move(token[2]);
      if (!move) {
        console.error('illegal move:', lesson.id, token[2]);
        break;
      }
      moves.push({
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color,
        before,
        fen: game.fen(),
        text: '',
        marks: [],
        move,
      });
    }
    return moves;
  };
  const lessons = [];
  for (const opening of OPENINGS) {
    opening.fen = opening.moves ? buildPath(opening.moves.split(' ')).at(-1).fen : START_FEN;
    opening.lines = opening.units.flatMap((unit) => unit.lines);
    opening.own = opening.lines.filter((lesson) => lesson.side === opening.side);
    opening.book = new Map();
    for (const lesson of opening.lines) {
      lesson.opening = opening;
      lesson.moves = parse(lesson);
      lessons.push(lesson);
      ChessApp.openingBook.addLine(lesson.moves.map((move) => move.san));
      // every move the opening teaches in each position, used to mark the quiz
      lesson.moves.forEach((move, index) => {
        if (move.color !== lesson.side) return;
        const key = lesson.side + positionKey(move.before);
        if (!opening.book.has(key)) opening.book.set(key, { lesson, index, accepted: new Set() });
        opening.book.get(key).accepted.add(move.san);
      });
    }
  }
  // Course trees, one for each opening: position -> moves, from its lessons where the learner plays Black
  const trees = new Map(OPENINGS.map((opening) => [opening, new Map()]));
  for (const lesson of lessons)
    if (lesson.side === 'b')
      for (const move of lesson.moves) {
        const tree = trees.get(lesson.opening);
        const key = positionKey(move.before);
        if (!tree.has(key)) tree.set(key, new Map());
        const choices = tree.get(key);
        if (!choices.has(move.san)) choices.set(move.san, { ...move, lines: [] });
        const known = choices.get(move.san);
        known.lines.push(lesson);
        if (move.text.length > known.text.length) {
          known.text = move.text;
          known.marks = move.marks;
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
  function describeMove(path, index, grade, linesBefore, linesAfter, spoil = true) {
    const record = path[index],
      previous = path[index - 1]?.move,
      sentences = [],
      why = (fen, uci, previousMove) =>
        capitalize(explainMove(fen, uci, previousMove)?.reasons.join(', ') || ''),
      dot = (text) => text && text + '.',
      reason = dot(why(record.before, record.uci, previous)),
      lessonText = course.textFor(record),
      best = grade.loss ? formatLine(record.before, [grade.best], 1) : '';
    if (grade.name === 'book') {
      const opening = ChessApp.openingBook.findName(path.slice(0, index + 1));
      sentences.push(opening ? opening + '.' : '', lessonText || reason);
    } else if (isBad(grade.name)) {
      if (!spoil) {
        sentences.push(reason, 'It is not the best move. Look for a strong reply.');
      } else {
        if (grade.name === 'miss')
          sentences.push('The opponent had just slipped, and this move lets the chance go.');
        sentences.push(
          colorName(record.color) +
            "'s winning chances fall from " +
            Math.round(grade.before) +
            '% to ' +
            Math.round(grade.after) +
            '%.',
        );
        const answer = linesAfter[0];
        if (answer.uci)
          sentences.push(
            'The problem is ' +
              formatLine(record.fen, [answer.uci], 1) +
              '. ' +
              dot(why(record.fen, answer.uci, record.move)),
          );
        sentences.push(
          'Better was ' + best + '. ' + dot(why(record.before, grade.best, previous)),
          'Likely line: ' + formatLine(record.before, linesBefore[0].pv, 5),
        );
      }
    } else {
      if (grade.name === 'brilliant')
        sentences.push('It lets a piece be taken, yet it is the best move or just as good.');
      if (grade.name === 'great') sentences.push('Every other move is clearly worse.');
      if (grade.name === 'forced') sentences.push('The only legal move.');
      sentences.push(lessonText || reason);
      if (grade.loss && best && spoil) sentences.push('Stockfish slightly prefers ' + best + '.');
    }
    return sentences.filter(Boolean).join('\n');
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
    const { promotion } = state;
    boardView.showPromotion(promotion && { to: promotion[1], color: game.turn(), flip: !!flip });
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

  // The user chose a piece for the pawn, or '' to take the move back
  function promote(piece) {
    const [from, to] = state.takePromotion();
    if (piece) tryMove(from, to, piece);
    else refresh();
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
    promote,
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
      const choice = event.type === 'click' && event.target.closest('[data-q]');
      if (choice) promote(choice.dataset.q);
      else currentMode().content[event.type]?.(event);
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
