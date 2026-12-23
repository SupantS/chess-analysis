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
  const describeResult = (line) =>
    line.uci ? describeScore(line.cp) : line.cp ? 'checkmate' : 'a draw';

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
    const chances = state.review.result.chances,
      moveCount = state.review.path.length,
      xOf = (index) => (index / moveCount) * 100;
    return (
      '<div id="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Winning chances over the game; the white area is White"><polygon fill="#fff" points="0,100 ' +
      chances
        .map((chance, index) => xOf(index).toFixed(2) + ',' + (100 - chance).toFixed(2))
        .join(' ') +
      ' 100,100"/><path d="M0 50H100" stroke="#8d8983" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>' +
      state.review.result.moves
        .map((grade, index) =>
          KEYS.includes(grade.name)
            ? `<span class="dot c-${grade.name}" style="left:${xOf(index + 1)}%;top:${Math.max(8, Math.min(92, 100 - chances[index + 1]))}%"></span>`
            : '',
        )
        .join('') +
      `<span class="now" style="left:${xOf(state.review.at)}%"></span><span class="tip" hidden></span></div>`
    );
  }

  function reviewPanel() {
    const moveCount = state.review.path.length,
      names = state.review.names || {};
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
        names.w || names.b ? (names.w || 'White') + ' vs ' + (names.b || 'Black') : '',
        openingBook.findName(state.review.path),
      ]
        .filter(Boolean)
        .join(' · ') || Math.ceil(moveCount / 2) + ' moves',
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
    const index = state.review.at - 1,
      grade = state.review.result.moves[index],
      retrying = state.review.try;
    if (retrying) {
      showMessage(
        retrying.msg ? retrying.msg[0] : 'Find a better move than ' + state.review.path[index].san,
        retrying.msg
          ? retrying.msg[1]
          : 'You play ' + colorName(state.review.path[index].color) + '. Move on the board.',
        { bad: retrying.msg?.[2], grade: retrying.isSolved ? 'best' : '' },
      );
      showButtons(
        retrying.isSolved
          ? button('rvkey', 'Next key moment') + button('rvshow', 'Back to review', 'go')
          : button('hint', 'Hint', '', retrying.wait) + button('rvshow', 'Show the answer'),
      );
      return;
    }
    const accuracy = state.review.result.accuracy,
      percent = (value) => (value === null ? '-' : value.toFixed(1)),
      more = state.review.result.moves.some(
        (other, moveIndex) => moveIndex >= state.review.at && KEYS.includes(other.name),
      ),
      controls =
        iconButton('xfirst', 'First move', !state.review.at) +
        iconButton('xprev', 'Back', !state.review.at) +
        iconButton('xnext', 'Forward', state.review.at >= moveCount) +
        iconButton('xlast', 'Last move', state.review.at >= moveCount) +
        iconButton('xflip', 'Flip board');
    if (!state.review.at) {
      const worst = state.review.result.moves.reduce(
          (worstSoFar, other, moveIndex) =>
            other.loss > (worstSoFar < 0 ? 9.99 : state.review.result.moves[worstSoFar].loss)
              ? moveIndex
              : worstSoFar,
          -1,
        ),
        countOf = (name, color) =>
          state.review.result.moves.filter(
            (other, moveIndex) =>
              other.name === name && state.review.path[moveIndex].color === color,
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
          describeResult(state.review.analyses[moveCount][0]) +
          '.',
      );
      showContent(
        graph() +
          `<table class="sum" style="margin-top:10px"><thead><tr><th></th><th scope="col">${escapeHtml(names.w || 'White')}</th><th scope="col">${escapeHtml(names.b || 'Black')}</th></tr></thead><tbody><tr class="acc"><th scope="row">Accuracy</th><td><b>${percent(accuracy.w)}</b></td><td><b class="k">${percent(accuracy.b)}</b></td></tr>` +
          Object.keys(GRADES)
            .map((name) => [name, countOf(name, 'w'), countOf(name, 'b')])
            .filter((row) => row[1] + row[2])
            .map(
              ([name, white, black]) =>
                `<tr><th scope="row"><span>${gradeBadge(name)}${GRADES[name][1]}</span></th><td>${white}</td><td>${black}</td></tr>`,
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
      state.review.path[index].san + ' is ' + GRADES[grade.name][2],
      app.describeMove(
        state.review.path,
        index,
        grade,
        state.review.analyses[index],
        state.review.analyses[index + 1],
      ),
      {
        grade: grade.name,
        score: state.review.analyses[index + 1][0],
        bad: app.isBad(grade.name),
      },
    );
    showContent(
      graph() +
        (grade.loss
          ? '<p class="cap2" style="margin-top:6px">The green arrow is the best move in the position before this one.</p>'
          : ''),
    );
    showMoves(state.review.path, state.review.at, (j) => state.review.result.moves[j].name);
    showButtons(
      controls +
        (app.isBad(grade.name) ? button('rvtry', 'Retry', 'go') : '') +
        button('rvkey', 'Next key moment', app.isBad(grade.name) ? '' : 'go', !more) +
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

  async function startReview(path, names, options = {}) {
    app.halt();
    const review = state.startReview({
        path: buildPath(path.map((m) => m.san)),
        names,
        ...options,
      }),
      session = analysis.currentSession(),
      isCurrent = () => state.review === review && analysis.isCurrent(session),
      moveCount = review.path.length;
    app.refresh();
    try {
      await analysis.prepare();
      const analyses = [],
        time = review.deep ? 1000 : 300;
      if (review.deep) analysis.clearCache();
      // from the last move to the first, so the engine can reuse what it already worked out
      for (let i = moveCount; i >= 0; i--) {
        if (!isCurrent()) return;
        state.setReviewProgress(review, moveCount - i, moveCount + 1);
        app.refresh();
        if (i === moveCount) {
          const result = await analysis.analysePosition(review.path[moveCount - 1].fen, time);
          if (!isCurrent()) return;
          if (!result) throw Error('no result');
          analyses[moveCount] = result;
        } else {
          const result = await analysis.analyseMove(review.path[i], time);
          if (!isCurrent()) return;
          if (!result) throw Error('no result ' + i);
          analyses[i] = result[0];
        }
      }
      state.finishReview(review, analyses, reviewGame(review.path, analyses));
      app.refresh();
    } catch (error) {
      console.error(error);
      if (!isCurrent()) return;
      state.failReview(review, app.engineProblem(error));
      if (review.from) {
        backToGame();
        state.openCard();
        app.showCard();
        return;
      }
      app.refresh();
    }
  }

  // Retry a mistake: the best move passes at once, the engine compares any other move
  async function retry(chosen) {
    const review = state.review,
      retrying = review.try,
      index = review.at - 1,
      record = review.path[index],
      grade = review.result.moves[index],
      uci = chosen.from + chosen.to + (chosen.promotion || ''),
      game = new Chess(record.before),
      move = game.move(chosen.san),
      fen = game.fen(),
      session = analysis.currentSession(),
      isCurrent = () =>
        state.review === review && review.try === retrying && analysis.isCurrent(session);
    state.resetBoard();
    const tell = (title, text, bad) => state.updateRetry(retrying, { msg: [title, text, bad] }),
      good = (title, text) => {
        const last = createMoveRecord(record.before, move, fen);
        state.updateRetry(retrying, { isSolved: true, fen, last, msg: [title, text] });
      },
      reason =
        capitalize(
          explainMove(record.before, uci, review.path[index - 1]?.move).reasons.join(', '),
        ) + '.';
    if (uci === grade.best) good('Correct: ' + chosen.san, reason);
    else if (uci === record.uci)
      tell(chosen.san + ' was played in the game', 'Try another move.', true);
    else {
      state.updateRetry(retrying, { wait: true });
      tell('Checking ' + chosen.san, 'One moment.');
      app.refresh();
      try {
        const lines = await analysis.analysePosition(fen, 600);
        if (!isCurrent()) return;
        if (!lines) throw Error('no result');
        const chance = winChance(lines[0].cp),
          loss = grade.before - (record.color === 'w' ? chance : 100 - chance),
          best = formatLine(record.before, [grade.best], 1);
        if (loss < 5)
          good(
            chosen.san + ' works',
            reason +
              (loss < 2
                ? "\nAs good as Stockfish's choice."
                : '\n' + best + ' is slightly better.'),
          );
        else
          tell(
            chosen.san + ' is not it',
            lines[0].uci
              ? colorName(opponent(record.color)) +
                  ' answers ' +
                  formatLine(fen, [lines[0].uci], 1) +
                  '. ' +
                  capitalize(explainMove(fen, lines[0].uci, move).reasons.join(', ')) +
                  '.'
              : 'This move leads to a draw.',
            true,
          );
      } catch (error) {
        console.error(error);
        if (!isCurrent()) return;
        tell('Could not check this move', app.engineProblem(error), true);
      }
      state.updateRetry(retrying, { wait: false });
    }
    app.refresh();
  }

  // ---------- what the user does ----------

  const actions = {
    rvback: backToGame,
    rvpgn: () => {
      const game = readPgn(state.review.text);
      if (!game.err && game.path.length < 2) game.err = 'The game needs at least 2 moves.';
      if (game.err) {
        state.setReviewInput({ err: game.err });
        app.refresh();
        return;
      }
      state.setReviewInput({ err: '' });
      startReview(game.path, game.names);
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
        (grade, j) => j >= state.review.at && KEYS.includes(grade.name),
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
  const spot = (event) => {
    const element = event.target.closest?.('#graph');
    if (!element) return null;
    const box = element.getBoundingClientRect(),
      moveCount = state.review.path.length;
    return {
      graph: element,
      box,
      index: Math.max(
        0,
        Math.min(moveCount, Math.round(((event.clientX - box.left) / box.width) * moveCount)),
      ),
    };
  };
  const content = {
    click(event) {
      const place = spot(event);
      if (place) app.goTo(place.index);
    },
    input(event) {
      if (event.target.id === 'pgn') state.setReviewInput({ text: event.target.value });
    },
    change(event) {
      if (event.target.id === 'spd') state.setReviewInput({ deep: event.target.checked });
    },
    pointermove(event) {
      const place = spot(event);
      if (!place) return;
      const tip = place.graph.querySelector('.tip');
      tip.hidden = false;
      tip.textContent =
        (place.index
          ? moveNumber(place.index - 1) + state.review.path[place.index - 1].san + ' '
          : 'Start: ') + describeResult(state.review.analyses[place.index][0]);
      tip.style.left =
        Math.max(
          0,
          Math.min(
            place.box.width - tip.offsetWidth - 4,
            event.clientX - place.box.left - tip.offsetWidth / 2,
          ),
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
