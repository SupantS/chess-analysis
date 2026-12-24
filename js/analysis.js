// Analyses positions for the page: one shared, cached result per position, and a way to drop work that is
// no longer needed. Decides what to ask the engine; does not touch the page or the game state.
globalThis.ChessApp ??= {};

ChessApp.analysis = (() => {
  const { engine, review } = ChessApp;
  const DEFAULT_TIME = 350;
  const LONGER_TIME = 1300; // for a second look when two results disagree
  const HINT_TIME = 600;
  const HINT_MOVES = 3; // most moves in one hint
  const SIMILAR_SCORE = 25; // moves this close (in 1/100 pawn) count as about equally good
  const CACHE_LIMIT = 600;
  const ENGINE_BYTES = 7295411; // size of stockfish.wasm, for the loading percentage

  const cache = new Map(); // fen -> {result, promise}; result is null while the engine is thinking
  let session = 0; // goes up when running work is cancelled
  let percent = null; // loading progress, or null when nothing is loading
  let onProgress = () => {};

  const currentSession = () => session;
  const isCurrent = (number) => number === session;

  function cancelAll() {
    session++;
    engine.stop();
  }

  // Loads the engine if needed and reports progress in steps of 5%
  async function prepare() {
    try {
      await engine.load((bytes) => {
        const now = Math.min(100, Math.round((bytes / ENGINE_BYTES) * 100));
        if (now !== percent && now % 5 === 0) {
          percent = now;
          onProgress();
        }
      });
    } finally {
      // The loading text goes away at once, also after a failure, so that the page can show the error
      if (percent !== null) {
        percent = null;
        onProgress();
      }
    }
  }

  // The two best moves in a position. Resolves to null if the work was cancelled.
  function analysePosition(fen, ms = DEFAULT_TIME) {
    const finished = review.finishedScore(fen);
    if (finished) return Promise.resolve(finished);
    if (cache.has(fen)) return cache.get(fen).promise;
    if (cache.size > CACHE_LIMIT) cache.clear();

    const started = session;
    const item = { result: null, promise: null };
    const forget = () => {
      if (cache.get(fen) === item) cache.delete(fen);
    };
    const run = async () => {
      try {
        await prepare();
        const result = await engine.analyse(fen, ms, 2, () => isCurrent(started));
        if (!isCurrent(started) || !result.length) {
          forget();
          return null;
        }
        item.result = result;
        return result;
      } catch (error) {
        forget();
        throw error;
      }
    };
    item.promise = run();
    cache.set(fen, item);
    return item.promise;
  }

  // Results before and after a move, or null if the work was cancelled. If the move looked best but the
  // score drops right after it, the first look was too shallow, so think longer.
  async function analyseMove(record, ms) {
    let before = await analysePosition(record.before, ms);
    const after = before && (await analysePosition(record.fen, ms));
    if (!before || !after) return null;
    const disagree =
      before[0].uci === record.uci &&
      Math.abs(review.winChance(before[0].cp) - review.winChance(after[0].cp)) >= 5;
    if (disagree) {
      const started = session;
      const deeper = await engine.analyse(record.before, LONGER_TIME, 2, () => isCurrent(started));
      if (!isCurrent(started)) return null;
      if (deeper.length) {
        before = deeper;
        cache.set(record.before, { result: deeper, promise: Promise.resolve(deeper) });
      }
      before = before.map((line) => ({ ...line })); // settle() changes it, so keep the cached one
      review.settle(before, after, record);
    }
    return [before, after];
  }

  // The best move and up to two others that are about as good, as UCI text. [] if nobody wants them any more.
  // best comes from analysePosition(), which also grades the moves, so that hint and grade agree.
  async function findSimilarMoves(fen, best, isWanted) {
    const lines = await engine.analyse(fen, HINT_TIME, HINT_MOVES, isWanted);
    if (!lines.length || !isWanted()) return [];
    const top = lines[0].cp;
    const isMate = (cp) => Math.abs(cp) > 90000;
    const isSimilar = ({ cp }) =>
      isMate(top) || isMate(cp) ? cp === top : Math.abs(cp - top) <= SIMILAR_SCORE;
    const moves = lines.filter(isSimilar).map((line) => line.uci);
    // This search may see best differently. Then nothing can be called as good as best.
    return moves.includes(best) ? [best, ...moves.filter((uci) => uci !== best)] : [best];
  }

  return {
    prepare,
    analysePosition,
    analyseMove,
    findSimilarMoves,
    analyse: engine.analyse, // for searches with their own time, strength or number of moves
    knownResult: (fen) => review.finishedScore(fen) || cache.get(fen)?.result || null,
    isPending: (fen) => cache.has(fen) && !cache.get(fen).result,
    clearCache: () => cache.clear(),
    currentSession,
    isCurrent,
    cancelAll,
    loadingPercent: () => percent,
    onLoadingProgress: (listener) => {
      onProgress = listener;
    },
  };
})();
