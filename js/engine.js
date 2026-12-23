// Talks to Stockfish (the files in engine/): loads it on first use and analyses positions. Nothing else.
globalThis.ChessApp ??= {};

ChessApp.engine = (() => {
  const SCRIPT_URL = 'engine/stockfish.js';
  const WASM_URL = 'engine/stockfish.wasm';
  const START_TIMEOUT = 25000;
  // A forced mate is stored as a score of ±(MATE - number of moves)
  const MATE = 100000;
  const INFO_LINE = / depth (\d+) .*multipv \d+ score (cp|mate) (-?\d+)( \w+bound)?.* pv (.+)/;

  let ready = null; // promise of a running engine, or null when it has to be loaded
  let worker = null;
  let onLine = null; // receives the output of the running analysis
  let queue = Promise.resolve(); // analyses run one after another

  // ---------- loading ----------

  function startWorker(url) {
    return new Promise((resolve, reject) => {
      let starting;
      try {
        starting = new Worker(url);
      } catch (error) {
        reject(error);
        return;
      }
      const timer = setTimeout(() => {
        starting.terminate();
        reject(Error('timeout'));
      }, START_TIMEOUT);
      starting.onerror = (event) => {
        clearTimeout(timer);
        starting.terminate();
        reject(Error(event.message || 'worker'));
      };
      starting.onmessage = (event) => {
        const line = String(event.data);
        if (line === 'uciok') {
          starting.postMessage('setoption name Hash value 32');
          starting.postMessage('isready');
        } else if (line === 'readyok') {
          clearTimeout(timer);
          resolve(starting);
        }
      };
      starting.postMessage('uci');
    });
  }

  // Downloads the engine in parts so that the page can show progress. onProgress gets the bytes so far.
  async function fetchWasm(onProgress) {
    const response = await fetch(WASM_URL);
    if (!response.ok) throw Error('HTTP ' + response.status);
    const parts = [];
    let bytes = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      bytes += value.length;
      onProgress?.(bytes);
    }
    return URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }));
  }

  async function start(onProgress) {
    const wasm = await fetchWasm(onProgress);
    try {
      worker = await startWorker(SCRIPT_URL + '#' + encodeURIComponent(wasm));
    } catch {
      worker = await startWorker(SCRIPT_URL);
    }
    worker.onmessage = (event) => onLine?.(String(event.data));
    worker.onerror = () => {
      ready = null;
      onLine?.('bestmove (none)');
    };
  }

  // Loads the engine once; later calls return the same promise. After a failure the next call tries again.
  function load(onProgress) {
    ready ??= start(onProgress).catch((error) => {
      ready = null;
      throw error;
    });
    return ready;
  }

  // ---------- analysis ----------

  // Reads one "info" line. The score is turned to White's side. Returns null for other lines and for bounds.
  function readInfo(line, sign) {
    const match = INFO_LINE.exec(line);
    if (!match || match[4]) return null;
    const value = +match[3];
    const pv = match[5].split(' ');
    const cp = match[2] === 'cp' ? value : Math.sign(value || -1) * (MATE - Math.abs(value));
    return { depth: +match[1], pv, uci: pv[0], cp: sign * cp };
  }

  // Deepest results first, then moves that only the previous depth has reached so far
  function pickBest(infos, count, sign) {
    const seen = new Set();
    const best = [];
    const sorted = infos
      .map((info, order) => ({ ...info, order }))
      .sort((a, b) => b.depth - a.depth || a.order - b.order);
    for (const info of sorted) {
      if (best.length < count && info.depth >= sorted[0].depth - 1 && !seen.has(info.uci)) {
        seen.add(info.uci);
        best.push(info);
      }
    }
    return best.sort((a, b) => sign * (b.cp - a.cp));
  }

  function runAnalysis(fen, ms, multi, limit) {
    return new Promise((resolve) => {
      const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
      const infos = [];
      onLine = (line) => {
        const info = readInfo(line, sign);
        if (info) infos.push(info);
        if (line.startsWith('bestmove')) {
          onLine = null;
          const result = pickBest(infos, multi, sign);
          result.move = line.split(' ')[1];
          resolve(result);
        }
      };
      worker.postMessage('setoption name MultiPV value ' + multi);
      worker.postMessage('position fen ' + fen);
      worker.postMessage('setoption name UCI_LimitStrength value ' + !!limit.elo);
      if (limit.elo) worker.postMessage('setoption name UCI_Elo value ' + limit.elo);
      worker.postMessage(limit.depth ? 'go depth ' + limit.depth : 'go movetime ' + ms);
    });
  }

  // Resolves to [{uci, pv, cp}], best first. cp is in 1/100 pawn from White's side.
  // multi: how many moves to return. isWanted: checked when the turn comes; if false the result is [].
  // limit: {elo} plays at that rating, {depth} stops at a depth instead of a time.
  // The move Stockfish chose is on result.move.
  function analyse(fen, ms, multi, isWanted = () => true, limit = {}) {
    const run = queue.then(() => (isWanted() ? runAnalysis(fen, ms, multi, limit) : []));
    queue = run.catch(() => {});
    return run;
  }

  // Ends the running analysis early; it still returns what it has found
  function stop() {
    if (onLine) worker?.postMessage('stop');
  }

  return { load, analyse, stop };
})();
