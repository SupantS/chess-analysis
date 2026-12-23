// Small helpers shared by the other files: piece names and values, colors, positions, moves and safe HTML text.
globalThis.ChessApp ??= {};

ChessApp.utils = (() => {
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const START_FEN = new Chess().fen();

  const colorName = (color) => (color === 'w' ? 'White' : 'Black');
  const opponent = (color) => (color === 'w' ? 'b' : 'w');

  // Number shown before the move with this index: 0 -> "1.", 1 -> "1..."
  const moveNumber = (index) => Math.floor(index / 2) + 1 + (index % 2 ? '...' : '.');

  // Board, side to move and castling rights, without the move counters. Used to compare positions.
  const positionKey = (fen) => fen.split(' ').slice(0, 3).join(' ');

  // Plays a move such as "e2e4" or "e7e8n" on a Chess object. Returns null if it is not legal.
  const applyUci = (game, uci) =>
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });

  // The same position with the given side to move, to see what attacks what
  const withSideToMove = (fen, color) => {
    const parts = fen.split(' ');
    parts[1] = color;
    parts[3] = '-';
    return new Chess(parts.join(' '));
  };

  // The record kept for every move of a game. before and fen are the positions around the move.
  const createMoveRecord = (before, move, fen) => ({
    san: move.san,
    from: move.from,
    to: move.to,
    color: move.color,
    uci: move.from + move.to + (move.promotion || ''),
    before,
    fen,
    move,
    text: '',
    marks: [],
  });

  // Plays moves in normal notation from the start and returns their records. Stops at an illegal move.
  function buildPath(sans) {
    const game = new Chess();
    const path = [];
    for (const san of sans) {
      const before = game.fen();
      const move = game.move(san);
      if (!move) break;
      path.push(createMoveRecord(before, move, game.fen()));
    }
    return path;
  }

  // How a game ended, or '' while it is still going. game: {path, over: color that resigned, if any}
  function findEnding(game) {
    if (game.over) return colorName(game.over) + ' resigned';
    const fen = game.path.at(-1)?.fen;
    if (!fen) return '';
    const board = new Chess(fen);
    if (board.in_checkmate()) return 'Checkmate';
    if (board.in_stalemate()) return 'Stalemate';
    if (board.insufficient_material()) return 'Not enough material';
    if (board.in_draw()) return 'Fifty-move rule';
    const last = positionKey(fen);
    const positions = [START_FEN, ...game.path.map((record) => record.fen)];
    const times = positions.filter((position) => positionKey(position) === last).length;
    return times >= 3 ? 'Threefold repetition' : '';
  }

  const capitalize = (text) => text && text[0].toUpperCase() + text.slice(1);
  // Makes text safe to put into HTML
  const escapeHtml = (text) =>
    String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  return {
    PIECE_NAMES,
    PIECE_VALUES,
    START_FEN,
    colorName,
    opponent,
    moveNumber,
    positionKey,
    applyUci,
    withSideToMove,
    createMoveRecord,
    buildPath,
    findEnding,
    capitalize,
    escapeHtml,
  };
})();
