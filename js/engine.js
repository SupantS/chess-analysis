// Talks to Stockfish (the files in engine/): loads it on first use and analyses positions. Nothing else.
globalThis.ChessApp ??= {};

ChessApp.engine = (() => {
  const SCRIPT_URL = 'engine/stockfish.js';
  const WASM_URL = 'engine/stockfish.wasm';
  const START_TIMEOUT = 25000;
  // How long the download may receive nothing before it counts as failed. A slow download is fine.
  const DOWNLOAD_SILENCE = 20000;
  // How long Stockfish may stay silent after its thinking time before it is restarted
  const GRACE_PERIOD = 15000;
  // A forced mate is stored as a score of ±(MATE - number of moves)
  const MATE = 100000;
  const INFO_LINE = / depth (\d+) .*multipv \d+ score (cp|mate) (-?\d+)( \w+bound)?.* pv (.+)/;

  let ready = null; // promise of a running engine, or null when it has to be loaded
  let worker = null;
  let wasmUrl = null; // the downloaded engine, kept so that a restart needs no new download
  let running = null; // the analysis in progress: {onLine, fail}
  let queue = Promise.resolve(); // analyses run one after another
  let restarts = 0; // analyses that were already waiting when the engine failed are given up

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
    const download = new AbortController();
    let timer;
    const expectData = () => {
      clearTimeout(timer);
      timer = setTimeout(() => download.abort(Error('download stopped')), DOWNLOAD_SILENCE);
    };
    try {
      expectData();
      const response = await fetch(WASM_URL, { signal: download.signal });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const parts = [];
      let bytes = 0;
      const reader = response.body.getReader();
      for (;;) {
        expectData();
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        bytes += value.length;
        onProgress?.(bytes);
      }
      return URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function start(onProgress) {
    let started;
    try {
      wasmUrl ??= await fetchWasm(onProgress);
      started = await startWorker(SCRIPT_URL + '#' + encodeURIComponent(wasmUrl)).catch(() =>
        startWorker(SCRIPT_URL),
      );
    } catch (error) {
      wasmUrl = null;
      const failure = Error(error.message, { cause: error });
      failure.name = 'EngineLoadError'; // lets the page tell this from a failed analysis
      throw failure;
    }
    started.onmessage = (event) => running?.onLine(String(event.data));
    started.onerror = () => {
      const analysis = running;
      discardWorker();
      analysis?.fail(Error('Stockfish crashed'));
    };
    worker = started;
  }

  // Ends the worker for good. Its handlers are removed first, so a late answer cannot reach a newer analysis.
  function discardWorker() {
    if (worker) {
      worker.onmessage = worker.onerror = null;
      worker.terminate();
    }
    worker = ready = running = null;
    restarts++;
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
    return new Promise((resolve, reject) => {
      const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
      const infos = [];
      const timer = setTimeout(() => {
        discardWorker();
        load().catch(() => {}); // get a new engine ready; a failure shows up in the next analysis
        reject(Error('Stockfish did not answer in time'));
      }, ms + GRACE_PERIOD);
      running = {
        onLine(line) {
          const info = readInfo(line, sign);
          if (info) infos.push(info);
          if (line.startsWith('bestmove')) {
            clearTimeout(timer);
            running = null;
            const result = pickBest(infos, multi, sign);
            result.move = line.split(' ')[1];
            resolve(result);
          }
        },
        fail(error) {
          clearTimeout(timer);
          reject(error);
        },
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
  // Rejects if the engine crashes or stays silent; it is then restarted, and calling again works.
  function analyse(fen, ms, multi, isWanted = () => true, limit = {}) {
    const restartsBefore = restarts;
    const run = queue.then(async () => {
      if (!isWanted()) return [];
      if (restarts !== restartsBefore) throw Error('Stockfish was restarted');
      if (!worker) await load();
      try {
        return await runAnalysis(fen, ms, multi, limit);
      } catch (error) {
        if (!isWanted()) return []; // nobody is waiting for this result any more
        throw error;
      }
    });
    queue = run.catch(() => {});
    return run;
  }

  // Ends the running analysis early; it still returns what it has found
  function stop() {
    if (running) worker?.postMessage('stop');
  }

  return { load, analyse, stop };
})();
