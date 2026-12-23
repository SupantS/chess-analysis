// Game review: opening names, PGN reading, move grades from Stockfish results, accuracy (no page code here)
const Review = (() => {
  const { PIECE_VALUES, START_FEN, opponent, positionKey, withSideToMove } = ChessApp.utils;
  // Common openings, used for names and to decide which moves are book (Sicilian lines also come from course.js)
  const OPEN = `Sicilian Defense|e4 c5
Sicilian: Alapin|e4 c5 c3
Sicilian: Closed|e4 c5 Nc3 Nc6
Sicilian: Smith-Morra Gambit|e4 c5 d4 cxd4 c3
Sicilian: Bowdler Attack|e4 c5 Bc4
Sicilian: Rossolimo|e4 c5 Nf3 Nc6 Bb5
Sicilian: Najdorf|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
Sicilian: Dragon|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
Sicilian: Classical|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6
Sicilian: Scheveningen|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6
Sicilian: Moscow|e4 c5 Nf3 d6 Bb5+
Sicilian: Sveshnikov|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5
Sicilian: Taimanov|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6
Sicilian: Kan|e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6
Sicilian: Grand Prix Attack|e4 c5 Nc3 Nc6 f4
Sicilian: Accelerated Dragon|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6
King's Pawn Game|e4 e5
King's Knight Opening|e4 e5 Nf3 Nc6
Italian Game|e4 e5 Nf3 Nc6 Bc4
Italian: Giuoco Piano|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6
Italian: Two Knights|e4 e5 Nf3 Nc6 Bc4 Nf6
Italian: Two Knights, Ng5|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5
Italian: Evans Gambit|e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5
Ruy Lopez|e4 e5 Nf3 Nc6 Bb5
Ruy Lopez: Morphy Defense|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O
Ruy Lopez: Berlin Defense|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4
Ruy Lopez: Exchange|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6
Scotch Game|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6
Scotch Game|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5
Three Knights Opening|e4 e5 Nf3 Nc6 Nc3
Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6
Petrov Defense|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5
Philidor Defense|e4 e5 Nf3 d6 d4
Vienna Game|e4 e5 Nc3 Nf6
Bishop's Opening|e4 e5 Bc4 Nf6 d3
King's Gambit|e4 e5 f4 exf4 Nf3
Center Game|e4 e5 d4 exd4 Qxd4 Nc6
French Defense|e4 e6 d4 d5
French: Advance|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3
French: Exchange|e4 e6 d4 d5 exd5 exd5
French: Tarrasch|e4 e6 d4 d5 Nd2
French: Winawer|e4 e6 d4 d5 Nc3 Bb4
French: Classical|e4 e6 d4 d5 Nc3 Nf6
Caro-Kann Defense|e4 c6 d4 d5
Caro-Kann: Advance|e4 c6 d4 d5 e5 Bf5
Caro-Kann: Exchange|e4 c6 d4 d5 exd5 cxd5
Caro-Kann: Classical|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6
Scandinavian Defense|e4 d5 exd5 Qxd5 Nc3 Qa5
Scandinavian: Modern|e4 d5 exd5 Nf6
Pirc Defense|e4 d6 d4 Nf6 Nc3 g6
Modern Defense|e4 g6 d4 Bg7
Alekhine Defense|e4 Nf6 e5 Nd5 d4 d6
Queen's Pawn Game|d4 d5
London System|d4 d5 Bf4
London System|d4 Nf6 Bf4
London System|d4 d5 Nf3 Nf6 Bf4
Queen's Gambit|d4 d5 c4
Queen's Gambit Declined|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7
Queen's Gambit Declined|d4 d5 c4 e6 Nf3 Nf6
Queen's Gambit Accepted|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6
Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4
Semi-Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6
Indian Defense|d4 Nf6 c4
King's Indian Defense|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O
Grünfeld Defense|d4 Nf6 c4 g6 Nc3 d5
Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4
Queen's Indian Defense|d4 Nf6 c4 e6 Nf3 b6
Benoni Defense|d4 Nf6 c4 c5 d5 e6
Benko Gambit|d4 Nf6 c4 c5 d5 b5
Dutch Defense|d4 f5
English Opening|c4 e5
English Opening|c4 Nf6
English Opening|c4 c5
Réti Opening|Nf3 d5 c4
King's Indian Attack|Nf3 d5 g3
Bird Opening|f4 d5
Nimzo-Larsen Attack|b3 e5`
    .split('\n')
    .map((x) => {
      const [name, m] = x.split('|');
      return { name, m: m.split(' ') };
    });
  const book = new Set(),
    named = new Map();
  // The last position of a line gets its name; positions on the way keep the name of the shorter line before them
  function addLine(sans, name) {
    const g = new Chess();
    for (const s of sans) {
      if (!g.move(s)) throw Error('opening: ' + name + ' ' + s);
      book.add(positionKey(g.fen()));
    }
    if (name) {
      const k = positionKey(g.fen());
      if (!named.has(k)) named.set(k, name);
    }
  }
  for (const o of OPEN) addLine(o.m, o.name);
  const opening = (path) => {
    for (let i = path.length - 1; i >= 0; i--) {
      const n = named.get(positionKey(path[i].fen));
      if (n) return n;
    }
    return '';
  };
  const entry = (before, m, fen) => ({
    san: m.san,
    from: m.from,
    to: m.to,
    color: m.color,
    uci: m.from + m.to + (m.promotion || ''),
    before,
    fen,
    move: m,
    text: '',
    marks: [],
  });
  function build(sans) {
    const g = new Chess(),
      out = [];
    for (const s of sans) {
      const b = g.fen(),
        m = g.move(s);
      if (!m) break;
      out.push(entry(b, m, g.fen()));
    }
    return out;
  }
  function readPgn(text) {
    const tag = (t) => (new RegExp('\\[' + t + '\\s+"([^"]*)"').exec(text) || [])[1] || '';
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
        .trim(),
      g = new Chess();
    if (!body) return { err: 'There are no moves in this text.' };
    // Read move by move, so an error can name the move
    let flat = body;
    for (let p; p !== flat;) {
      p = flat;
      flat = flat.replace(/\([^()]*\)/g, ' ');
    }
    const sans = flat
      .replace(/\$\d+/g, ' ')
      .replace(/\d+\s*\.+/g, ' ')
      .split(/\s+/)
      .filter((x) => x && !/^(1-0|0-1|1\/2-1\/2|\*|[!?]+|e\.p\.)$/.test(x));
    let n = 0;
    for (const s of sans) {
      if (!g.move(s.replace(/0/g, 'O'), { sloppy: true }) && !g.move(s, { sloppy: true }))
        return {
          err: `Could not read move ${Math.floor(n / 2) + 1}${n % 2 ? '...' : '.'} "${s.slice(0, 12)}". Check that you copied the whole game.`,
        };
      n++;
    }
    if (!n) return { err: 'There are no moves in this text.' };
    return {
      path: build(g.history()),
      names: { w: tag('White'), b: tag('Black') },
      result: tag('Result'),
    };
  }

  const win = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); // White's winning chances 0-100 (the public Lichess formula)
  // Finished positions need no engine
  const terminal = (fen) => {
    const g = new Chess(fen);
    return g.in_checkmate()
      ? [{ cp: g.turn() === 'w' ? -100000 : 100000, pv: [], uci: '' }]
      : g.game_over()
        ? [{ cp: 0, pv: [], uci: '' }]
        : null;
  };
  // What the opponent nets by taking one of our pieces (larger than a pawn), per square
  function hanging(g) {
    const o = {};
    for (const x of g.moves({ verbose: true }))
      if (x.captured && !'pk'.includes(x.captured)) {
        g.move(x);
        const back = g.moves({ verbose: true }).some((y) => y.to === x.to);
        g.undo();
        const net = PIECE_VALUES[x.captured] - (back ? PIECE_VALUES[x.piece] : 0);
        o[x.to] = Math.max(o[x.to] || 0, net);
      }
    return o;
  }
  function sacrifice(e) {
    const g = new Chess(e.fen),
      now = hanging(g),
      was = hanging(withSideToMove(e.before, opponent(e.color))),
      got = e.move.captured ? PIECE_VALUES[e.move.captured] : 0;
    return Object.entries(now).some(
      ([s, v]) => v - got >= 2 && (s === e.to ? !((was[e.from] || 0) >= 2) : !((was[s] || 0) >= 2)),
    );
  }
  // If results still disagree, trust the score after the move (one move deeper) and re-rank against the second choice
  function settle(now, next, e) {
    if (now[0].uci !== e.uci || Math.abs(win(now[0].cp) - win(next[0].cp)) < 5) return;
    now[0].cp = next[0].cp;
    const s = e.color === 'w' ? 1 : -1;
    now.sort((a, b) => s * (b.cp - a.cp));
  }
  // Grade one move. A = analysis before it, B = after it, prev = previous entry, pr = grade of the previous move
  function grade(e, A, B, prev, pr, inBook) {
    const my = (cp) => (e.color === 'w' ? win(cp) : 100 - win(cp)),
      best = A[0],
      alt = A[1],
      isBest = best.uci === e.uci,
      b = my(A[0].cp),
      a = my(B[0].cp),
      loss = isBest ? 0 : Math.max(0, b - a),
      G = new Chess(e.before),
      n = G.moves().length,
      m = e.move,
      altWin = alt ? my(alt.cp) : null;
    let c;
    if (new Chess(e.fen).in_checkmate()) c = 'best';
    else if (inBook && loss < 10) c = 'book';
    else if (n === 1) c = 'forced';
    else if (loss < 2 && a >= 45 && altWin !== null && (isBest ? altWin : b) < 90 && sacrifice(e))
      c = 'brilliant';
    else if (isBest) {
      const again = prev?.move.captured && prev.to === m.to;
      let easy = false;
      if (m.captured) {
        G.move(m);
        easy =
          PIECE_VALUES[m.captured] >= PIECE_VALUES[m.piece] ||
          !G.moves({ verbose: true }).some((y) => y.to === m.to);
      }
      c =
        altWin !== null && b - altWin >= 10 && altWin <= 70 && a >= 40 && !again && !easy
          ? 'great'
          : 'best';
    } else if (loss >= 10 && pr && pr.loss >= 10 && a >= 100 - pr.before - 5) c = 'miss';
    else
      c =
        loss < 2
          ? 'excellent'
          : loss < 5
            ? 'good'
            : loss < 10
              ? 'inaccuracy'
              : loss < 20
                ? 'mistake'
                : 'blunder';
    return {
      c,
      loss,
      before: b,
      after: a,
      best: best.uci,
      acc: loss ? Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669)) : 100,
    };
  }
  const booked = (path, i) => path.slice(0, i + 1).every((e) => book.has(positionKey(e.fen)));
  // ev[i] = analysis before move i, ev[path.length] = final position
  function rate(path, ev) {
    const W = ev.map((x) => win(x[0].cp)),
      out = [];
    let inBook = true;
    path.forEach((e, i) => {
      inBook = inBook && book.has(positionKey(e.fen));
      out.push(grade(e, ev[i], ev[i + 1], path[i - 1], out[i - 1], inBook));
    });
    // Overall accuracy: volatility-weighted mean combined with harmonic mean (the Lichess method)
    const size = Math.max(2, Math.min(8, Math.floor(path.length / 10))),
      sd = (a) => {
        const m = a.reduce((x, y) => x + y, 0) / a.length;
        return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
      };
    const wt = out.map((_, i) => {
      const s = Math.max(0, Math.min(i + 2 - size, W.length - size));
      return Math.max(0.5, Math.min(12, sd(W.slice(s, s + size))));
    });
    const acc = {};
    for (const s of ['w', 'b']) {
      const k = out.map((o, i) => [o.acc, wt[i], path[i].color]).filter((x) => x[2] === s);
      if (!k.length) {
        acc[s] = null;
        continue;
      }
      const t = k.reduce((x, y) => x + y[1], 0);
      acc[s] =
        (k.reduce((x, y) => x + y[0] * y[1], 0) / t +
          k.length / k.reduce((x, y) => x + 1 / Math.max(1, y[0]), 0)) /
        2;
    }
    return { moves: out, acc, W };
  }
  return {
    OPEN,
    addLine,
    opening,
    entry,
    build,
    readPgn,
    win,
    terminal,
    settle,
    grade,
    booked,
    rate,
    book,
  };
})();
if (typeof module !== 'undefined') module.exports = Review;
