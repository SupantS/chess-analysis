// Opening names, and which positions are known opening theory ("book").
globalThis.ChessApp ??= {};

ChessApp.openingBook = (() => {
  const { positionKey } = ChessApp.utils;

  // Common openings as "name|moves". Lesson lines are added when the site starts.
  const COMMON_OPENINGS = `Sicilian Defense|e4 c5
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
Nimzo-Larsen Attack|b3 e5`;

  const bookPositions = new Set();
  const nameByPosition = new Map();

  // Every position of the line becomes book. Only the last one gets the name, so positions on the way
  // keep the name of a shorter line. The first name given to a position stays.
  function addLine(sans, name) {
    const game = new Chess();
    for (const san of sans) {
      if (!game.move(san)) throw Error('opening: ' + name + ' ' + san);
      bookPositions.add(positionKey(game.fen()));
    }
    const last = positionKey(game.fen());
    if (name && !nameByPosition.has(last)) nameByPosition.set(last, name);
  }

  for (const row of COMMON_OPENINGS.split('\n')) {
    const [name, moves] = row.split('|');
    addLine(moves.split(' '), name);
  }

  // Name of the last known position in the game, or ''
  function findName(path) {
    for (let i = path.length - 1; i >= 0; i--) {
      const name = nameByPosition.get(positionKey(path[i].fen));
      if (name) return name;
    }
    return '';
  }

  const isBook = (fen) => bookPositions.has(positionKey(fen));
  // Has the game stayed in book from the start up to and including this move?
  const isBookUpTo = (path, index) => path.slice(0, index + 1).every((entry) => isBook(entry.fen));

  return { addLine, findName, isBook, isBookUpTo };
})();
