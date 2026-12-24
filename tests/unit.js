// node tests/unit.js   Fast tests of the saved data and the state, without a browser.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto'),
  assert = require('assert');
const i = process.argv.indexOf('--root'),
  root = i < 0 ? path.join(__dirname, '..') : process.argv[i + 1];
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// A small Local Storage that can be told to fail like a real browser
function fakeStorage(content = {}) {
  return {
    content,
    fail: '',
    getItem(key) {
      if (this.fail === 'SecurityError') throw new DOMException('denied', this.fail);
      return this.content[key] ?? null;
    },
    setItem(key, value) {
      if (this.fail) throw new DOMException('refused', this.fail);
      this.content[key] = String(value);
    },
  };
}
// Loads the site's files into a fresh ChessApp
function start(localStorage = fakeStorage()) {
  const files = [
    'chess.min.js',
    'data/course.js',
    'js/chess-utils.js',
    'js/engine.js',
    'js/explain.js',
    'js/opening-book.js',
    'js/review.js',
    'js/analysis.js',
    'js/storage.js',
    'js/state.js',
  ];
  const scope = {};
  new Function(
    'module',
    'exports',
    'globalThis',
    'localStorage',
    'var ChessApp = (globalThis.ChessApp = {});\n' +
      files.map(read).join('\n;\n') +
      '\n;globalThis.Chess = Chess; globalThis.COURSE = COURSE;',
  )(undefined, undefined, scope, localStorage);
  const { state, storage, utils, engine, analysis } = scope.ChessApp;
  const lessons = scope.COURSE.flatMap((u) => u.lines).map((l) => ({
    ...l,
    moves: utils.buildPath(
      l.pgn
        .replace(/\{[^}]*\}/g, ' ')
        .trim()
        .split(/\s+/),
    ),
  }));
  const opening = {
    id: 'sicilian',
    side: 'b',
    lines: lessons,
    own: lessons.filter((l) => l.side === 'b'),
    book: new Map(
      lessons.map((l) => [l.id, { lesson: l, index: 5, accepted: new Set([l.moves[5].san]) }]),
    ),
  };
  for (const l of lessons) l.opening = opening;
  state.restore(storage.load(), { opening, lessons, botCount: 6 });
  const play = (...sans) => {
    for (const san of sans) {
      const before = state.play.at ? state.play.path[state.play.at - 1].fen : utils.START_FEN,
        g = new scope.Chess(before),
        m = g.move(san);
      assert(m, san);
      state.playMove(utils.createMoveRecord(before, m, g.fen()));
    }
  };
  const sans = () => state.play.path.map((m) => m.san).join(' ');
  return { state, storage, utils, engine, analysis, lessons, play, sans, localStorage };
}
const twoPlayers = (app) => {
  app.state.choosePlayers(false);
  app.state.startGame();
};

const tests = {
  async 'a hint names only moves about as good as the best'() {
    const { engine, analysis } = start();
    const hint = (best, scores, isWanted = () => true) => {
      engine.analyse = async (fen, ms, multi) => {
        assert.equal(multi, 3);
        return Object.entries(scores).map(([uci, cp]) => ({ uci, cp }));
      };
      return analysis.findSimilarMoves('', best, isWanted);
    };
    assert.deepEqual(await hint('a', { a: 40, b: 15, c: 14 }), ['a', 'b']);
    assert.deepEqual(await hint('a', { a: -40, b: -15, c: -14 }), ['a', 'b']); // Black to move
    assert.deepEqual(await hint('b', { a: 40, b: 38, c: 36 }), ['b', 'a', 'c']);
    assert.deepEqual(await hint('a', { a: 300, b: 20 }), ['a']);
    // a forced mate is only as good as an equally short one
    assert.deepEqual(await hint('a', { a: 99999, b: 99999, c: 99997 }), ['a', 'b']);
    assert.deepEqual(await hint('a', { a: 99999, b: 2000 }), ['a']);
    // the search sees the best move differently: nothing is as good as it
    assert.deepEqual(await hint('x', { a: 40, b: 38, c: 36 }), ['x']);
    assert.deepEqual(await hint('c', { a: 90, b: 88, c: 10 }), ['c']);
    // the user has moved on, or the search was stopped
    assert.deepEqual(await hint('a', { a: 40, b: 38 }, () => false), []);
    assert.deepEqual(await hint('a', {}), []);
  },
  'saves and loads everything'() {
    const a = start();
    twoPlayers(a);
    a.play('e4', 'c5');
    a.state.markLearned('open-sicilian');
    a.state.selectLesson('open-sicilian', false);
    a.state.setOption('hint', true);
    a.storage.save(a.state.snapshot());
    const b = start(fakeStorage({ ...a.localStorage.content }));
    assert.equal(b.sans(), 'e4 c5');
    assert.equal(b.state.play.at, 2);
    assert(b.state.learned.has('open-sicilian'));
    assert(!b.state.selectedLessons.has('open-sicilian'));
    assert.equal(b.state.options.hint, true);
    assert.deepEqual(b.state.snapshot(), a.state.snapshot());
  },
  'keeps the saved format'() {
    const a = start();
    twoPlayers(a);
    a.play('e4');
    a.storage.save(a.state.snapshot());
    assert.deepEqual(Object.keys(a.localStorage.content), ['sicilian']);
    const data = JSON.parse(a.localStorage.content.sicilian);
    assert.deepEqual(Object.keys(data), ['done', 'best', 'bests', 'mix', 'opt', 'play']);
    assert.deepEqual(data.play, { m: ['e4'], bot: null, you: 'w', over: '', on: true });
  },
  'reads old, broken and blocked data'() {
    const old = start(fakeStorage({ sicilian: '{"free":["e4","c5"],"best":7,"done":["x"]}' }));
    assert.equal(old.sans(), 'e4 c5');
    assert.equal(old.state.bestScores.sicilian, 7);
    assert(old.state.learned.has('x'));
    for (const text of ['{broken', 'null', '5', '[]'])
      assert.equal(start(fakeStorage({ sicilian: text })).state.play.stage, 'setup');
    const blocked = fakeStorage();
    blocked.fail = 'SecurityError';
    assert.equal(start(blocked).state.play.stage, 'setup');
    for (const bot of [99, -1, null, '', 'x'])
      assert.equal(
        start(fakeStorage({ sicilian: JSON.stringify({ opt: { bot } }) })).state.options.bot,
        1,
      );
  },
  'tells whether saving worked'() {
    const quiet = console.warn;
    console.warn = () => {};
    const a = start(),
      data = a.state.snapshot();
    assert.equal(a.storage.save(data), '');
    const before = a.localStorage.content.sicilian;
    a.state.markLearned('new');
    for (const [error, reason] of [
      ['QuotaExceededError', 'full'],
      ['NS_ERROR_DOM_QUOTA_REACHED', 'full'],
      ['SecurityError', 'blocked'],
      ['OtherError', 'blocked'],
    ]) {
      a.localStorage.fail = error;
      assert.equal(a.storage.save(a.state.snapshot()), reason);
    }
    assert.equal(a.localStorage.content.sicilian, before, 'the older data is kept');
    a.localStorage.fail = '';
    assert.equal(a.storage.save(a.state.snapshot()), '');
    a.localStorage.setItem = () => {};
    a.state.markLearned('lost');
    assert.equal(
      a.storage.save(a.state.snapshot()),
      'blocked',
      'a write that silently does nothing',
    );
    console.warn = quiet;
  },
  'the game before is saved too'() {
    const again = (app) => {
      app.storage.save(app.state.snapshot());
      return start(fakeStorage({ ...app.localStorage.content }));
    };
    const a = start();
    a.state.setOption('bot', 3);
    a.state.chooseSide('b');
    a.state.startGame();
    a.play('e4', 'c5', 'Nf3');
    a.state.resign();
    a.state.openGameSetup();
    const b = again(a);
    assert.equal(b.state.play.stage, 'setup');
    assert.equal(b.sans(), '');
    b.state.restoreOldGame();
    const { path, at, bot, you, over, flip, stage, old } = b.state.play;
    assert.deepEqual(
      { moves: path.length, at, bot, you, over, flip, stage, old },
      { moves: 3, at: 3, bot: 3, you: 'b', over: 'b', flip: true, stage: 'on', old: null },
    );
    assert(b.state.isCardClosed(), 'the card stays closed');
    assert.equal(again(b).state.play.old, null, 'restored: nothing older left');
    const c = again(a);
    c.state.startGame();
    assert.equal(again(c).state.play.old, null, 'a new game replaces it');
    const d = start();
    assert(!('old' in d.state.snapshot().game), 'nothing to keep, nothing saved');
    for (const old of [5, 'x', [], {}, { m: 'e4' }, { m: ['zz'] }, { m: [null] }, null]) {
      const e = start(
        fakeStorage({ sicilian: JSON.stringify({ play: { m: ['e4'], bot: null, old } }) }),
      );
      assert.equal(e.sans(), 'e4');
      assert.equal(e.state.play.old, null, JSON.stringify(old));
    }
  },
  'a damaged list of moves ends at the damage'() {
    for (const play of [{ m: ['e4', null, 'e5'] }, { m: ['e4', {}, 'e5'] }])
      assert.equal(start(fakeStorage({ sicilian: JSON.stringify({ play }) })).sans(), 'e4');
  },
  'undo and redo'() {
    const a = start();
    twoPlayers(a);
    a.play('e4', 'e5', 'Nf3');
    const { state } = a;
    state.goTo(1);
    assert.equal(state.play.at, 1);
    assert.equal(a.sans(), 'e4 e5 Nf3');
    state.goTo(2);
    assert.equal(state.play.at, 2);
    state.goTo(1);
    state.playMove(null);
    assert.equal(a.sans(), 'e4 e5 Nf3', 'replaying keeps the rest');
    state.goTo(1);
    a.play('c5');
    assert.equal(a.sans(), 'e4 c5', 'another move replaces the rest');
    state.goTo(-5);
    assert.equal(state.play.at, 0);
    state.goTo(1e9);
    assert(state.isAtEnd());
    state.takeBack();
    assert.equal(a.sans(), 'e4');
    state.takeBack();
    state.takeBack();
    assert.equal(a.sans(), '');
  },
  'take back against the computer returns to your turn'() {
    const a = start();
    a.state.startGame();
    a.play('e4', 'e5', 'Nf3', 'Nc6');
    a.state.takeBack();
    assert.equal(a.sans(), 'e4 e5');
    a.play('Nf3');
    a.state.takeBack();
    assert.equal(a.sans(), 'e4 e5');
  },
  'restores the last game, resigns and flips'() {
    const a = start();
    twoPlayers(a);
    a.state.setOption('flip', true);
    a.play('e4');
    assert.equal(a.state.play.flip, true);
    a.state.openGameSetup();
    assert.equal(a.sans(), '');
    a.state.restoreOldGame();
    assert.equal(a.sans(), 'e4');
    a.state.resign();
    assert.equal(a.state.winner(a.state.play), 'b');
  },
  'a closed card stays closed, but not for a new game with the same moves'() {
    const mate = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
    const a = start(),
      { state } = a;
    twoPlayers(a);
    a.play(...mate);
    assert(!state.isCardClosed());
    state.closeCard();
    assert(state.isCardClosed());
    state.goTo(3);
    state.goTo(7);
    assert(state.isCardClosed(), 'looking back');
    state.goTo(6);
    state.playMove(null);
    assert(state.isCardClosed(), 'replaying the same move');
    state.openGameSetup();
    state.startGame();
    a.play(...mate);
    assert(!state.isCardClosed(), 'new game');
    state.closeCard();
    state.openGameSetup();
    state.restoreOldGame();
    assert(state.isCardClosed(), 'restored game');
    state.closeCard();
    state.takeBack();
    a.play('Qxf7#');
    assert(!state.isCardClosed(), 'ended again');
    state.openExplore();
    const move = state.play.path[0];
    state.addExploreMove(state.explore, move);
    state.closeCard();
    assert(state.isCardClosed());
    state.openExplore();
    state.addExploreMove(state.explore, move);
    assert(!state.isCardClosed(), 'new game in Explore');
    state.chooseSide('w');
    state.choosePlayers(true);
    state.startGame();
    state.addComputerMove(state.play, move);
    state.closeCard();
    state.startGame();
    state.addComputerMove(state.play, move);
    assert(!state.isCardClosed(), 'computer move');
  },
  'selecting work to drop'() {
    const a = start();
    a.state.startGame();
    a.play('e4');
    const g = a.state.play;
    a.state.setThinking(g, true);
    a.state.setGrading(g.path[0], true);
    a.state.cancelWork();
    assert.equal(g.busy, false);
    assert.equal(g.path[0].isGrading, false);
    a.state.setReviewInput({ text: 'abc', deep: true });
    a.state.startReview({ path: g.path, names: null });
    a.state.cancelWork();
    assert.equal(a.state.review.stage, 'setup');
    assert.equal(a.state.review.text, 'abc');
    assert.equal(a.state.review.deep, true);
  },
  'random practice uses every lesson once per bag'() {
    const a = start(),
      seen = [];
    a.state.openRandomPractice();
    const n = a.state.lessonPool().length;
    for (let k = 0; k < n; k++) {
      a.state.startNextRound();
      seen.push(a.state.lesson.id);
    }
    assert.equal(new Set(seen).size, n);
  },
  'quiz keeps the best score'() {
    const a = start();
    a.state.startQuiz();
    let record = false;
    while (a.state.quiz.index < a.state.quiz.questions.length) {
      const q = a.state.quiz.questions[a.state.quiz.index];
      a.state.answerQuestion([...q.accepted][0]);
      record = a.state.nextQuestion();
    }
    assert(record);
    assert.equal(a.state.bestScores.sicilian, 10);
  },
  'the views know nothing about state, engine and saving'() {
    const allowed = {
      'js/board-view.js': ['boardView', 'explain', 'review', 'utils'],
      'js/ui.js': ['boardView', 'ui', 'utils'],
    };
    for (const [file, names] of Object.entries(allowed)) {
      const code = read(file).replace(/\/\/.*/g, '');
      const used = new Set([...code.matchAll(/ChessApp\.(\w+)/g)].map((m) => m[1]));
      assert.deepEqual([...used].sort(), names, file);
      assert(!/=\s*ChessApp\s*;|localStorage|new Worker|postMessage|location\b/.test(code), file);
    }
  },
  'every file only needs files that are loaded before it, so no two depend on each other'() {
    const scripts = [...read('index.html').matchAll(/<script src="([^"?]+)/g)].map((m) => m[1]);
    const local = fs.readdirSync(path.join(root, 'js')).map((name) => 'js/' + name);
    assert.deepEqual(
      scripts.filter((file) => file.startsWith('js/')).sort(),
      local.sort(),
      'all files are loaded',
    );
    assert.equal(scripts.at(-1), 'app.js');
    const loaded = new Set();
    for (const file of scripts.filter((name) => name.startsWith('js/') || name === 'app.js')) {
      const code = read(file).replace(/\/\/.*/g, '');
      const own = /ChessApp\.(modes\.\w+|\w+) = /.exec(code)?.[1];
      const used = [...code.matchAll(/ChessApp\.(modes\.\w+|\w+)/g)].map((m) => m[1]);
      for (const [, names] of code.matchAll(/const \{([^}]*)\} = ChessApp;/g))
        used.push(
          ...names
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
        );
      for (const name of new Set(used))
        assert(name === own || name === 'modes' || loaded.has(name), `${file} needs ${name}`);
      if (own) loaded.add(own);
    }
  },
  'modes stay apart'() {
    // parts of the state that belong to another mode
    const foreign = {
      play: [
        'review',
        'ownReview',
        'explore',
        'lesson',
        'step',
        'quiz',
        'round',
        'opening',
        'learned',
        'selectedLessons',
        'bestScores',
      ],
      review: [
        'play',
        'options',
        'explore',
        'lesson',
        'step',
        'quiz',
        'round',
        'opening',
        'learned',
        'selectedLessons',
        'bestScores',
      ],
      openings: ['play', 'options', 'review', 'ownReview'],
    };
    for (const [mode, names] of Object.entries(foreign)) {
      const code = read(`js/mode-${mode}.js`).replace(/\/\/.*/g, '');
      const direct = [...code.matchAll(/\bstate\.(\w+)/g)].map((m) => m[1]);
      const unpacked = [...code.matchAll(/const \{([^}]*)\} = state;/g)].flatMap((m) =>
        m[1].split(',').map((name) => name.split(':')[0].trim()),
      );
      assert.deepEqual(
        [...direct, ...unpacked].filter((name) => names.includes(name)),
        [],
        mode,
      );
      const others = [...code.matchAll(/ChessApp\.modes\.(\w+)/g)].map((m) => m[1]);
      assert.deepEqual(others, [mode], mode + ' uses another mode');
      assert(
        !/\b(localStorage|storage|engine|Worker|document|location)\b(?!['`])/.test(
          code.replace(/'[^'\n]*'|`[^`]*`/g, "''"),
        ),
        mode + ' goes around the shared modules',
      );
    }
  },
  'state can only be changed through its functions'() {
    const { state } = start();
    assert.throws(() => {
      'use strict';
      state.mode = 'x';
    }, TypeError);
    for (const file of ['app.js', 'js/mode-play.js', 'js/mode-review.js', 'js/mode-openings.js']) {
      const code = read(file);
      assert(
        !/\bstate\.\w+(\??\.\w+|\[[^\]]*\])*\s*(=(?![=>])|\+\+|--|\+=)/.test(code),
        file + ' assigns to state',
      );
      assert(!/localStorage/.test(code), file + ' uses Local Storage directly');
    }
  },
  // Browsers keep old files. The version makes them load all files of one release together.
  'index.html has the version of the current files'() {
    const links = [
      ...read('index.html').matchAll(/(?:src|href)="([^":?]+\.(?:js|css))(?:\?v=(\w+))?"/g),
    ];
    const hash = crypto.createHash('sha256');
    for (const [, file] of links) hash.update(read(file));
    const version = hash.digest('hex').slice(0, 8);
    assert(links.length > 15);
    for (const [, file, found] of links)
      assert.equal(found, version, `${file}: write ?v=${version} after every file in index.html`);
  },
};
(async () => {
  let failed = 0;
  for (const [name, test] of Object.entries(tests))
    try {
      await test();
      console.log('ok   ' + name);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n    ${e.message}`);
    }
  console.log(failed ? `\n${failed} failed` : `\nAll ${Object.keys(tests).length} unit tests pass`);
  process.exit(failed ? 1 : 0);
})();
