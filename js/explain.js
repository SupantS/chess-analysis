// Turns moves and scores into plain English, using only the board (no engine calls and no page code).
globalThis.ChessApp ??= {};

ChessApp.explain = (() => {
  const { PIECE_NAMES, PIECE_VALUES, colorName, opponent, applyUci, withSideToMove } =
    ChessApp.utils;

  // "White is better by 1.2", "Black mates in 3", ...
  function describeScore(cp) {
    const size = Math.abs(cp);
    const side = colorName(cp > 0 ? 'w' : 'b');
    if (size > 90000) return side + (size === 100000 ? ' has won' : ` mates in ${100000 - size}`);
    return size < 30 ? 'about equal' : `${side} is better by ${(size / 100).toFixed(1)}`;
  }

  // The first moves of a line in normal notation, with move numbers
  function formatLine(fen, pv, count) {
    const game = new Chess(fen);
    let number = +fen.split(' ')[5];
    let text = '';
    for (const uci of pv.slice(0, count)) {
      const whiteToMove = game.turn() === 'w';
      const move = applyUci(game, uci);
      if (!move) break;
      text += (whiteToMove ? `${number}.` : text ? '' : `${number}...`) + move.san + ' ';
      if (!whiteToMove) number++;
    }
    return text.trim();
  }

  // ---------- what attacks what ----------

  const captures = (fen, color, square) =>
    withSideToMove(fen, color)
      .moves({ verbose: true })
      .filter((move) => move.captured && (!square || move.to === square));

  // Can the other side recapture on this square after the capture?
  function isGuarded(fen, color, capture) {
    const game = withSideToMove(fen, color);
    return (
      !!game.move({ from: capture.from, to: capture.to, promotion: 'q' }) &&
      game.moves({ verbose: true }).some((reply) => reply.to === capture.to)
    );
  }

  // Would the piece on this square be lost? True if a cheaper piece can take it or nothing can take back.
  const isInDanger = (fen, enemy, square, piece) =>
    captures(fen, enemy, square).some(
      (capture) =>
        PIECE_VALUES[capture.piece] < PIECE_VALUES[piece] || !isGuarded(fen, enemy, capture),
    );

  // Pieces the enemy could win: square -> piece
  const loosePieces = (fen, enemy) =>
    new Map(
      captures(fen, enemy)
        .filter(
          (capture) =>
            capture.captured !== 'k' &&
            (PIECE_VALUES[capture.piece] < PIECE_VALUES[capture.captured] ||
              !isGuarded(fen, enemy, capture)),
        )
        .map((capture) => [capture.to, capture.captured]),
    );

  const listPieces = (entries) =>
    [...entries].map(([square, piece]) => `the ${PIECE_NAMES[piece]} on ${square}`).join(' and ');

  // ---------- reasons for a move ----------

  function captureReason(move, after, previous) {
    const recaptures = previous?.captured && previous.to === move.to;
    const free = !after.moves({ verbose: true }).some((reply) => reply.to === move.to);
    return (
      (recaptures ? 'recaptures the ' : 'takes the ') +
      PIECE_NAMES[move.captured] +
      (free && !recaptures ? `, which ${colorName(opponent(move.color))} cannot recapture` : '')
    );
  }

  // Pieces this move attacks and could win
  function newTargets(move, fenAfter) {
    const targets = new Map();
    for (const capture of captures(fenAfter, move.color))
      if (
        capture.from === move.to &&
        capture.captured !== 'k' &&
        (PIECE_VALUES[capture.captured] > PIECE_VALUES[move.piece] ||
          !isGuarded(fenAfter, move.color, capture))
      )
        targets.set(capture.to, capture.captured);
    return targets;
  }

  // Our pieces that were hanging and are now protected
  function savedPieces(move, fenBefore, after) {
    const enemy = opponent(move.color);
    const stillLoose = loosePieces(after.fen(), enemy);
    return [...loosePieces(fenBefore, enemy)].filter(
      ([square]) =>
        square !== move.from &&
        square !== move.to &&
        !stillLoose.has(square) &&
        after.get(square)?.color === move.color,
    );
  }

  function quietPawnReasons(move, fenBefore, fenAfter, homeRank) {
    const reasons = [];
    const movableBishops = (fen) =>
      new Set(
        withSideToMove(fen, move.color)
          .moves({ verbose: true })
          .filter((other) => other.piece === 'b')
          .map((other) => other.from),
      );
    const before = movableBishops(fenBefore);
    const freed = [...movableBishops(fenAfter)].filter(
      (square) => square[1] === homeRank && !before.has(square),
    );
    if (freed.length)
      reasons.push(
        `opens the way for the ${freed.join(' and ')} bishop${freed.length > 1 ? 's' : ''}`,
      );

    const rank = +move.to[1] + (move.color === 'w' ? 1 : -1);
    const file = move.to.charCodeAt(0);
    const controlled = [file - 1, file + 1]
      .map((code) => String.fromCharCode(code) + rank)
      .filter((square) => /^[c-f][45]$/.test(square));
    if (controlled.length) reasons.push('controls ' + controlled.join(' and '));
    return reasons;
  }

  function entersOpenFile(move, after) {
    const hasOwnPawn = [1, 2, 3, 4, 5, 6, 7, 8].some((rank) => {
      const piece = after.get(move.to[0] + rank);
      return piece && piece.type === 'p' && piece.color === move.color;
    });
    return move.piece === 'r' && !hasOwnPawn && move.from[0] !== move.to[0];
  }

  // Explains a move from the position before it. previous: the move played just before, if any.
  // Returns {move, fenAfter, reasons}, or null if the move is not legal.
  function explainMove(fen, uci, previous) {
    const after = new Chess(fen);
    const move = applyUci(after, uci);
    if (!move) return null;
    const fenAfter = after.fen();
    if (after.in_checkmate()) return { move, fenAfter, reasons: ['checkmate'] };

    const reasons = [];
    const enemy = opponent(move.color);
    const homeRank = move.color === 'b' ? '8' : '1';
    const name = PIECE_NAMES[move.piece];

    if (move.captured) reasons.push(captureReason(move, after, previous));
    if (after.in_check()) reasons.push('gives check');
    if (/[kq]/.test(move.flags))
      reasons.push('castles, making the king safe and bringing the rook into play');
    if (move.promotion) reasons.push('promotes to a ' + PIECE_NAMES[move.promotion]);

    const isSafe = !isInDanger(fenAfter, enemy, move.to, move.piece);
    if (
      isSafe &&
      !move.captured &&
      move.piece !== 'k' &&
      isInDanger(fen, enemy, move.from, move.piece)
    )
      reasons.push(`moves the ${name} out of danger`);

    if (!after.in_check()) {
      const targets = newTargets(move, fenAfter);
      if (targets.size && isSafe) reasons.push('attacks ' + listPieces(targets));
      const saved = savedPieces(move, fen, after);
      if (saved.length) reasons.push('protects ' + listPieces(saved));
    }

    if ('nb'.includes(move.piece) && move.from[1] === homeRank && !move.captured)
      reasons.push(`develops the ${name}`);
    if (move.piece === 'p' && /^[de][45]$/.test(move.to))
      reasons.push('claims space in the center');
    if (move.piece === 'p' && !move.captured)
      reasons.push(...quietPawnReasons(move, fen, fenAfter, homeRank));
    if (entersOpenFile(move, after))
      reasons.push(`puts the rook on the ${move.to[0]}-file with none of its own pawns in the way`);

    if (!reasons.length) reasons.push('repositions without an immediate threat');
    return { move, fenAfter, reasons };
  }

  return { describeScore, formatLine, explainMove };
})();
