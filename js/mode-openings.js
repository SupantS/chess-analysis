// Openings: the list, lessons, practice, random rounds, the quiz and Explore (you play White against the course).
// app: what app.js offers to every mode (see there). Returns the mode for app.js.
globalThis.ChessApp ??= {};
ChessApp.modes ??= {};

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
  const low = (text) => text[0].toLowerCase() + text.slice(1);
  let timer = 0; // the next move that is played by itself

  // The question on the screen, or null
  const currentQuestion = () =>
    state.mode === 'quiz' ? state.quiz.questions[state.quiz.index] : null;
  // How a random round tells which line to play
  const roundTask = () => state.lesson.cue || (state.lesson.sys || [state.lesson.name]).join(' › ');

  // ---------- what the board shows ----------

  function position() {
    const { mode, lesson, step } = state;
    const question = currentQuestion();
    if (question) {
      const move = question.lesson.moves[question.index];
      return state.quiz.answer ? move.fen : move.before;
    }
    if (mode === 'white') return state.explore.path.at(-1)?.fen || START_FEN;
    if (mode === 'op' || mode === 'plans') return state.opening.fen;
    const isLesson = mode === 'learn' || state.isPractising();
    return isLesson && step ? lesson.moves[step - 1].fen : START_FEN;
  }

  // The move to find, or just {color: 'w'} in Explore, where every move is allowed
  function target() {
    const { mode, lesson, step, explore } = state;
    const question = currentQuestion();
    if (question) return state.quiz.answer ? null : question.lesson.moves[question.index];
    if (mode === 'white') {
      const game = new Chess(position());
      const isYourTurn = !explore.replies && !explore.wait && game.turn() === 'w';
      return isYourTurn && !game.game_over() ? { color: 'w' } : null;
    }
    const next = state.isPractising() ? lesson.moves[step] : null;
    return next?.color === lesson.side ? next : null;
  }

  function view() {
    const { mode, lesson, step, opening } = state;
    const question = currentQuestion();
    if (question) {
      const { lesson: asked, index } = question;
      const last = asked.moves[state.quiz.answer ? index : index - 1];
      return { last, flip: asked.side === 'b', marks: state.quiz.answer ? last.marks : [] };
    }
    if (mode === 'white') {
      const last = state.explore.path.at(-1);
      return { last, flip: false, marks: last?.marks };
    }
    const isLesson = mode === 'learn' || state.isPractising();
    const last = isLesson ? lesson.moves[step - 1] : null;
    let flip = false;
    if (mode === 'learn' || mode === 'drill') flip = lesson.side === 'b';
    else if (['mix', 'op', 'plans'].includes(mode)) flip = opening.side === 'b';
    return { last, flip, marks: mode === 'learn' ? last?.marks : [] };
  }

  // ---------- opening pages ----------

  const learned = (opening) =>
    opening.lines.filter((lesson) => state.learned.has(lesson.id)).length;
  const progressBar = (opening) =>
    `<div class="bar" role="img" aria-label="${learned(opening)} of ${opening.lines.length} lessons learned"><i style="width:${(learned(opening) / opening.lines.length) * 100}%"></i></div>`;
  const openingTabs = () => [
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
          (opening) =>
            `<button class="op" data-op="${opening.id}">${miniBoard(opening.fen)}<div><h3>${opening.title}</h3><p>${opening.about}</p>${progressBar(opening)}<p>${learned(opening)} of ${opening.lines.length} lessons learned</p></div></button>`,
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
    showTabs(openingTabs(), 'op');
    showContent(
      '<div class="stack">' +
        state.opening.units
          .map(
            (unit) =>
              `<div class="unit"><h3>${unit.title}</h3><p>${unit.about}</p><div class="opts">${unit.lines.map((lesson) => `<button data-l="${lesson.id}">${lesson.name}${state.learned.has(lesson.id) ? '<em>✓ Learned</em>' : ''}</button>`).join('')}</div>${unit.guide ? `<details><summary>Plans in this line</summary><div class="notes">${unit.guide.map(([title, text]) => `<div><h4>${title}</h4><p>${capitalize(text)}</p></div>`).join('')}</div></details>` : ''}</div>`,
          )
          .join('') +
        '</div>',
    );
    const nextLesson = state.opening.lines.find((lesson) => !state.learned.has(lesson.id));
    showButtons(
      (nextLesson
        ? button('opnext', 'Continue: ' + nextLesson.name, 'go')
        : button('mixgo', 'Practice at random', 'go', !state.lessonPool().length)) +
        button('reset', 'Reset progress'),
    );
  }

  function plansPanel() {
    showHeader(state.opening.title, 'What to aim for in the middlegame, and how to study.', 'hub');
    showTabs(openingTabs(), 'plans');
    showContent(
      '<div class="notes" style="padding:0">' +
        state.opening.ideas
          .map(([title, text]) => `<div><h4>${title}</h4><p>${text}</p></div>`)
          .join('') +
        '<h3 style="font-size:17px">Suggested order</h3>' +
        state.opening.order
          .map(([title, text]) => `<div><h4>${title}</h4><p>${text}</p></div>`)
          .join('') +
        '</div>',
    );
  }

  // ---------- lessons, practice and random rounds ----------

  function lessonPanel(last, expected) {
    const isOver = state.step >= state.lesson.moves.length,
      isRandom = state.mode === 'mix',
      isPractice = state.isPractising(),
      mistakes = state.mistakes === 1 ? '1 mistake' : state.mistakes + ' mistakes';
    showHeader(
      isRandom
        ? isOver
          ? `Round ${state.round.number}: ${state.lesson.name}`
          : `Random round ${state.round.number}`
        : state.lesson.name,
      isRandom ? `This round, play: ${roundTask()}` : state.lesson.goal,
      'op',
    );
    if (!isRandom)
      showTabs(
        [
          ['learn', 'Learn'],
          ['drill', 'Practice'],
        ],
        state.mode,
      );
    if (state.feedback)
      showMessage(state.feedback[0], state.feedback[1], { bad: state.feedback[2] });
    else if (isRandom && isOver)
      showMessage(
        state.mistakes ? `Round over, ${mistakes}` : 'Round over, no mistakes',
        `Clean rounds: ${state.round.clean} of ${state.round.number}. ` + (last.text || ''),
      );
    else if (isPractice && isOver)
      showMessage(
        state.mistakes ? `Lesson over, ${mistakes}` : 'Lesson over, no mistakes',
        (last.text ? last.text + ' ' : '') +
          (state.mistakes
            ? 'Try once more for a clean run.'
            : 'You are ready for the next lesson.'),
      );
    else if (!state.step)
      showMessage(
        isPractice ? `You play ${colorName(state.lesson.side)}` : 'Start the lesson',
        isPractice
          ? 'Play the moves from memory. The other side moves by itself.'
          : 'Press Next, or use the left and right arrow keys.',
      );
    else
      showMessage(
        moveNumber(state.step - 1) + last.san,
        (last.text || (isPractice ? '' : 'Main-line move.')) + (expected ? ' Your move.' : ''),
      );
    showMoves(
      isPractice ? state.lesson.moves.slice(0, state.step) : state.lesson.moves,
      state.step,
      null,
      isPractice,
    );
    showButtons(
      state.mode === 'learn'
        ? iconButton('xfirst', 'Start over', !state.step) +
            iconButton('xprev', 'Previous', !state.step) +
            (isOver
              ? button('todrill', 'Practice this lesson', 'go')
              : button('vnext', 'Next', 'go'))
        : isRandom
          ? button('setup', 'Choose lessons') +
            (isOver ? button('mixgo', 'Next round', 'go') : button('hint', 'Hint', '', !expected))
          : button('restart', 'Start over') +
            (isOver ? button('nextl', 'Next lesson', 'go') : button('hint', 'Hint', '', !expected)),
    );
  }

  function mixPanel(last, expected) {
    if (state.round.on) return lessonPanel(last, expected);
    const count = state.lessonPool().length;
    showHeader(
      state.opening.title,
      `You play ${colorName(state.opening.side)}. The site picks a random line and plays the other side.`,
      'hub',
    );
    showTabs(openingTabs(), 'mix');
    showMessage(
      `${count} of ${state.opening.own.length} lessons selected`,
      'Each round tells you which line to play, but not what your opponent will do.',
    );
    const list = showContent(
      '<div id="pick">' +
        state.opening.units
          .map((unit) => {
            const lessons = unit.lines.filter((l) => l.side === state.opening.side);
            return lessons.length
              ? `<fieldset><label class="u"><input type="checkbox" id="u-${unit.id}" ${lessons.every((l) => state.selectedLessons.has(l.id)) ? 'checked' : ''}>${unit.title}</label>${lessons.map((l) => `<label class="l"><input type="checkbox" id="m-${l.id}" ${state.selectedLessons.has(l.id) ? 'checked' : ''}>${l.name}</label>`).join('')}</fieldset>`
              : '';
          })
          .join('') +
        '</div>',
    );
    for (const unit of state.opening.units) {
      const lessons = unit.lines.filter((l) => l.side === state.opening.side),
        selectedCount = lessons.filter((l) => state.selectedLessons.has(l.id)).length;
      const box = list.querySelector('#u-' + unit.id);
      if (box) box.indeterminate = selectedCount > 0 && selectedCount < lessons.length;
    }
    showButtons(
      button('mall', 'All') +
        button('mnone', 'None') +
        button('mnew', 'Not learned yet') +
        button('mixgo', 'Start', 'go big', !count),
    );
  }

  function nextRound() {
    state.startNextRound();
    app.refresh();
    playOtherSide();
  }

  // In practice the other side moves by itself; at the end the lesson counts as learned
  function playOtherSide() {
    clearTimeout(timer);
    if (!state.isPractising()) return;
    if (state.step >= state.lesson.moves.length) {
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
    if (state.lesson.moves[state.step].color !== state.lesson.side)
      timer = setTimeout(
        () => {
          state.advanceLesson();
          app.refresh();
          playOtherSide();
        },
        state.step ? 650 : 350,
      );
  }

  function tryLessonMove(move, expected) {
    if (move.san === expected.san) {
      state.advanceLesson();
      app.refresh();
      playOtherSide();
      return;
    }
    const isInOtherLesson = state.opening.book
      .get(state.lesson.side + positionKey(expected.before))
      ?.accepted.has(move.san);
    if (!isInOtherLesson) state.countWrongMove();
    state.setFeedback(
      isInOtherLesson
        ? [
            `${move.san} is also playable`,
            'It belongs to another lesson, but ' +
              (state.mode === 'mix'
                ? `this round is ${roundTask()}`
                : 'this lesson uses a different move') +
              '. Try again.',
          ]
        : [
            `${move.san} is not the course move`,
            state.wrongTries > 1
              ? 'The square with the red frame is a hint.'
              : state.mode === 'mix'
                ? `Try again. This round, play ${roundTask()}.`
                : 'Try again. Remember the plan: ' + state.lesson.goal + '.',
            true,
          ],
    );
    app.refresh();
  }

  // ---------- quiz ----------

  function quizPanel() {
    const question = currentQuestion();
    showHeader(
      question
        ? `Question ${state.quiz.index + 1} of ${state.quiz.questions.length}`
        : 'Quiz result',
      question
        ? `You play ${colorName(question.lesson.side)} in ${question.lesson.name}`
        : `Your best score is ${state.bestScores[state.opening.id] || 0}`,
      'op',
    );
    if (!question) {
      showMessage(
        `${state.quiz.score} out of ${state.quiz.questions.length}`,
        state.quiz.score >= 8
          ? 'Passed. You know the main lines well, so try adding a new one.'
          : 'Practice the lessons you missed, then try again.',
      );
      showButtons(button('again', 'New quiz', 'go') + button('toop', 'Back to lessons'));
      return;
    }
    if (state.quiz.answer)
      showMessage(
        state.quiz.isRight
          ? `Correct: ${state.quiz.answer}`
          : `The answer is ${question.lesson.moves[question.index].san}`,
        (state.quiz.isRight && state.quiz.answer !== question.lesson.moves[question.index].san
          ? `This lesson plays ${question.lesson.moves[question.index].san}, but your move is also in the course. `
          : '') + question.lesson.moves[question.index].text,
        { bad: !state.quiz.isRight },
      );
    else
      showMessage(
        'What is the best move?',
        (question.index
          ? `Your opponent just played ${moveNumber(question.index - 1)}${question.lesson.moves[question.index - 1].san}. `
          : '') + 'Play it on the board. You get one try.',
      );
    showButtons(
      state.quiz.answer
        ? button(
            'qn',
            state.quiz.index + 1 < state.quiz.questions.length ? 'Next question' : 'See result',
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
  const replyNames = (replies) => {
    for (let level = 0; level < 3; level++) {
      const names = replies.map((choice) =>
        [...new Set(choice.lines.map((lesson) => lesson.sys?.[level]).filter(Boolean))].join(', '),
      );
      if (names.every(Boolean) && new Set(names).size === names.length) return names;
    }
    return replies.map((choice) =>
      [...new Set(choice.lines.map((lesson) => lesson.sys?.at(-1) || lesson.name))].join(', '),
    );
  };

  function whitePanel(last) {
    const game = state.explore,
      replies = game.replies,
      moveCount = game.path.length,
      yourMove = game.path[moveCount - 2],
      isYourMove = last?.color === 'w',
      next = !replies && !isYourMove ? app.course.movesFrom(state.opening, position()) : [],
      end = findEnding(game);
    showHeader(
      state.opening.title,
      'You play White. Black answers from the course when it can, and Stockfish answers the rest.',
      'hub',
    );
    showTabs(openingTabs(), 'white');
    const yourMoveText = yourMove?.offCourse && yourMove.text ? yourMove.text + '\n' : '',
      tail =
        next.length || end || last?.fromEngine || !last
          ? ''
          : '\nThat is the end of this course line. Keep playing and Stockfish will answer.';
    if (end) showMessage(moveNumber(moveCount - 1) + last.san + ', ' + low(end), last.text);
    else if (game.fail) showMessage('Stockfish is not available', game.fail, { bad: true });
    else if (replies)
      showMessage(
        `${moveNumber(moveCount - 1)}${last.san}: Black has ${replies.length} good answers`,
        (last.text ? last.text + '\n' : '') +
          (replies[0].fromEngine
            ? 'Stockfish rates these about the same. Which one should Black play?'
            : 'Which line should Black play?'),
      );
    else if (!last) showMessage('Play any White move', 'Use the board, or pick a move below.');
    else if (isYourMove)
      showMessage(
        moveNumber(moveCount - 1) + last.san,
        game.wait ? app.loadingText() || game.wait : last.text || 'Black is thinking',
      );
    else
      showMessage(
        'Black plays ' + moveNumber(moveCount - 1) + last.san,
        yourMoveText + (last.text || 'Main-line move.') + tail,
      );
    if (replies) {
      const names = replies[0].fromEngine ? replies.map((m) => m.score) : replyNames(replies);
      showContent(
        `<div class="opts">${replies.map((m, i) => `<button data-o="${i}"><b>${moveNumber(moveCount)}${m.san}: ${escapeHtml(names[i])}</b>${escapeHtml(m.text)}</button>`).join('')}</div>`,
      );
    } else if (next.length)
      showContent(
        `<p class="cap2" style="margin-bottom:6px">White moves covered in the course</p><div class="opts small">${next.map((m) => `<button data-w="${m.san}">${m.san}</button>`).join('')}</div>`,
      );
    showMoves(game.path, moveCount, null, true);
    showButtons(
      (game.fail ? button('wretry', 'Try again', 'go') : '') +
        button('wnew', 'New game', '', !moveCount) +
        button('wundo', 'Take back', '', !moveCount) +
        (end
          ? button('greview', 'Game Review', 'go', moveCount < 2)
          : button('finish', 'Finish', 'go', moveCount < 2)),
    );
  }

  function reply() {
    app.halt();
    const replies = app.course.movesFrom(state.opening, position());
    if (findEnding(state.explore)) {
      app.refresh();
      return;
    }
    if (replies.length > 1) state.updateExplore(state.explore, { replies });
    else if (replies.length)
      timer = setTimeout(() => {
        state.addExploreMove(state.explore, replies[0]);
        app.refresh();
      }, 700);
    else {
      askStockfish();
      return;
    }
    app.refresh();
  }

  // Stockfish answers for Black: rate White's last move first, then find up to 3 replies with close scores
  async function askStockfish() {
    const game = state.explore,
      job = game.job,
      isCurrent = () => state.explore === game && game.job === job,
      last = game.path.at(-1);
    state.updateExplore(game, { wait: 'Getting Stockfish ready' });
    app.refresh();
    try {
      await analysis.prepare();
      if (!isCurrent()) return;
      state.updateExplore(game, {
        wait: 'This move is not in the course. Stockfish is thinking for Black.',
      });
      app.refresh();
      const [before] = await analysis.analyse(last.before, 600, 1, isCurrent);
      if (!isCurrent()) return;
      const lines = await analysis.analyse(last.fen, 1300, 3, isCurrent);
      if (!isCurrent()) return;
      if (!lines.length) throw Error('no move');
      const loss = before ? before.cp - lines[0].cp : 0,
        best = before && formatLine(last.before, before.pv, 1);
      if (last.offCourse)
        state.setMoveText(
          last,
          (loss >= 50 && before.uci !== last.from + last.to
            ? `This White move is a mistake. ${best} is better. `
            : '') + `Evaluation: ${describeScore(lines[0].cp)}.`,
        );
      const replies = lines
        .filter((line) =>
          Math.abs(line.cp) < 90000 ? line.cp - lines[0].cp <= 25 : line === lines[0],
        )
        .map((line) => {
          const explained = explainMove(last.fen, line.uci, last.move),
            likelyLine = formatLine(last.fen, line.pv, 5);
          return {
            san: explained.move.san,
            from: explained.move.from,
            to: explained.move.to,
            color: 'b',
            before: last.fen,
            fen: explained.fenAfter,
            marks: [],
            fromEngine: true,
            move: explained.move,
            score: describeScore(line.cp),
            text:
              capitalize(explained.reasons.join(', ')) +
              '.' +
              (line.pv.length > 1 ? ` Likely line: ${likelyLine}` : ''),
          };
        });
      state.updateExplore(game, { wait: null });
      if (replies.length > 1) {
        state.updateExplore(game, { replies });
        state.resetBoard();
      } else state.addExploreMove(game, replies[0]);
      app.refresh();
    } catch (error) {
      console.error(error);
      if (!isCurrent()) return;
      state.updateExplore(game, {
        wait: null,
        fail: app.engineProblem(error) + ' You can also take back and play a course move.',
      });
      app.refresh();
    }
  }

  function playWhite(chosen) {
    const before = position();
    let record = app.course
      .movesFrom(state.opening, before)
      .find((move) => move.san === chosen.san);
    if (!record) {
      const game = new Chess(before),
        move = game.move(chosen.san);
      record = {
        san: move.san,
        from: move.from,
        to: move.to,
        color: 'w',
        before,
        fen: game.fen(),
        text: '',
        marks: [],
        offCourse: true,
        move,
      };
    }
    state.addExploreMove(state.explore, record);
    reply();
  }

  // ---------- what the user does ----------

  function openLesson(id, screen = 'learn') {
    state.startLesson(app.course.lessons.find((l) => l.id === id));
    app.openScreen(screen);
    playOtherSide();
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
      nextRound();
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
      if (d.w) playWhite({ san: d.w });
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
      else if (state.mode === 'white') playWhite(move);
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
