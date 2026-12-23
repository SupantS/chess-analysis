// Reads and writes the user's data in the browser (Local Storage). Knows the saved format, including the old one.
globalThis.ChessApp ??= {};

ChessApp.storage = (() => {
  const KEY = 'sicilian'; // keep this name: existing users have their progress under it

  const asArray = (value) => (Array.isArray(value) ? value : []);
  // Anything that is not text becomes an illegal move, which ends the game there
  const asMoves = (value) => asArray(value).map(String);

  function readRaw() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
      return {}; // blocked or unreadable: start fresh
    }
  }

  // The saved game: {m: moves, bot, you, over, on, old: the game before, if it can be restored}.
  // Older versions stored only a list of moves in "free".
  function readGame(raw) {
    if (raw.play) {
      const { old } = raw.play;
      const oldGame = old ? { ...old, m: asMoves(old.m) } : null;
      return { ...raw.play, m: asMoves(raw.play.m), old: oldGame };
    }
    const oldMoves = asMoves(raw.free);
    return oldMoves.length ? { m: oldMoves } : null;
  }

  // Returns {learned, bestScores, selected, options, game}. selected and game are null if nothing was saved.
  function load() {
    const raw = readRaw();
    return {
      learned: asArray(raw.done),
      bestScores: { sicilian: raw.best || 0, ...raw.bests },
      selected: raw.mix ? asArray(raw.mix) : null,
      options: raw.opt || {},
      game: readGame(raw),
    };
  }

  // Returns '' if the data was stored, or why it was not: 'full' or 'blocked'
  function save({ learned, bestScores, selected, options, game }) {
    try {
      const data = {
        done: learned,
        best: bestScores.sicilian,
        bests: bestScores,
        mix: selected,
        opt: options,
        play: game,
      };
      const text = JSON.stringify(data);
      localStorage.setItem(KEY, text);
      // do not trust a write that raised no error but is not there
      return localStorage.getItem(KEY) === text ? '' : 'blocked';
    } catch (error) {
      console.warn('Could not save:', error);
      return /quota/i.test(error.name) ? 'full' : 'blocked';
    }
  }

  return { load, save };
})();
