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
  const low = (s) => s[0].toLowerCase() + s.slice(1);
  let timer = 0; // the next move that is played by itself

  // The question on the screen, or null
  const cur = () => (state.mode === 'quiz' ? state.quiz.questions[state.quiz.index] : null);
  // How a random round tells which line to play
  const cue = () => state.lesson.cue || (state.lesson.sys || [state.lesson.name]).join(' › ');

  // ---------- what the board shows ----------

  function position() {
    const { mode, lesson, step } = state;
    const question = cur();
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
    const question = cur();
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
    const question = cur();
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
    const end = state.step >= state.lesson.moves.length,
      M = state.mode === 'mix',
      dr = state.isPractising(),
      slips = state.mistakes === 1 ? '1 mistake' : state.mistakes + ' mistakes';
    showHeader(
      M
        ? end
          ? `Round ${state.round.number}: ${state.lesson.name}`
          : `Random round ${state.round.number}`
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
        `Clean rounds: ${state.round.clean} of ${state.round.number}. ` + (last.text || ''),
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
    showMoves(
      dr ? state.lesson.moves.slice(0, state.step) : state.lesson.moves,
      state.step,
      null,
      dr,
    );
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
    const also = state.opening.book
      .get(state.lesson.side + positionKey(t.before))
      ?.accepted.has(r.san);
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
      q ? `Question ${state.quiz.index + 1} of ${state.quiz.questions.length}` : 'Quiz result',
      q
        ? `You play ${colorName(q.lesson.side)} in ${q.lesson.name}`
        : `Your best score is ${state.bestScores[state.opening.id] || 0}`,
      'op',
    );
    if (!q) {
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
          : `The answer is ${q.lesson.moves[q.index].san}`,
        (state.quiz.isRight && state.quiz.answer !== q.lesson.moves[q.index].san
          ? `This lesson plays ${q.lesson.moves[q.index].san}, but your move is also in the course. `
          : '') + q.lesson.moves[q.index].text,
        { bad: !state.quiz.isRight },
      );
    else
      showMessage(
        'What is the best move?',
        (q.index
          ? `Your opponent just played ${moveNumber(q.index - 1)}${q.lesson.moves[q.index - 1].san}. `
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
      o = g.replies,
      n = g.path.length,
      w = g.path[n - 2],
      mine = last?.color === 'w',
      next = !o && !mine ? app.course.movesFrom(state.opening, position()) : [],
      end = findEnding(g);
    showHeader(
      state.opening.title,
      'You play White. Black answers from the course when it can, and Stockfish answers the rest.',
      'hub',
    );
    showTabs(OPTABS(), 'white');
    const wt = w?.offCourse && w.text ? w.text + '\n' : '',
      tail =
        next.length || end || last?.fromEngine || !last
          ? ''
          : '\nThat is the end of this course line. Keep playing and Stockfish will answer.';
    if (end) showMessage(moveNumber(n - 1) + last.san + ', ' + low(end), last.text);
    else if (g.fail) showMessage('Stockfish is not available', g.fail, { bad: true });
    else if (o)
      showMessage(
        `${moveNumber(n - 1)}${last.san}: Black has ${o.length} good answers`,
        (last.text ? last.text + '\n' : '') +
          (o[0].fromEngine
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
      const t = o[0].fromEngine ? o.map((m) => m.score) : names(o);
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
    const o = app.course.movesFrom(state.opening, position());
    if (findEnding(state.explore)) {
      app.refresh();
      return;
    }
    if (o.length > 1) state.updateExplore(state.explore, { replies: o });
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
      if (last.offCourse)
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
            fromEngine: true,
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
        state.updateExplore(g, { replies: o });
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
    let e = app.course.movesFrom(state.opening, before).find((m) => m.san === mv.san);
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
        offCourse: true,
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
