// Shows the board and everything on it: pieces, highlights, arrows, players and the evaluation bar.
// Draws only what it is given and reports what the user does through bind(). Knows nothing about the state.
globalThis.ChessApp ??= {};

ChessApp.boardView = (() => {
  const { PIECE_NAMES, PIECE_VALUES, opponent, escapeHtml, capitalize } = ChessApp.utils;
  const { describeScore } = ChessApp.explain;
  const { winChance } = ChessApp.review;
  const $ = (id) => document.getElementById(id);
  const FILES = 'abcdefgh';
  const LIGHT = '#fbfaf7';
  const DARK = '#45423e';
  // What each side starts with; the rest was captured
  const FULL_SET = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const MATE = 100000; // a forced mate is stored as ±(MATE - number of moves)

  // ---------- pieces and small pictures ----------

  const PIECE_BASE = '<path d="M11 35h23v4.5H11z"/>';
  const PIECE_SHAPES = {
    p: '<path d="M17.5 21h10l-2 3c.6 5 2.500 8 5.500 11H14c3-3 5-6 5.500-11z"/><circle cx="22.5" cy="15" r="6"/>',
    r: '<path d="M12 8h5v4h3.500V8h4v4H28V8h5v9l-4 3v11l3 4H13l3-4V20l-4-3z"/><path d="M16 20h13M16 31h13"/>',
    n: '<path d="M14 35c0-8 5-10 6-15-3 1-5 4-8 5-2 .5-4-2-3-4 2-4 4-7 7-10l1-5 4 3c9 0 14 8 13 26z"/><path d="M24 13c4 3 6 9 6 17"/><circle class="e" cx="17.500" cy="14.500" r="1"/>',
    b: '<path d="M22.5 10c6 4 9 8 9 13 0 3-2 5-4 6l2 6h-14l2-6c-2-1-4-3-4-6 0-5 3-9 9-13z"/><circle cx="22.5" cy="8" r="2.500"/><path d="M22.5 16v8M18.500 20h8M17.500 29h10"/>',
    q: '<path d="M9 13l6 10 1.500-13 6 12 6-12L30 23l6-10-4 22H13z"/><path d="M14 30h17"/><circle cx="9" cy="11.500" r="2.300"/><circle cx="16.500" cy="8.500" r="2.300"/><circle cx="28.500" cy="8.500" r="2.300"/><circle cx="36" cy="11.500" r="2.300"/>',
    k: '<path d="M22.5 4v9M18.500 7.500h8" stroke-width="2.600"/><path d="M22.5 13c-3 0-4 3-3 6-3-4-11-3-11 4 0 4 4 7 6 12h16c2-5 6-8 6-12 0-7-8-8-11-4 1-3 0-6-3-6z"/><path d="M15 30h15M22.5 19v8"/>',
  };
  // Light lines on top of the black pieces
  const BLACK_DETAILS = {
    p: '',
    r: '<path d="M17 20h11M17 31h11"/>',
    n: '<path d="M24 13c4 3 6 9 6 17"/><circle cx="17.5" cy="14.5" r=".8"/>',
    b: '<path d="M22.5 16v8M18.5 20h8"/>',
    q: '<path d="M15 30h15"/>',
    k: '<path d="M16 30h13M22.5 19v8"/>',
  };

  function pieceSvg({ type, color }) {
    const isWhite = color === 'w';
    const details = isWhite
      ? ''
      : `<g fill="none" stroke="#f1efea" stroke-width="1.2">${BLACK_DETAILS[type]}</g>`;
    return `<svg class="p" viewBox="0 0 45 45" fill="${isWhite ? LIGHT : DARK}" stroke="${isWhite ? DARK : '#1b1a18'}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${PIECE_SHAPES[type]}${PIECE_BASE}${details}</svg>`;
  }

  // The board as a small picture without buttons
  function miniBoard(fen) {
    const game = new Chess(fen);
    let html =
      '<svg class="mini" viewBox="0 0 8 8" aria-hidden="true"><path fill="#ebecd0" d="M0 0h8v8H0z"/>';
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++) {
        if ((row + column) % 2) html += `<path fill="#739552" d="M${column} ${row}h1v1h-1z"/>`;
        const piece = game.get(FILES[column] + (8 - row));
        if (piece)
          html += pieceSvg(piece).replace(
            'class="p"',
            `x="${column}" y="${row}" width="1" height="1"`,
          );
      }
    return html + '</svg>';
  }

  // Grade of a move -> [symbol, name, how it reads in a sentence]
  const GRADES = {
    brilliant: ['!!', 'Brilliant', 'brilliant'],
    great: ['!', 'Great', 'a great move'],
    best: ['★', 'Best', 'best'],
    excellent: ['+', 'Excellent', 'excellent'],
    good: ['✓', 'Good', 'good'],
    book: ['≡', 'Book', 'a book move'],
    forced: ['→', 'Forced', 'forced'],
    inaccuracy: ['?!', 'Inaccuracy', 'an inaccuracy'],
    mistake: ['?', 'Mistake', 'a mistake'],
    miss: ['×', 'Miss', 'a miss'],
    blunder: ['??', 'Blunder', 'a blunder'],
  };

  const gradeBadge = (grade) => {
    const [symbol, name] = GRADES[grade];
    return `<em class="bd c-${grade}" role="img" aria-label="${name}">${symbol}</em>`;
  };

  // "+0.3", "-1.2", "M4" for a forced mate or "#" for checkmate
  function shortScore({ cp }) {
    const size = Math.abs(cp);
    if (size === MATE) return '#';
    if (size > 90000) return 'M' + (MATE - size);
    return (cp < 0 ? '-' : '+') + (size / 100).toFixed(1);
  }

  // ---------- the board ----------

  let shownFen = ''; // the position drawn last
  let skipAnimation = false; // after a drop the piece is already in place

  // Middle of a square in board units (0 to 8)
  function centerOf(square, flip) {
    const file = FILES.indexOf(square[0]);
    const rank = +square[1];
    return flip ? [7.5 - file, rank - 0.5] : [file + 0.5, 8.5 - rank];
  }

  function squareHtml(row, column, view, targets) {
    const { game, flip, last, selected, canMove, hint, grades } = view;
    const file = flip ? 7 - column : column;
    const rank = flip ? row + 1 : 8 - row;
    const square = FILES[file] + rank;
    const piece = game.get(square);
    const classes = [
      (file + rank) % 2 ? 'd' : '',
      last && (square === last.from || square === last.to) ? 'last' : '',
      square === selected ? 'sel' : '',
      targets.includes(square) ? 'to' + (piece ? ' full' : '') : '',
      hint?.includes(square) ? 'hint' : '',
    ].join(' ');
    const label = piece
      ? `${square} ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}`
      : square;
    return (
      `<button class="${classes}" data-s="${square}" tabindex="${canMove ? 0 : -1}" aria-label="${label}">` +
      (piece ? pieceSvg(piece) : '') +
      (grades.has(square) ? gradeBadge(grades.get(square)) : '') +
      (column === 0 ? `<i class="r">${rank}</i>` : '') +
      (row === 7 ? `<i class="f">${FILES[file]}</i>` : '') +
      '</button>'
    );
  }

  // marks: "e4" draws a circle, "e2e4" an arrow
  function marksHtml(marks, color, flip) {
    const shapes = marks.map((mark) => {
      const [x, y] = centerOf(mark, flip);
      if (mark.length < 4)
        return `<circle cx="${x}" cy="${y}" r=".44" fill="none" stroke="${color}" stroke-width=".08"/>`;
      const [toX, toY] = centerOf(mark.slice(2), flip);
      return `<line x1="${x}" y1="${y}" x2="${toX}" y2="${toY}" stroke="${color}" stroke-width=".14" opacity=".85" marker-end="url(#ah)"/>`;
    });
    return `<svg id="arrows" viewBox="0 0 8 8"><defs><marker id="ah" viewBox="0 0 4 4" refX="2.2" refY="2" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L4 2 0 4z" fill="${color}"/></marker></defs>${shapes.join('')}</svg>`;
  }

  // Slides the piece of the last move to its new square
  function slide(last, flip) {
    const [fromX, fromY] = centerOf(last.from, flip);
    const [toX, toY] = centerOf(last.to, flip);
    const piece = $('board').querySelector(`[data-s=${last.to}] svg.p`);
    const start = `translate(${(fromX - toX) * 104}%,${(fromY - toY) * 104}%)`;
    piece?.animate(
      [
        { transform: start, zIndex: 5 },
        { transform: 'none', zIndex: 5 },
      ],
      { duration: 160, easing: 'ease-out' },
    );
  }

  // view: {game, flip, last, selected, canMove, hint, grades, marks, markColor}
  //   game: a Chess object with the position, last: the move that led to it (or nothing)
  //   hint: squares to frame, grades: Map of square -> grade, marks: circles and arrows
  function showBoard(view) {
    const { game, flip, last, selected, canMove, marks, markColor } = view;
    const board = $('board');
    const fen = game.fen();
    const targets = selected
      ? game.moves({ square: selected, verbose: true }).map((move) => move.to)
      : [];
    const focused = document.activeElement?.dataset?.s;
    let html = '';
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++) html += squareHtml(row, column, view, targets);
    board.innerHTML = html + marksHtml(marks, markColor, flip);
    board.className = canMove ? 'play' : '';
    if (focused) board.querySelector(`[data-s=${focused}]`)?.focus({ preventScroll: true });

    const isNextMove = last && shownFen === last.before && fen === last.fen;
    if (isNextMove && !skipAnimation && !matchMedia('(prefers-reduced-motion:reduce)').matches)
      slide(last, flip);
    shownFen = fen;
    skipAnimation = false;
  }

  // ---------- promotion ----------

  let promotionKey = ''; // what the shown choice is for, '' while hidden

  // The pieces to choose from, starting on the square the pawn moves to. choice: {to, color, flip} or null
  function showPromotion(choice) {
    const box = $('promotion');
    const key = choice ? Object.values(choice).join() : '';
    if (key === promotionKey) return; // drawing again must not replace a button that is being pressed
    promotionKey = key;
    box.hidden = !choice;
    box.innerHTML = '';
    if (!choice) return;
    const [x, y] = centerOf(choice.to, choice.flip);
    const column = Math.ceil(x);
    const cell = (index) => `grid-area:${y < 4 ? index + 1 : 8 - index}/${column}`;
    box.innerHTML =
      ['q', 'r', 'b', 'n']
        .map(
          (type, index) =>
            `<button data-q="${type}" style="${cell(index)}" aria-label="${capitalize(PIECE_NAMES[type])}">${pieceSvg({ type, color: choice.color })}</button>`,
        )
        .join('') + `<button data-q="" style="${cell(4)}" aria-label="Cancel">×</button>`;
  }

  // ---------- players ----------

  // Names, captured pieces and the difference in material. players: {w, b}, each {name, piece, thinking}
  function showPlayers(game, flip, players) {
    const count = { w: {}, b: {} };
    for (const [letter] of game.fen().split(' ')[0].matchAll(/[a-z]/gi)) {
      const type = letter.toLowerCase();
      const color = letter === type ? 'b' : 'w';
      count[color][type] = (count[color][type] || 0) + 1;
    }
    const types = Object.keys(FULL_SET);
    const material = (color) =>
      types.reduce((sum, type) => sum + PIECE_VALUES[type] * (count[color][type] || 0), 0);
    const strip = (color) => {
      const { name, piece, thinking } = players[color];
      const other = opponent(color);
      const lead = material(color) - material(other);
      const captured = types.map((type) =>
        pieceSvg({ type, color: other }).repeat(
          Math.max(0, FULL_SET[type] - (count[other][type] || 0)),
        ),
      );
      return (
        `<div class="ava">${pieceSvg({ type: piece, color })}</div><div><b>${escapeHtml(name)}</b>` +
        `<div class="cap">${captured.join('')}${lead > 0 ? `<i>+${lead}</i>` : ''}</div></div>` +
        (thinking ? '<span class="dot">thinking</span>' : '')
      );
    };
    $('p-top').innerHTML = strip(flip ? 'w' : 'b');
    $('p-bot').innerHTML = strip(flip ? 'b' : 'w');
  }

  // ---------- evaluation bar ----------

  const barClass = (flip) => 'on ' + (flip ? 'flip' : '');

  function showEvaluation(score, flip) {
    const bar = $('ev');
    const whiteIsAhead = score.cp >= 0;
    bar.className = barClass(flip);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'Evaluation: ' + describeScore(score.cp));
    if (!bar.firstChild) bar.innerHTML = '<i style="height:50%"></i><b></b>';
    bar.offsetHeight; // applies the old height first, so that the change is animated
    bar.firstChild.style.height = winChance(score.cp).toFixed(1) + '%';
    const label = bar.lastChild;
    label.textContent = shortScore(score).replace(/[+-]/, '');
    label.style.cssText =
      (whiteIsAhead !== flip ? 'bottom:4px;' : 'top:4px;') +
      'color:' +
      (whiteIsAhead ? '#262421' : '#fff');
  }
  // Leaves the last value in place while the engine is thinking
  function keepEvaluation(flip) {
    $('ev').className = barClass(flip);
  }
  function hideEvaluation() {
    $('ev').className = '';
    $('ev').innerHTML = '';
  }

  // ---------- moving pieces ----------

  // handlers: canMove(), isSelected(square), pick(square), unselect(), drop(from, to),
  // promote(piece): the chosen piece, or '' to cancel
  function bind(handlers) {
    const board = $('board');
    let dragging = null; // {square, wasSelected} while a piece is held

    const squareAt = (event) =>
      document.elementFromPoint(event.clientX, event.clientY)?.closest?.('#board button')?.dataset
        .s;
    const moveGhost = (event) => {
      const ghost = $('ghost');
      if (ghost)
        ghost.style.transform = `translate(${event.clientX - ghost.w / 2}px,${event.clientY - ghost.w / 2}px)`;
    };
    // The piece that follows the pointer; hidden until the pointer leaves the square
    const addGhost = (square) => {
      const button = board.querySelector(`[data-s=${square}]`);
      const ghost = document.createElement('div');
      ghost.id = 'ghost';
      ghost.w = button.getBoundingClientRect().width;
      ghost.style.width = ghost.style.height = ghost.w + 'px';
      ghost.innerHTML = button.querySelector('svg.p').outerHTML;
      ghost.hidden = true;
      document.body.append(ghost);
    };
    const removeGhost = () => {
      $('ghost')?.remove();
      board.querySelector('.lift')?.classList.remove('lift');
    };

    board.addEventListener('pointerdown', (event) => {
      if (event.button || !handlers.canMove()) return;
      const square = squareAt(event);
      if (!square) return;
      event.preventDefault();
      const wasSelected = handlers.isSelected(square);
      dragging = { square, wasSelected };
      if (!wasSelected) handlers.pick(square);
      if (handlers.isSelected(square)) {
        addGhost(square);
        moveGhost(event);
      }
    });
    addEventListener('pointermove', (event) => {
      const ghost = $('ghost');
      if (!ghost || !dragging) return;
      if (ghost.hidden && squareAt(event) !== dragging.square) {
        ghost.hidden = false;
        board.querySelector(`[data-s=${dragging.square}]`)?.classList.add('lift');
      }
      moveGhost(event);
    });
    addEventListener('pointerup', (event) => {
      if (!dragging) return;
      const { square, wasSelected } = dragging;
      const to = squareAt(event);
      dragging = null;
      removeGhost();
      if (to === square) {
        if (wasSelected) handlers.unselect();
      } else if (handlers.isSelected(square)) {
        skipAnimation = true;
        handlers.drop(square, to);
        skipAnimation = false;
      }
    });
    addEventListener('pointercancel', () => {
      dragging = null;
      removeGhost();
    });
    // Enter and Space on the keyboard
    board.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      const square = event.target.closest('button')?.dataset.s;
      if (square) handlers.pick(square);
    });

    // The press that moved the pawn may end on the choice that has just appeared. It must not choose a piece.
    const choice = $('promotion');
    let pressed = false;
    addEventListener('pointerdown', (event) => (pressed = choice.contains(event.target)), true);
    choice.addEventListener('click', (event) => {
      if (event.detail !== 0 && !pressed) return;
      handlers.promote(event.target.closest('button')?.dataset.q || ''); // next to the pieces: cancel
    });
  }

  return {
    GRADES,
    pieceSvg,
    miniBoard,
    gradeBadge,
    shortScore,
    showBoard,
    showPromotion,
    showPlayers,
    showEvaluation,
    keepEvaluation,
    hideEvaluation,
    bind,
  };
})();
