// Game review: reads PGN, grades moves from engine results and calculates accuracy (no engine calls, no page code).
globalThis.ChessApp ??= {};

ChessApp.review = (() => {
  const { PIECE_VALUES, START_FEN, opponent, moveNumber, positionKey, withSideToMove, buildPath } =
    ChessApp.utils;
  const { isBook } = ChessApp.openingBook;

  // ---------- reading PGN ----------

  const NO_MOVES = 'There are no moves in this text.';

  // Removes tags, comments, side lines, move numbers and results, and returns the moves
  function readMoveList(body) {
    let text = body;
    // brackets can be nested, so remove the innermost ones until nothing changes
    for (let before; before !== text;) {
      before = text;
      text = text.replace(/\([^()]*\)/g, ' ');
    }
    return text
      .replace(/\$\d+/g, ' ')
      .replace(/\d+\s*\.+/g, ' ')
      .split(/\s+/)
      .filter((word) => word && !/^(1-0|0-1|1\/2-1\/2|\*|[!?]+|e\.p\.)$/.test(word));
  }

  // Returns {path, names, result}, or {err} with a message for the user
  function readPgn(text) {
    const tag = (name) => (new RegExp('\\[' + name + '\\s+"([^"]*)"').exec(text) || [])[1] || '';
    if ((text.match(/\[Event\s/g) || []).length > 1)
      return { err: 'This text contains several games. Paste one game at a time.' };
    const fen = tag('FEN');
    if (fen && positionKey(fen) !== positionKey(START_FEN))
      return {
        err: 'This game does not start from the normal position, so it cannot be reviewed.',
      };
    const body = text
      .replace(/^\s*\[\w+\s+"[^\n]*\]\s*$/gm, '')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/;[^\n]*/g, ' ')
      .trim();
    if (!body) return { err: NO_MOVES };

    // Play move by move, so that an error can name the move
    const game = new Chess();
    const sans = readMoveList(body);
    for (const [i, san] of sans.entries()) {
      const played =
        game.move(san.replace(/0/g, 'O'), { sloppy: true }) || game.move(san, { sloppy: true });
      if (!played)
        return {
          err: `Could not read move ${moveNumber(i)} "${san.slice(0, 12)}". Check that you copied the whole game.`,
        };
    }
    if (!sans.length) return { err: NO_MOVES };
    return {
      path: buildPath(game.history()),
      names: { w: tag('White'), b: tag('Black') },
      result: tag('Result'),
    };
  }

  // ---------- scores ----------

  // White's winning chances, 0-100 (the public Lichess formula)
  const winChance = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);

  // Result of a finished position in the engine's format, or null if the game goes on
  function finishedScore(fen) {
    const game = new Chess(fen);
    if (game.in_checkmate())
      return [{ cp: game.turn() === 'w' ? -100000 : 100000, pv: [], uci: '' }];
    return game.game_over() ? [{ cp: 0, pv: [], uci: '' }] : null;
  }

  // If the results before and after a "best" move still disagree, trust the score after it (one move
  // deeper) and rank it again against the second choice. Changes the analysis in place.
  function settle(analysis, nextAnalysis, entry) {
    const played = analysis[0];
    const next = nextAnalysis[0];
    if (played.uci !== entry.uci || Math.abs(winChance(played.cp) - winChance(next.cp)) < 5) return;
    played.cp = next.cp;
    const sign = entry.color === 'w' ? 1 : -1;
    analysis.sort((a, b) => sign * (b.cp - a.cp));
  }

  // ---------- grading ----------

  // What the opponent nets by taking one of our pieces (larger than a pawn): square -> value
  function hangingPieces(game) {
    const losses = {};
    for (const capture of game.moves({ verbose: true })) {
      if (!capture.captured || 'pk'.includes(capture.captured)) continue;
      game.move(capture);
      const canRecapture = game.moves({ verbose: true }).some((reply) => reply.to === capture.to);
      game.undo();
      const net = PIECE_VALUES[capture.captured] - (canRecapture ? PIECE_VALUES[capture.piece] : 0);
      losses[capture.to] = Math.max(losses[capture.to] || 0, net);
    }
    return losses;
  }

  // Does the move give up at least two points that were not already lost before it?
  function isSacrifice(entry) {
    const now = hangingPieces(new Chess(entry.fen));
    const before = hangingPieces(withSideToMove(entry.before, opponent(entry.color)));
    const gained = entry.move.captured ? PIECE_VALUES[entry.move.captured] : 0;
    return Object.entries(now).some(([square, value]) => {
      const cameFrom = square === entry.to ? entry.from : square;
      return value - gained >= 2 && !((before[cameFrom] || 0) >= 2);
    });
  }

  // A capture that anyone would find: it wins at least as much as it risks, or nothing can take back
  function isEasyCapture(entry) {
    const { move } = entry;
    if (!move.captured) return false;
    const game = new Chess(entry.before);
    game.move(move);
    return (
      PIECE_VALUES[move.captured] >= PIECE_VALUES[move.piece] ||
      !game.moves({ verbose: true }).some((reply) => reply.to === move.to)
    );
  }

  function gradeByLoss(loss) {
    if (loss < 2) return 'excellent';
    if (loss < 5) return 'good';
    if (loss < 10) return 'inaccuracy';
    if (loss < 20) return 'mistake';
    return 'blunder';
  }

  // Accuracy of one move, 0-100 (the public Lichess formula)
  const moveAccuracy = (loss) =>
    loss ? Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)) : 100;

  // Grades one move.
  // analysis, nextAnalysis: engine results before and after the move
  // previous, previousGrade: the opponent's move just before and its grade, if any
  // All chances are 0-100 from the side of the player who moved.
  function gradeMove(entry, analysis, nextAnalysis, previous, previousGrade, inBook) {
    const chance = (cp) => (entry.color === 'w' ? winChance(cp) : 100 - winChance(cp));
    const [best, second] = analysis;
    const isBest = best.uci === entry.uci;
    const before = chance(best.cp);
    const after = chance(nextAnalysis[0].cp);
    const loss = isBest ? 0 : Math.max(0, before - after);
    const secondChance = second ? chance(second.cp) : null;

    const isBrilliant = () =>
      loss < 2 &&
      after >= 45 &&
      secondChance !== null &&
      (isBest ? secondChance : before) < 90 && // not when everything wins anyway
      isSacrifice(entry);
    const isGreat = () =>
      secondChance !== null &&
      before - secondChance >= 10 &&
      secondChance <= 70 &&
      after >= 40 &&
      !(previous?.move.captured && previous.to === entry.to) && // a plain recapture
      !isEasyCapture(entry);
    // The opponent had just slipped, and this move gives the chance back
    const isMiss = () =>
      loss >= 10 && previousGrade?.loss >= 10 && after >= 100 - previousGrade.before - 5;

    // The order matters: the first rule that fits decides
    let grade;
    if (new Chess(entry.fen).in_checkmate()) grade = 'best';
    else if (inBook && loss < 10) grade = 'book';
    else if (new Chess(entry.before).moves().length === 1) grade = 'forced';
    else if (isBrilliant()) grade = 'brilliant';
    else if (isBest) grade = isGreat() ? 'great' : 'best';
    else if (isMiss()) grade = 'miss';
    else grade = gradeByLoss(loss);

    return { name: grade, loss, before, after, best: best.uci, accuracy: moveAccuracy(loss) };
  }

  // ---------- accuracy of a whole game ----------

  const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

  function standardDeviation(numbers) {
    const mean = sum(numbers) / numbers.length;
    return Math.sqrt(sum(numbers.map((n) => (n - mean) ** 2)) / numbers.length);
  }

  // Moves in sharp phases count more: the weight is how much the chances swing around the move
  function moveWeights(moveCount, chances) {
    const size = Math.max(2, Math.min(8, Math.floor(moveCount / 10)));
    return Array.from({ length: moveCount }, (_, i) => {
      const start = Math.max(0, Math.min(i + 2 - size, chances.length - size));
      return Math.max(0.5, Math.min(12, standardDeviation(chances.slice(start, start + size))));
    });
  }

  // Average of the weighted mean and the harmonic mean (the Lichess method)
  function sideAccuracy(moves) {
    if (!moves.length) return null;
    const weighted = sum(moves.map((m) => m.accuracy * m.weight)) / sum(moves.map((m) => m.weight));
    const harmonic = moves.length / sum(moves.map((m) => 1 / Math.max(1, m.accuracy)));
    return (weighted + harmonic) / 2;
  }

  // analyses[i] is the engine result before move i; the last one is for the final position
  function reviewGame(path, analyses) {
    const chances = analyses.map((analysis) => winChance(analysis[0].cp));
    const moves = [];
    let inBook = true;
    path.forEach((entry, i) => {
      inBook = inBook && isBook(entry.fen);
      moves.push(gradeMove(entry, analyses[i], analyses[i + 1], path[i - 1], moves[i - 1], inBook));
    });
    const weights = moveWeights(path.length, chances);
    const accuracyOf = (color) =>
      sideAccuracy(
        moves
          .map((move, i) => ({ accuracy: move.accuracy, weight: weights[i], color: path[i].color }))
          .filter((move) => move.color === color),
      );
    return { moves, accuracy: { w: accuracyOf('w'), b: accuracyOf('b') }, chances: chances };
  }

  return { readPgn, winChance, finishedScore, settle, gradeMove, reviewGame };
})();
