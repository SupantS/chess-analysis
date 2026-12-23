// Connects Stockfish (engine/) to the page: loads on first use, analyses positions, explains moves from the board
const Engine = (() => {
  let ready = null,
    worker = null,
    onLine = null,
    queue = Promise.resolve();
  const start = (url) =>
    new Promise((ok, no) => {
      let w;
      try {
        w = new Worker(url);
      } catch (e) {
        no(e);
        return;
      }
      const t = setTimeout(() => {
        w.terminate();
        no(Error('timeout'));
      }, 25000);
      w.onerror = (e) => {
        clearTimeout(t);
        w.terminate();
        no(Error(e.message || 'worker'));
      };
      w.onmessage = (e) => {
        const s = String(e.data);
        if (s === 'uciok') {
          w.postMessage('setoption name Hash value 32');
          w.postMessage('isready');
        } else if (s === 'readyok') {
          clearTimeout(t);
          ok(w);
        }
      };
      w.postMessage('uci');
    });
  async function fetchWasm(progress) {
    const r = await fetch('engine/stockfish.wasm');
    if (!r.ok) throw Error('HTTP ' + r.status);
    const parts = [];
    let n = 0;
    const rd = r.body.getReader();
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      progress?.(n);
    }
    return URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }));
  }
  function load(progress) {
    return (ready ??= (async () => {
      const blob = await fetchWasm(progress);
      try {
        worker = await start('engine/stockfish.js#' + encodeURIComponent(blob));
      } catch {
        worker = await start('engine/stockfish.js');
      }
      worker.onmessage = (e) => onLine?.(String(e.data));
      worker.onerror = () => {
        ready = null;
        onLine?.('bestmove (none)');
      };
    })().catch((e) => {
      ready = null;
      throw e;
    }));
  }
  // Returns [{uci,pv,cp}] best first; cp is from White's side (1/100 pawn, mate = ±(100000 - moves))
  // limit: {elo} plays at that rating, {depth} stops at a depth. The chosen move is on result.move
  function analyse(fen, ms, multi, alive = () => true, limit = {}) {
    const run = queue.then(() =>
      alive()
        ? new Promise((ok) => {
            const out = [],
              sign = fen.split(' ')[1] === 'w' ? 1 : -1;
            onLine = (s) => {
              const m =
                / depth (\d+) .*multipv \d+ score (cp|mate) (-?\d+)( \w+bound)?.* pv (.+)/.exec(s);
              if (m && !m[4]) {
                const v = +m[3];
                out.push({
                  d: +m[1],
                  i: out.length,
                  pv: m[5].split(' '),
                  uci: m[5].split(' ')[0],
                  cp: sign * (m[2] === 'cp' ? v : Math.sign(v || -1) * (100000 - Math.abs(v))),
                });
              }
              if (s.startsWith('bestmove')) {
                onLine = null;
                // deepest results first, then fill with moves not seen yet from the previous depth
                const seen = new Set(),
                  top = [];
                for (const x of out.sort((a, b) => b.d - a.d || a.i - b.i))
                  if (top.length < multi && x.d >= out[0].d - 1 && !seen.has(x.uci)) {
                    seen.add(x.uci);
                    top.push(x);
                  }
                top.sort((a, b) => sign * (b.cp - a.cp));
                top.move = s.split(' ')[1];
                ok(top);
              }
            };
            worker.postMessage('setoption name MultiPV value ' + multi);
            worker.postMessage('position fen ' + fen);
            worker.postMessage('setoption name UCI_LimitStrength value ' + !!limit.elo);
            if (limit.elo) worker.postMessage('setoption name UCI_Elo value ' + limit.elo);
            worker.postMessage(limit.depth ? 'go depth ' + limit.depth : 'go movetime ' + ms);
          })
        : [],
    );
    queue = run.catch(() => {});
    return run;
  }
  const stop = () => {
    if (onLine) worker?.postMessage('stop');
  };

  const { PIECE_NAMES, PIECE_VALUES, colorName, opponent, applyUci, withSideToMove } =
    ChessApp.utils;
  const score = (cp) => {
    const a = Math.abs(cp);
    if (a > 90000)
      return (
        colorName(cp > 0 ? 'w' : 'b') + (a === 100000 ? ' has won' : ` mates in ${100000 - a}`)
      );
    return a < 30
      ? 'about equal'
      : `${colorName(cp > 0 ? 'w' : 'b')} is better by ${(a / 100).toFixed(1)}`;
  };
  const hits = (fen, c, sq) =>
    withSideToMove(fen, c)
      .moves({ verbose: true })
      .filter((m) => m.captured && (!sq || m.to === sq));
  // Can the other side recapture on this square after m?
  const guarded = (fen, c, m) => {
    const g = withSideToMove(fen, c);
    return (
      !!g.move({ from: m.from, to: m.to, promotion: 'q' }) &&
      g.moves({ verbose: true }).some((x) => x.to === m.to)
    );
  };
  function explain(fen, uci, last) {
    const g = new Chess(fen),
      m = applyUci(g, uci);
    if (!m) return null;
    const after = g.fen(),
      us = m.color,
      them = opponent(us),
      why = [];
    if (g.in_checkmate()) return { m, after, why: ['checkmate'] };
    if (m.captured) {
      const free = !g.moves({ verbose: true }).some((x) => x.to === m.to),
        re = last?.captured && last.to === m.to;
      why.push(
        (re ? 'recaptures the ' : 'takes the ') +
          PIECE_NAMES[m.captured] +
          (free && !re ? `, which ${colorName(them)} cannot recapture` : ''),
      );
    }
    if (g.in_check()) why.push('gives check');
    if (/[kq]/.test(m.flags))
      why.push('castles, making the king safe and bringing the rook into play');
    if (m.promotion) why.push('promotes to a ' + PIECE_NAMES[m.promotion]);
    const danger = hits(fen, them, m.from).some(
      (x) => PIECE_VALUES[x.piece] < PIECE_VALUES[m.piece] || !guarded(fen, them, x),
    );
    const safe = !hits(after, them, m.to).some(
      (x) => PIECE_VALUES[x.piece] < PIECE_VALUES[m.piece] || !guarded(after, them, x),
    );
    if (danger && safe && !m.captured && m.piece !== 'k')
      why.push(`moves the ${PIECE_NAMES[m.piece]} out of danger`);
    if (!g.in_check()) {
      const aim = new Map();
      for (const x of hits(after, us))
        if (
          x.from === m.to &&
          x.captured !== 'k' &&
          (PIECE_VALUES[x.captured] > PIECE_VALUES[m.piece] || !guarded(after, us, x))
        )
          aim.set(x.to, x.captured);
      if (aim.size && safe)
        why.push(
          'attacks ' + [...aim].map(([s, p]) => `the ${PIECE_NAMES[p]} on ${s}`).join(' and '),
        );
      // our pieces that were hanging and are now protected
      const loose = (f) =>
        new Map(
          hits(f, them)
            .filter(
              (x) =>
                x.captured !== 'k' &&
                (PIECE_VALUES[x.piece] < PIECE_VALUES[x.captured] || !guarded(f, them, x)),
            )
            .map((x) => [x.to, x.captured]),
        );
      const now = loose(after),
        saved = [...loose(fen)].filter(
          ([s]) => s !== m.from && s !== m.to && !now.has(s) && g.get(s)?.color === us,
        );
      if (saved.length)
        why.push(
          'protects ' + saved.map(([s, p]) => `the ${PIECE_NAMES[p]} on ${s}`).join(' and '),
        );
    }
    const home = us === 'b' ? '8' : '1';
    if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === home && !m.captured)
      why.push(`develops the ${PIECE_NAMES[m.piece]}`);
    if (m.piece === 'p' && /^[de][45]$/.test(m.to)) why.push('claims space in the center');
    if (m.piece === 'p' && !m.captured) {
      const reach = (f) => {
          const o = {};
          for (const x of withSideToMove(f, us).moves({ verbose: true }))
            if (x.piece === 'b') o[x.from] = (o[x.from] || 0) + 1;
          return o;
        },
        a = reach(fen),
        b = reach(after);
      const open = Object.keys(b).filter((q) => q[1] === home && !a[q]);
      if (open.length)
        why.push(`opens the way for the ${open.join(' and ')} bishop${open.length > 1 ? 's' : ''}`);
      const r = +m.to[1] + (us === 'w' ? 1 : -1),
        f = m.to.charCodeAt(0),
        ctl = [f - 1, f + 1]
          .map((c) => String.fromCharCode(c) + r)
          .filter((q) => /^[c-f][45]$/.test(q));
      if (ctl.length) why.push('controls ' + ctl.join(' and '));
    }
    if (
      m.piece === 'r' &&
      ![1, 2, 3, 4, 5, 6, 7, 8].some((r) => {
        const p = g.get(m.to[0] + r);
        return p && p.type === 'p' && p.color === us;
      }) &&
      m.from[0] !== m.to[0]
    )
      why.push(`puts the rook on the ${m.to[0]}-file with none of its own pawns in the way`);
    if (!why.length) why.push('repositions without an immediate threat');
    return { m, after, why };
  }
  // Continuation in SAN with move numbers
  function line(fen, pv, n) {
    const g = new Chess(fen);
    let no = +fen.split(' ')[5],
      o = '';
    for (const u of pv.slice(0, n)) {
      const w = g.turn() === 'w',
        m = applyUci(g, u);
      if (!m) break;
      o += (w ? `${no}.` : o ? '' : `${no}...`) + m.san + ' ';
      if (!w) no++;
    }
    return o.trim();
  }
  return { load, analyse, stop, score, explain, line };
})();
if (typeof module !== 'undefined') module.exports = Engine;
