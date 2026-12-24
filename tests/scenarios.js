// Every scenario drives the site the way a user would and takes snapshots of the whole screen, the saved data and the engine commands.
const OPERA =
  '[Event "Paris"]\n[White "Morphy"]\n[Black "Duke Karl"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 {a comment} Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 (7... Qd7 8. Qxb7) 8. Nc3 c6 9. Bg5 $1 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
const MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7';
const uci = (page, sans) => page.run((s) => __T.toUci(s).join(' '), sans.split(' '));
// San text of the lesson that is open
const lessonMoves = (page) =>
  page.run(() =>
    __T.toUci(
      [...document.querySelectorAll('#moves [data-p]')].map((b) => b.firstChild.textContent),
    ),
  );
const twoPlayers = async (page, ...switches) => {
  await page.open();
  await page.click('[data-tab=both]');
  for (const s of switches) await page.click(s);
  await page.click('#pstart');
};
const review = async (page, text) => {
  await page.go('review');
  await page.run((t) => __T.type('#pgn', t), text);
  await page.click('#rvpgn');
};

// Workers made so far, and how many of them are still running
const countWorkers = () => ({
  made: __T.workers.length,
  running: __T.workers.filter((w) => !w.terminated).length,
  mostAtOnce: __T.mostWorkers || 0,
});

module.exports = {
  // draw() may only change the page: it is called alone on every kind of screen
  'drawing-changes-nothing': {
    async run(p) {
      const check = async (label) => p.note(label, await p.run(() => __T.drawEffects()));
      const fresh = async () => {
        await p.run(() => localStorage.clear());
        await p.reload();
      };
      await p.open();
      await check('opponents');
      await p.click('#pstart');
      await check('game started');
      await p.move('e2e4');
      await check('after a reply');
      await p.click('#phint');
      await check('hint shown');
      await p.run(() => {
        __T.hold = true;
        __T.tap('d2');
      });
      await check('piece selected');
      await p.run(async () => {
        __T.tap('d4');
        await __T.sleep(40);
      });
      await check('computer thinking');
      await p.run(() => {
        __T.hold = false;
        ChessApp.engine.stop();
      });
      await p.settle();
      await check('thinking ended');
      await p.click('#xprev');
      await check('looking back');
      await fresh();
      await twoPlayers(p, '#o-hint', '#o-flip');
      await p.move('e2e4 e7e5 f1c4');
      await check('two players');
      await p.click('#finish');
      await check('card open');
      await p.click('#c-yes');
      await check('review summary');
      await p.click('#vnext');
      await check('review move');
      await p.click('#back');
      await check('back in the game');
      await fresh();
      await twoPlayers(p);
      await p.move('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
      await p.run(() => {
        __T.tap('b7');
        __T.tap('a8');
      });
      await check('promotion open');
      await p.click('[data-q=""]');
      await p.go('review');
      await check('review form');
      await review(p, OPERA);
      await p.click('#rvkey');
      await check('key moment');
      if (await p.run(() => !!document.querySelector('#rvtry'))) {
        await p.click('#rvtry');
        await check('retry');
        await p.click('#hint');
        await check('retry hint');
      }
      await p.run(() => {
        document.querySelector('#s-review').click();
      });
      await p.settle();
      await check('own review');
      await p.go('openings');
      await check('openings');
      await p.go('openings');
      await p.go('sicilian');
      await check('lesson list');
      for (const tab of ['plans', 'quiz', 'mix', 'white']) {
        await p.go('openings');
        await p.go('sicilian');
        await p.click(`[data-tab=${tab}]`);
        await check(tab);
      }
      await p.move('h2h4');
      await check('explore, Stockfish answered');
      await p.go('openings');
      await p.go('sicilian');
      await p.click('[data-tab=quiz]');
      await p.click('#qs');
      await check('quiz answer');
      await p.go('openings');
      await p.go('sicilian');
      await p.click('[data-tab=mix]');
      await p.click('#mixgo');
      await check('random round');
      await p.go('open-sicilian');
      await check('lesson');
      await p.click('#vnext');
      await check('lesson move');
      await p.click('[data-tab=drill]');
      await check('practice');
      await p.click('#hint');
      await check('practice hint');
      await p.run(() => {
        __T.fail = 'fetch';
      });
      await p.reload();
      await p.run(() => {
        __T.fail = 'fetch';
      });
      await p.go('play');
      await check('after reload');
      p.note(
        'the check itself notices a change',
        await p.run(() => {
          const draw = __T.draw;
          __T.draw = () => {
            draw();
            ChessApp.state.setMoveText({}, '');
            ChessApp.state.setOption('hint', !ChessApp.state.options.hint);
            setTimeout(() => {});
          };
          return (
            __T.drawEffects() +
            ' / ' +
            (ChessApp.state.setOption('hint', true),
            (__T.draw = () => ChessApp.state.setOption('hint', false)),
            __T.drawEffects())
          );
        }),
      );
    },
  },
  'play-setup': {
    async run(p) {
      await p.open();
      await p.snap('first visit');
      for (const b of [0, 2, 5]) {
        await p.click(`[data-bot="${b}"]`);
        await p.snap('opponent ' + b);
      }
      for (const s of ['b', 'r', 'w']) {
        await p.click(`[data-side=${s}]`);
        await p.snap('color ' + s);
      }
      await p.click('#o-coach');
      await p.click('#o-bar');
      await p.snap('coach and bar off');
      await p.click('[data-tab=both]');
      await p.snap('two players');
      await p.click('#o-hint');
      await p.click('#o-flip');
      await p.snap('hints and auto-flip on');
      await p.reload();
      await p.snap('switches kept after reload');
    },
  },
  // While the piece is being chosen nothing else can be asked for
  'computer-promotion': {
    options: {
      saved: {
        play: {
          m: ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'h6'],
          bot: 5,
          you: 'w',
          over: '',
          on: true,
        },
      },
    },
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.tap('b7');
        __T.tap('a8');
      });
      await p.settle();
      await p.snap('choosing the piece');
      await p.click('[data-q=""]');
      await p.snap('cancelled');
      await p.move('b7a8');
      await p.click('[data-q=q]');
      await p.snap('queen, and the reply');
    },
  },
  // The choice must be on the board itself: on a phone the panel is out of sight
  'promotion-on-board': {
    options: {
      size: [390, 800],
      saved: { play: { m: ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'h6'], on: true } },
    },
    async run(p) {
      const choice = () =>
        p.run(() =>
          [...document.querySelectorAll('#promotion button')].map((button) => {
            const { x, y, width, height } = button.getBoundingClientRect();
            const shown = document.elementFromPoint(x + width / 2, y + height / 2);
            const square = [...document.querySelectorAll('#board button')].find((s) => {
              const box = s.getBoundingClientRect();
              return Math.abs(box.x - x) < 1 && Math.abs(box.y - y) < 1;
            });
            const visible = button.contains(shown) ? 'visible' : 'NOT VISIBLE';
            return `${button.ariaLabel} on ${square?.dataset.s}, ${visible}`;
          }),
        );
      const click = async (square) => {
        await p.mouse('mousePressed', square);
        await p.mouse('mouseReleased', square);
        await p.settle();
      };
      await p.open();
      await click('b7');
      await click('a8'); // this same click must not choose the queen
      p.note('choice after a click', await choice());
      await click('e4');
      p.note('cancelled beside the choice', await choice());
      await p.snap('cancelled');
      await p.mouse('mousePressed', 'b7');
      await p.mouse('mouseMoved', 'a8');
      await p.mouse('mouseReleased', 'a8');
      await p.settle();
      p.note('choice after a drop', await choice());
      await click('a5');
      await p.snap('knight');
      await p.click('#pundo');
      await p.click('#xflip');
      await click('b7');
      await click('a8');
      p.note('choice on the turned board', await choice());
      await p.click('#xprev');
      p.note('closed by stepping back', await choice());
      await review(p, '1. a4 b5 2. axb5 a6 3. bxa6 Bb7 4. axb7 h6 5. h3 h5');
      await p.click('#rvkey');
      await p.click('[data-p="9"]');
      await p.click('#rvtry');
      await click('b7');
      await click('a8');
      p.note('choice while retrying a move', await choice());
      await click('a7');
      await p.snap('retried with a rook');
    },
  },
  'computer-white': {
    async run(p) {
      await p.open();
      await p.click('[data-bot="3"]');
      await p.click('#pstart');
      await p.snap('started');
      await p.move('e2e4');
      await p.snap('e4 and reply');
      await p.move('d2d3');
      await p.snap('d3 and reply');
      await p.click('#phint');
      await p.snap('hint');
      await p.move('g1f3');
      await p.snap('Nf3 and reply');
      for (const b of ['xprev', 'xfirst', 'xnext', 'xlast', 'xflip', 'xflip']) {
        await p.click('#' + b);
        await p.snap(b);
      }
      await p.click('#pundo');
      await p.snap('take back');
      await p.move('g1f3');
      await p.snap('played again');
      await p.click('#o-coach');
      await p.snap('coach off');
      await p.click('#o-bar');
      await p.snap('bar off');
      await p.click('#o-coach');
      await p.click('#o-bar');
      await p.snap('both on');
      await p.click('#presign');
      await p.snap('resign asks');
      await p.click('#presign');
      await p.snap('resigned');
      await p.click('#c-no');
      await p.snap('card closed');
      await p.click('#greview');
      await p.snap('review from the game');
      await p.click('#rvback');
      await p.snap('back to the game');
      await p.click('#pnew');
      await p.snap('new game');
      await p.click('#pback');
      await p.snap('last game restored');
    },
  },
  'computer-levels': {
    async run(p) {
      await p.open();
      await p.click('[data-side=b]');
      for (const b of [0, 1, 2, 3, 4, 5]) {
        await p.click(`[data-bot="${b}"]`);
        await p.click('#pstart');
        await p.snap(`level ${b} opens`);
        await p.move('g8f6');
        await p.snap(`level ${b} replies`);
        await p.click('#pundo');
        await p.snap(`level ${b} take back`);
        await p.click('#presign');
        await p.click('#presign');
        await p.click('#c-new');
      }
    },
  },
  'computer-interrupted': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.snap('engine warm');
      await p.run(() => {
        __T.hold = true;
        __T.log.length = 0;
      });
      await p.move('d2d4');
      await p.snap('thinking');
      await p.go('openings');
      await p.snap('left while thinking');
      await p.run(async () => {
        __T.hold = false;
        await __T.settle();
      });
      await p.go('play');
      await p.snap('returned and answered');
    },
  },
  'two-players': {
    async run(p) {
      await twoPlayers(p, '#o-hint', '#o-flip');
      await p.snap('started');
      await p.move('e2e4');
      await p.snap('e4, board turned');
      await p.click('#phint');
      await p.snap('hint for Black');
      await p.move('c7c5');
      await p.move('g1f3');
      await p.snap('after Nf3');
      await p.click('#xprev');
      await p.snap('undo step');
      await p.click('#xnext');
      await p.snap('redo step');
      await p.click('#xprev');
      await p.click('#xprev');
      await p.move('e7e5');
      await p.snap('another line from here');
      await p.move('d1h5 e8e7');
      await p.snap('blunder');
      await p.click('#pundo');
      await p.snap('take back');
      await p.click('#o-flip');
      await p.move('g8f6');
      await p.snap('auto-flip off');
      await p.click('#o-hint');
      await p.snap('hints off');
      await p.reload();
      await p.snap('game kept after reload');
      await p.click('#finish');
      await p.snap('finish card');
      await p.key('Escape');
      await p.snap('Escape closes card');
      await p.key('ArrowLeft');
      await p.snap('left arrow');
      await p.key('ArrowRight');
      await p.snap('right arrow');
      await p.click('#moves [data-p="1"]');
      await p.snap('click move 1');
    },
  },
  'mate-and-review': {
    async run(p) {
      await twoPlayers(p);
      await p.move(MATE);
      await p.snap('checkmate card');
      await p.click('#c-yes');
      await p.snap('summary');
      for (let i = 1; i <= 7; i++) {
        await p.click(i === 1 ? '#vnext' : '#xnext');
        await p.snap('ply ' + i);
      }
      await p.click('#moves [data-p="6"]');
      await p.click('#rvtry');
      await p.snap('retry');
      await p.move('g8f6');
      await p.snap('same move again');
      await p.move('a7a6');
      await p.snap('another bad move');
      await p.click('#hint');
      await p.snap('retry hint 1');
      await p.click('#hint');
      await p.snap('retry hint 2');
      const best = await p.run(() => {
        const h = [...document.querySelectorAll('#board .hint')].map((b) => b.dataset.s),
          sq = h.find((s) =>
            document.querySelector(`#board [data-s=${s}]`).ariaLabel.includes('black'),
          );
        return sq + h.find((s) => s !== sq);
      });
      await p.move(best);
      await p.snap('best move ' + best);
      await p.click('#rvshow');
      await p.snap('back to review');
      await p.click('#rvcont');
      await p.snap('play from here');
      await p.move('g7g6');
      await p.snap('continued');
      await p.click('#pnew');
      await p.click('#pback');
      await p.snap('restore');
    },
  },
  'game-endings': {
    async run(p) {
      const start = () => p.click('#pstart');
      await twoPlayers(p);
      await p.move(await uci(p, 'e4 d5 exd5 c6 dxc6 h6 cxb7 h5'));
      await p.move('b7a8');
      await p.snap('promotion choice');
      await p.click('[data-q=""]');
      await p.snap('promotion cancelled');
      await p.move('b7a8');
      await p.click('[data-q=n]');
      await p.snap('promoted to a knight');
      await p.click('#pnew');
      await start();
      await p.move('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
      await p.snap('threefold repetition');
      await p.click('#c-new');
      await start();
      await p.move(
        await uci(
          p,
          'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6',
        ),
      );
      await p.snap('stalemate');
    },
  },
  // Chrome moves the focus away from a hidden button only when it draws the next frame. A snapshot must not depend on that.
  'card-closed-focus': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4 d2d4');
      await p.click('#presign');
      await p.click('#presign');
      p.note('focus on the open card', await p.run(() => __T.snap().focus));
      p.note(
        'focus right after closing',
        await p.run(() => {
          document.querySelector('#c-no').click();
          return __T.snap().focus;
        }),
      );
      p.note(
        'focus in the browser a moment later',
        await p.run(async () => {
          await new Promise((done) => requestAnimationFrame(() => __T.sleep(50).then(done)));
          return document.activeElement.id;
        }),
      );
    },
  },
  'same-game-twice': {
    async run(p) {
      const card = async (label) =>
        p.note(
          label,
          await p.run(() =>
            document.querySelector('#card').hidden
              ? 'hidden'
              : document.querySelector('#card-t').textContent,
          ),
        );
      await twoPlayers(p);
      await p.move(MATE);
      await card('first game');
      await p.click('#c-new');
      await p.click('#pstart');
      await p.move(MATE);
      await p.snap('card again for the same moves');
      await card('second game');
      await p.click('#c-no');
      await card('closed');
      await p.click('#xprev');
      await p.click('#xnext');
      await card('still closed after looking back');
      await p.go('openings');
      await p.go('play');
      await card('still closed on return');
      await p.reload();
      await card('still closed after reload');
    },
  },
  'drag-and-select': {
    async run(p) {
      await twoPlayers(p);
      await p.run(() => __T.tap('e2'));
      await p.snap('selected');
      await p.run(() => __T.tap('d2'));
      await p.snap('other piece selected');
      await p.run(() => __T.tap('d2'));
      await p.snap('deselected');
      await p.move('e2e5');
      await p.snap('illegal move ignored');
      await p.run(() => __T.tap('e2'));
      await p.mouse('mousePressed', 'g1');
      await p.mouse('mouseMoved', 'g2');
      await p.mouse('mouseMoved', 'f3');
      p.note(
        'while dragging',
        await p.run(() => ({
          ghost: !document.querySelector('#ghost').hidden,
          lifted: document.querySelector('.lift').dataset.s,
        })),
      );
      await p.mouse('mouseReleased', 'f3');
      await p.settle();
      await p.snap('dropped on f3');
      await p.mouse('mousePressed', 'e7');
      await p.mouse('mouseMoved', 'e2');
      await p.mouse('mouseReleased', 'e2');
      await p.settle();
      await p.snap('dropped on a wrong square');
      await p.mouse('mousePressed', 'e7');
      await p.mouse('mouseReleased', 'e7');
      await p.settle();
      await p.snap('clicked to select');
      await p.mouse('mousePressed', 'e5');
      await p.mouse('mouseReleased', 'e5');
      await p.settle();
      await p.snap('clicked to move');
    },
  },
  'pgn-review': {
    async run(p, { shot }) {
      await p.open('#review');
      await p.snap('review page');
      for (const [n, t] of Object.entries({
        empty: '',
        garbage: 'hello world',
        'bad move': '1. e4 e5 2. Ke3',
        'one move': '1. e4',
        'two games': OPERA + '\n\n' + OPERA,
        'other start': '[FEN "8/8/8/8/8/8/4K3/7k w - - 0 1"]\n\n1. Kd2 Kg2',
      })) {
        await review(p, t);
        await p.snap('refused: ' + n);
      }
      await review(p, OPERA);
      await p.snap('summary');
      await shot('review-summary');
      await p.run(async () => {
        const r = document.querySelector('#graph').getBoundingClientRect();
        document.querySelector('#graph').dispatchEvent(
          new PointerEvent('pointermove', {
            bubbles: true,
            clientX: r.x + r.width / 2,
            clientY: r.y + 20,
          }),
        );
      });
      await p.snap('graph tooltip');
      for (let i = 1; i <= 33; i++) {
        await p.click(i === 1 ? '#vnext' : '#xnext');
        await p.snap('ply ' + i);
      }
      await shot('review-last-move');
      await p.click('#rvsum');
      for (
        let i = 0;
        i < 12 && (await p.run(() => !document.querySelector('#rvkey').disabled));
        i++
      ) {
        await p.click('#rvkey');
        await p.snap('key moment ' + (i + 1));
      }
      await p.click('#xflip');
      await p.snap('flipped');
      await p.click('#moves [data-p="10"]');
      await p.click('#rvcont');
      await p.snap('play from move 10');
      await p.go('review');
      await p.snap('finished review is still there');
      await p.click('#rvsum');
      await p.click('#rvnew');
      await p.snap('text kept for another review');
      await p.click('#spd');
      await p.click('#rvpgn');
      await p.snap('deep review');
    },
  },
  'openings-lessons': {
    async run(p, { shot }) {
      await p.open('#openings');
      await p.snap('hub');
      await p.click('[data-op=sicilian]');
      await p.snap('lesson list');
      await shot('openings');
      const ids = await p.run(() =>
        [...document.querySelectorAll('[data-l]')].map((b) => b.dataset.l),
      );
      p.note('lesson ids', ids);
      for (const id of ids) {
        await p.go(id);
        await p.snap(id);
        const n = await p.run(() => document.querySelectorAll('#moves [data-p]').length);
        if (id === ids[1])
          for (let i = 1; i <= n; i++) {
            await p.click('#vnext');
            await p.snap(`${id} step ${i}`);
          }
        else {
          await p.click(`#moves [data-p="${n}"]`);
          await p.snap(id + ' end');
        }
      }
      await p.click('#back');
      await p.snap('back to list');
      await p.click('[data-tab=plans]');
      await p.snap('plans');
      await p.click('#back');
      await p.snap('back to hub');
    },
  },
  'openings-practice': {
    async run(p) {
      await p.open('#sicilian');
      const ids = await p.run(() =>
        [...document.querySelectorAll('[data-l]')].map((b) => b.dataset.l),
      );
      for (const id of ids) {
        await p.go(id);
        const line = await lessonMoves(p);
        await p.click('#todrill'.concat('')).catch(() => p.click('[data-tab=drill]'));
        if (id === ids[1]) await p.snap('practice starts');
        for (let i = 0; i < line.length; i++) {
          if (!(await p.run(() => document.querySelector('#board').className))) break;
          const at = await p.run(() => document.querySelectorAll('#moves [data-p]').length);
          await p.move(line[at]);
          if (id === ids[1]) await p.snap('practice ' + at);
        }
        await p.snap(id + ' finished');
      }
      await p.go(ids[1]);
      await p.click('[data-tab=drill]');
      for (let i = 1; i <= 3; i++) {
        await p.move('a7a6');
        await p.snap('wrong move ' + i);
      }
      await p.click('#restart');
      await p.click('#hint');
      await p.snap('hint 1');
      await p.click('#hint');
      await p.snap('hint 2');
      await p.go('sicilian');
      await p.snap('progress');
      await p.click('#reset');
      await p.snap('reset asks');
      await p.click('#reset');
      await p.snap('progress reset');
    },
  },
  'openings-quiz': {
    async run(p) {
      await p.open('#sicilian');
      await p.click('[data-tab=quiz]');
      await p.snap('question 1');
      await p.click('#qs');
      await p.snap('answer shown');
      await p.click('#qn');
      for (let i = 2; i <= 10; i++) {
        await p.snap('question ' + i);
        const legal = await p.run(() => {
          const c = document.querySelector('#goal').textContent.includes('White')
            ? 'white'
            : 'black';
          return [...document.querySelectorAll('#board button')]
            .filter((b) => b.ariaLabel.includes(c))
            .map((b) => b.dataset.s);
        });
        const played = await p.run(
          async (from) => {
            for (const s of from) {
              __T.tap(s);
              const to = document.querySelector('#board .to');
              if (to) {
                const u = s + to.dataset.s;
                __T.tap(to.dataset.s);
                await __T.settle();
                return u;
              }
            }
          },
          i % 2 ? legal : legal.reverse(),
        );
        await p.snap(`question ${i} answered ${played}`);
        await p.click('#qn');
      }
      await p.snap('result');
      await p.click('#again');
      await p.snap('new quiz');
      await p.click('#back');
      await p.snap('best score');
    },
  },
  'openings-random': {
    async run(p) {
      await p.open('#sicilian');
      await p.click('[data-tab=mix]');
      await p.snap('choose lessons');
      await p.click('#mnone');
      await p.snap('none');
      await p.click('#u-dragon');
      await p.snap('one group');
      await p.click('#m-dragon-classical');
      await p.snap('half a group');
      await p.click('#mixgo');
      await p.snap('round 1');
      await p.click('#hint');
      await p.snap('hint');
      await p.move('a7a6');
      await p.snap('wrong move');
      await p.click('#setup');
      await p.click('#mall');
      await p.click('#mnew');
      await p.snap('not learned yet');
      await p.click('#mixgo');
      await p.click('#setup');
      await p.reload();
      await p.go('sicilian');
      await p.click('[data-tab=mix]');
      await p.snap('selection kept');
    },
  },
  // Explore answers only from the lessons of the opening that is open
  'openings-several': {
    options: { extraOpenings: true },
    async run(p) {
      const look = async (label) =>
        p.note(
          label,
          await p.run(() => ({
            tabs: [...document.querySelectorAll('#tabs button')]
              .map((b) => b.textContent)
              .join(' '),
            moves: [...document.querySelectorAll('#moves [data-p]')]
              .map((b) => b.textContent)
              .join(' '),
            says: document.querySelector('#say .bub span')?.textContent || '',
            replies: [...document.querySelectorAll('#extra [data-o] b')].map((b) => b.textContent),
            next: [...document.querySelectorAll('#extra [data-w]')]
              .map((b) => b.dataset.w)
              .join(' '),
          })),
        );
      const explore = async (id) => {
        await p.go('openings');
        await p.go(id);
        await look(id + ': lessons');
        await p.click('[data-tab=white]');
        await look(id + ': start');
        await p.move('e2e4');
        await look(id + ': after e4');
      };
      await p.open();
      await p.go('openings');
      p.note(
        'hub',
        await p.run(() => [...document.querySelectorAll('[data-op] h3')].map((e) => e.textContent)),
      );
      await explore('sicilian');
      await explore('test-french');
      await p.move('d2d4');
      await look('test-french: after d4');
      await p.go('openings');
      await p.go('test-italian');
      await look('test-italian: no Explore for White openings');
      // the coach still knows the texts of every opening
      await p.go('play');
      await p.click('[data-tab=both]');
      await p.click('#pstart');
      await p.move('e2e4 e7e6');
      p.note('coach on 1...e6', await p.run(() => document.querySelector('#say').textContent));
      await p.go('test-french-main');
      p.note(
        'lesson of the new opening',
        await p.run(() => document.querySelector('#name').textContent),
      );
    },
  },
  'openings-explore': {
    async run(p) {
      await p.open('#sicilian');
      await p.click('[data-tab=white]');
      await p.snap('start');
      await p.click('[data-w=e4]');
      await p.snap('course reply');
      await p.move('g1f3');
      await p.snap('choices');
      await p.click('[data-o="0"]');
      await p.snap('choice taken');
      await p.click('#wundo');
      await p.snap('take back');
      await p.move('h2h4');
      await p.snap('off course');
      if (await p.run(() => !!document.querySelector('[data-o]'))) {
        await p.click('[data-o="0"]');
        await p.snap('engine choice taken');
      }
      await p.move('d2d4');
      await p.snap('next move');
      await p.click('#finish');
      await p.snap('finish card');
      await p.click('#c-yes');
      await p.snap('review');
      await p.click('#vnext');
      await p.snap('review ply 1');
      await p.click('#back');
      await p.snap('back to explore');
      await p.click('#wnew');
      await p.snap('new game');
    },
  },
  'saved-data': {
    options: {
      saved: {
        done: ['open-sicilian', 'dragon-yugoslav', 'dragon-classical'],
        best: 7,
        mix: ['dragon-yugoslav'],
        free: ['e4', 'c5', 'Nf3'],
      },
    },
    async run(p) {
      await p.open();
      await p.snap('old format: free game became a two-player game');
      await p.go('sicilian');
      await p.snap('old progress and best score');
      await p.click('[data-tab=mix]');
      await p.snap('old selection');
      await p.go('play');
      await p.move('d7d6');
      await p.snap('saved in the new format');
      await p.reload();
      await p.snap('loaded again');
      await p.click('#pnew');
      await p.snap('restore is offered');
      await p.reload();
      await p.snap('restore is still offered after reload');
      await p.click('#pback');
      await p.snap('restored after reload');
      await p.move('d2d4');
      await p.reload();
      await p.snap('goes on after another reload');
    },
  },
  'saved-computer-game': {
    options: {
      saved: {
        done: [],
        bests: { sicilian: 9 },
        opt: { vs: true, bot: 4, side: 'b', coach: false, bar: true },
        play: { m: ['e4', 'c5', 'Nf3'], bot: 4, you: 'b', over: '', on: true },
      },
    },
    async run(p) {
      await p.open();
      await p.snap('resumed as Black');
      await p.move('d7d6');
      await p.snap('continued');
    },
  },
  // The game before against the computer, kept through a reload while a new one is being set up
  'saved-restore-computer': {
    async run(p) {
      await p.open();
      await p.click('[data-bot="4"]');
      await p.click('[data-side=b]');
      await p.click('#pstart');
      await p.move('c7c5');
      await p.click('#presign');
      await p.click('#presign');
      await p.snap('resigned');
      await p.click('#c-new');
      await p.reload();
      await p.snap('offered after reload');
      await p.click('#pback');
      await p.snap('restored, still resigned');
      await p.reload();
      await p.snap('same after reload');
    },
  },
  'saved-broken': {
    options: { saved: '{broken' },
    async run(p) {
      await p.open();
      await p.snap('unreadable data');
    },
  },
  'saved-odd-values': {
    options: { saved: { done: 5, mix: 'x', opt: { bot: 99 }, play: { m: ['e4', 'zz'], bot: 77 } } },
    async run(p) {
      await p.open();
      await p.snap('odd values');
    },
  },
  'save-works': {
    async run(p) {
      await twoPlayers(p);
      await p.move('e2e4 c7c5');
      await p.snap('no notice');
      await p.reload();
      await p.snap('the game is still there');
    },
  },
  'save-storage-full': {
    async run(p, { shot }) {
      // fills the browser's real storage, so the real error is tested
      await twoPlayers(p);
      await p.move('e2e4');
      await p.run(() => {
        for (let size = 4e6; size >= 1; size = Math.floor(size / 2))
          for (let ok = true; ok;)
            try {
              localStorage.setItem(
                'filler',
                (localStorage.getItem('filler') || '') + 'x'.repeat(size),
              );
            } catch {
              ok = false;
            }
      });
      await p.move('c7c5 g1f3 d7d6');
      await p.snap('not saved, the game goes on');
      await shot('not-saved');
      await p.resize(375, 700);
      await shot('not-saved-375');
      await p.resize(1440, 800);
      await p.click('#xprev');
      await p.click('#xnext');
      await p.snap('the notice stays');
      await p.go('sicilian');
      await p.snap('the notice stays on other screens');
      await p.go('play');
      await p.run(() => localStorage.removeItem('filler'));
      await p.move('d2d4');
      await p.snap('space again: saved, notice gone');
      await p.reload();
      await p.snap('everything is there after reload');
    },
  },
  'save-blocked': {
    options: { blocked: true },
    async run(p) {
      await p.open();
      await p.snap('opens without storage');
      await p.click('#pstart');
      await p.move('e2e4');
      await p.snap('computer game goes on');
      await p.click('#pundo');
      await p.move('d2d4');
      await p.snap('take back and play');
      await p.click('#presign');
      await p.click('#presign');
      await p.click('#c-yes');
      await p.snap('review works');
      await p.go('open-sicilian');
      const line = await lessonMoves(p);
      await p.click('[data-tab=drill]');
      for (let i = 0; i < line.length; i++) {
        if (!(await p.run(() => document.querySelector('#board').className))) break;
        const at = await p.run(() => document.querySelectorAll('#moves [data-p]').length);
        await p.move(line[at]);
      }
      await p.snap('lesson finished');
      await p.go('sicilian');
      await p.snap('lesson list with the notice');
    },
  },
  'save-refused': {
    async run(p) {
      await twoPlayers(p);
      await p.run(() => {
        Storage.prototype.setItem = () => {
          throw Error('full');
        };
      });
      await p.move('e2e4');
      await p.snap('unknown error: the notice is shown');
    },
  },
  'engine-fails': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.fail = 'fetch';
      });
      await p.click('#pstart');
      await p.move('e2e4');
      await p.snap('no engine in a computer game');
      await p.run(() => {
        __T.fail = '';
      });
      await p.click('#pretry');
      await p.snap('try again works');
    },
  },
  'engine-loads': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.snap('no message, the computer replied');
      p.note('workers', await p.run(countWorkers));
      await p.move('d2d4');
      await p.go('review');
      await p.go('play');
      p.note('workers later', await p.run(countWorkers));
    },
  },
  // The engine is loaded but never finishes its first answer, so nothing else redraws the page
  'engine-loading-text': {
    async run(p) {
      const load = async (label, start) => {
        await p.run(() => {
          __T.hold = true;
          __T.texts = [];
          new MutationObserver(() => {
            const text = document.querySelector('#say').textContent;
            __T.texts.push(/Loading Stockfish/.test(text) ? 'loading' : text);
          }).observe(document.querySelector('#say'), { childList: true });
        });
        await start();
        p.note(
          label,
          await p.run(async () => {
            for (let i = 0; i < 200 && !__T.log.some((line) => line.startsWith('go')); i++)
              await __T.sleep(10);
            await __T.sleep(30);
            return {
              wasShown: __T.texts.includes('loading'),
              now: document.querySelector('#say').textContent,
              thinking: __T.busy,
              workers: __T.workers.length,
            };
          }),
        );
      };
      const press = (s) => p.run((s) => document.querySelector(s).click(), s);
      const fresh = async () => {
        await p.run(() => localStorage.clear());
        await p.reload();
      };
      await p.open();
      await load('play the computer', () => press('#pstart'));
      await fresh();
      await p.click('[data-side=b]');
      await load('play as Black', () => press('#pstart'));
      await fresh();
      await p.click('[data-tab=both]');
      await load('two players', () => press('#pstart'));
      await fresh();
      await p.go('review');
      await p.run((t) => __T.type('#pgn', t), OPERA);
      await load('review', () => press('#rvpgn'));
      await fresh();
      await p.go('sicilian');
      await p.click('[data-tab=white]');
      await load('explore', () =>
        p.run(() => {
          __T.tap('h2');
          __T.tap('h4');
        }),
      );
    },
  },
  'engine-download-breaks': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.fail = 'halfway';
      });
      await p.click('#pstart');
      await p.move('e2e4');
      await p.run(() => __T.sleep(60));
      await p.settle();
      await p.snap('message and Try again instead of 50%');
      p.note('workers', await p.run(countWorkers));
      await p.click('#pretry');
      await p.run(() => __T.sleep(60));
      await p.settle();
      await p.snap('still no internet: message again');
      await p.run(() => {
        __T.fail = '';
        const b = document.querySelector('#pretry');
        b.click();
        b.click();
      });
      await p.settle();
      await p.snap('Try again loaded it, the computer replied');
      p.note('workers', await p.run(countWorkers));
      await p.move('d2d4');
      await p.snap('game goes on');
      await p.click('#presign');
      await p.click('#presign');
      await p.click('#c-yes');
      await p.snap('review works');
    },
  },
  'engine-download-stalls': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.fail = 'stalls';
      });
      await p.click('#pstart');
      await p.move('e2e4');
      await p.snap('waiting at 50%');
      p.note('limits that ran out', await p.run(() => __T.expire(24000)));
      await p.snap('message and Try again');
      await p.run(() => {
        __T.fail = '';
      });
      await p.click('#pretry');
      await p.snap('loaded');
      p.note('workers', await p.run(countWorkers));
    },
  },
  'engine-does-not-start': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.fail = 'start';
      });
      await p.click('#pstart');
      p.note('workers after Start', await p.run(countWorkers));
      await p.move('e2e4');
      await p.snap('message and Try again');
      p.note('workers', await p.run(countWorkers));
      await p.run(() => {
        __T.fail = '';
      });
      await p.click('#pretry');
      await p.snap('loaded');
      p.note('workers', await p.run(countWorkers));
    },
  },
  'engine-download-breaks-elsewhere': {
    async run(p) {
      const lost = async () => {
        await p.run(() => __T.sleep(60));
        await p.settle();
      };
      await p.open();
      await p.run(() => {
        __T.fail = 'halfway';
      });
      await review(p, OPERA);
      await lost();
      await p.snap('review page');
      await p.go('sicilian');
      await p.click('[data-tab=white]');
      await p.move('h2h4');
      await lost();
      await p.snap('explore');
      await p.go('play');
      await p.click('[data-tab=both]');
      await p.click('#o-coach');
      await p.click('#o-bar');
      await p.click('#pstart');
      await p.move(MATE);
      await p.click('#c-yes');
      await lost();
      await p.snap('review of a finished game');
      await p.run(() => {
        __T.fail = '';
      });
      await p.click('#c-yes');
      await p.snap('Try again on the card');
      await p.click('#s-review');
      await p.click('#rvpgn');
      await p.snap('Start review again');
      p.note('workers', await p.run(countWorkers));
    },
  },
  'engine-fails-elsewhere': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.fail = 'worker';
      });
      await review(p, OPERA);
      await p.snap('review');
      await p.go('sicilian');
      await p.click('[data-tab=white]');
      await p.move('h2h4');
      await p.snap('explore');
      await p.run(() => {
        __T.fail = '';
      });
      await p.click('#wretry');
      await p.snap('explore try again');
    },
  },
  'engine-crashes': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.run(async () => {
        __T.hold = true;
        __T.tap('d2');
        __T.tap('d4');
        await __T.sleep(20);
        __T.workers.at(-1).dead = true;
        __T.workers.at(-1).onerror({ message: 'crash' });
        __T.busy = 0;
        __T.hold = false;
        await __T.settle();
      });
      await p.snap('worker crashed while thinking');
      if (await p.run(() => !!document.querySelector('#pretry'))) {
        await p.click('#pretry');
        await p.snap('try again');
      }
    },
  },
  'engine-silent-in-game': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.run(async () => {
        __T.old = __T.workers.at(-1);
        __T.handler = __T.old.onmessage;
        __T.old.dead = true;
      });
      await p.move('d2d4');
      await p.snap('waiting');
      p.note('limits that ran out', await p.run(() => __T.expire(24000)));
      await p.snap('message and Try again');
      p.note(
        'workers',
        await p.run(() => ({
          made: __T.workers.length,
          oldTerminated: __T.old.terminated,
          oldDetached: __T.old.onmessage === null,
        })),
      );
      await p.click('#pretry');
      await p.snap('game goes on');
      await p.run(async () => {
        for (const s of ['info depth 30 multipv 1 score cp 999 pv a2a4', 'bestmove a2a4']) {
          __T.old.send(s);
          __T.handler({ data: s });
        }
        await __T.settle();
      });
      await p.snap('late answer ignored');
      await p.move('g1f3');
      await p.snap('next move');

      await p.click('#presign');
      await p.click('#presign');
      await p.click('#c-yes');
      await p.snap('review after the restart');
    },
  },
  'engine-silent-late-answer': {
    async run(p) {
      // the old engine answers while the new one is thinking
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.run(() => {
        __T.old = __T.workers.at(-1);
        __T.handler = __T.old.onmessage;
        __T.old.dead = true;
      });
      await p.move('d2d4');
      await p.run(() => __T.expire(24000));
      await p.run(async () => {
        __T.hold = true;
        document.querySelector('#pretry').click();
        await __T.sleep(30);
        __T.old.send('bestmove a2a4');
        await __T.sleep(20);
      });
      await p.snap('still thinking');
      await p.run(async () => {
        __T.hold = false;
        __T.workers.at(-1).postMessage('stop');
        await __T.settle();
      });
      await p.snap('answered by the new engine');
    },
  },
  'engine-silent-in-review': {
    async run(p) {
      await p.open();
      await review(p, OPERA);
      await p.click('#rvnew');
      await p.run(() => {
        __T.workers.at(-1).dead = true;
      });
      await p.click('#spd');
      await p.click('#rvpgn');
      await p.snap('waiting');
      await p.run(() => __T.expire(24000));
      await p.snap('message');
      await p.click('#rvpgn');
      await p.snap('reviewed after the restart');
    },
  },
  'engine-silent-in-explore': {
    async run(p) {
      await p.open('#sicilian');
      await p.click('[data-tab=white]');
      await p.move('h2h4');
      await p.click('#wnew');
      await p.run(() => {
        __T.workers.at(-1).dead = true;
      });
      await p.move('h2h4');
      await p.run(() => __T.expire(24000));
      await p.snap('message');
      await p.click('#wretry');
      await p.snap('answered after the restart');
    },
  },
  'engine-silent-then-leave': {
    async run(p) {
      await p.open();
      await p.click('#pstart');
      await p.move('e2e4');
      await p.run(() => {
        __T.workers.at(-1).dead = true;
      });
      await p.move('d2d4');
      await p.go('openings');
      await p.run(() => __T.expire(24000));
      await p.snap('no message in another section');
      await p.go('play');
      await p.snap('game goes on by itself');
    },
  },
  'review-cancelled': {
    async run(p) {
      await p.open();
      await p.run(() => {
        __T.hold = true;
      });
      await review(p, OPERA);
      await p.snap('running');
      await p.click('#rvstop');
      await p.snap('cancelled');
    },
  },
  'opened-as-file': {
    options: { file: true, real: true },
    async run(p) {
      await p.open();
      await p.run(() => __T.sleep(200));
      await p.snap('page opened without a server');
      await p.run(() => document.querySelector('#pstart').click());
      await p.run(() => __T.sleep(400));
      await p.run(() => {
        __T.errors.length = 0;
      });
      await p.snap('engine message');
    },
  },
  layout: {
    async run(p, { shot }) {
      for (const [w, h] of [
        [1440, 800],
        [1024, 700],
        [767, 595],
        [375, 700],
      ]) {
        await p.resize(w, h);
        if (w === 1440) await p.open('#play');
        else {
          await p.run(() => localStorage.clear());
          await p.reload();
        }
        const at = (n) => p.run(() => __T.layout()).then((v) => p.note(`${w}x${h} ${n}`, v));
        await p.click('[data-tab=both]');
        await p.run(() => __T.sleep(400));
        await at('setup');
        await shot(`setup-${w}`);
        await p.click('#pstart');
        await p.move(MATE);
        await p.run(() => __T.sleep(400));
        await at('card');
        await shot(`card-${w}`);
        await p.click('#c-no');
        await at('game');
        await shot(`game-${w}`);
        await p.go('sicilian');
        await at('lessons');
        await p.go('dragon-yugoslav');
        await at('lesson');
        await p.go('review');
        await at('review page');
        await p.go('play');
      }
    },
  },
  logic: {
    async run(p) {
      await p.open();
      p.note(
        'logic',
        await p.run((opera) => {
          // The names below are the only place that needs changing when the modules move
          const E =
              typeof Engine === 'undefined'
                ? {
                    score: ChessApp.explain.describeScore,
                    line: ChessApp.explain.formatLine,
                    explain: (...a) => ({ why: ChessApp.explain.explainMove(...a).reasons }),
                  }
                : Engine,
            R =
              typeof Review === 'undefined'
                ? {
                    build: ChessApp.utils.buildPath,
                    opening: ChessApp.openingBook.findName,
                    readPgn: ChessApp.review.readPgn,
                    win: ChessApp.review.winChance,
                    terminal: ChessApp.review.finishedScore,
                    grade: ChessApp.review.gradeMove,
                    rate: ChessApp.review.reviewGame,
                  }
                : Review,
            units = typeof COURSE === 'undefined' ? ChessApp.course : COURSE;
          const out = {
            explain: {},
            openings: {},
            score: [0, 29, 30, -150, 99997, -99999, 100000, -100000].map(E.score),
            win: [-500, -100, 0, 100, 900].map(R.win),
          };
          const games = { opera: R.readPgn(opera).path };
          for (const u of units)
            for (const l of u.lines)
              games[l.id] = R.build(
                l.pgn
                  .replace(/\{[^}]*\}/g, ' ')
                  .trim()
                  .split(/\s+/),
              );
          for (const [id, path] of Object.entries(games)) {
            out.explain[id] = path.map(
              (e, i) => `${e.san}: ${E.explain(e.before, e.uci, path[i - 1]?.move).why.join(', ')}`,
            );
            out.openings[id] = R.opening(path);
            // made-up evaluations, the same every time, to test grades and accuracy without an engine
            const ev = path.concat(null).map((_, i) => {
              const end = i === path.length && R.terminal(path[i - 1].fen);
              if (end) return end;
              const fen = path[i]?.before || path[i - 1].fen,
                legal = new Chess(fen).moves({ verbose: true }),
                h = __T.hash(fen),
                s = i % 2 ? -1 : 1,
                x = legal[h % legal.length],
                y = legal[(h + 1) % legal.length],
                pick = path[i] && h % 3 ? path[i].uci : x.from + x.to,
                cp = (h % 700) - 350;
              return [
                { uci: pick, cp, pv: [pick] },
                { uci: y.from + y.to, cp: cp - s * (h % 260), pv: [y.from + y.to] },
              ];
            });
            const r = R.rate(path, ev);
            (out.review ??= {})[id] = {
              grades: r.moves.map((m) => `${m.name} ${m.loss.toFixed(4)} ${m.accuracy.toFixed(4)}`),
              accuracy: r.accuracy,
              fen: path.at(-1).fen,
            };
          }
          // every score at which the grade changes, for a best move and for other moves, for White and Black
          out.limits = {};
          for (const i of [2, 9, 18])
            for (const start of [-300, 0, 250])
              for (const best of [true, false])
                for (const slip of [0, 15]) {
                  const e = games.opera[i],
                    legal = new Chess(e.before).moves({ verbose: true }),
                    other = legal.find((m) => m.from + m.to !== e.uci),
                    o = other ? other.from + other.to : 'a1a1',
                    list = [];
                  const at = (cp) => {
                    const A = best
                      ? [
                          { uci: e.uci, cp: start, pv: [] },
                          { uci: o, cp, pv: [] },
                        ]
                      : [
                          { uci: o, cp: start, pv: [] },
                          { uci: e.uci, cp, pv: [] },
                        ];
                    return R.grade(
                      e,
                      A,
                      [{ cp: best ? start : cp, uci: '', pv: [] }],
                      games.opera[i - 1],
                      { loss: slip, before: 60 },
                      false,
                    ).name;
                  };
                  // coarse steps first, then every score where the grade changed
                  for (let cp = -900, last = ''; cp <= 900; cp += 30)
                    if (at(cp) !== last)
                      for (let x = last ? cp - 29 : cp; x <= cp; x++) {
                        const g = at(x);
                        if (g !== last) list.push(x + ' ' + (last = g));
                      }
                  out.limits[`${e.san} start ${start} ${best ? 'best' : 'other'} slip ${slip}`] =
                    list.join(', ');
                }
          // the same for limits that depend on how good the position already was
          for (const i of [2, 30])
            for (const gap of [10, 150]) {
              const e = games.opera[i],
                list = [];
              const at = (cp) =>
                R.grade(
                  e,
                  [
                    { uci: e.uci, cp: cp + gap, pv: [] },
                    { uci: 'a1a1', cp, pv: [] },
                  ],
                  [{ cp: cp + gap, uci: '', pv: [] }],
                  games.opera[i - 1],
                  undefined,
                  false,
                ).name;
              for (let cp = -900, last = ''; cp <= 900; cp += 30)
                if (at(cp) !== last)
                  for (let x = last ? cp - 29 : cp; x <= cp; x++) {
                    const g = at(x);
                    if (g !== last) list.push(x + ' ' + (last = g));
                  }
              out.limits[`${e.san} second choice ${gap} behind`] = list.join(', ');
            }
          out.line = E.line(
            games.opera[8].before,
            games.opera.slice(8, 14).map((e) => e.uci),
            6,
          );
          return out;
        }, OPERA),
      );
    },
  },
};
