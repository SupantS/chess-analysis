// Course content: edit or add lines in this file only.
// pgn: moves in SAN, each optionally followed by {comment}. Inside {}, @c8c3 = arrow, @d5 = highlighted square.
// side: the side the learner plays in practice (b = Black, w = White)
// sys: line names from broad to narrow, used as choices in "Play White".   cue: the task shown in Random mix (falls back to sys)
const COURSE = [
  {
    id: 'basics',
    title: 'Basics',
    about: 'Why 1...c5, and the starting position every line branches from',
    lines: [
      {
        id: 'open-sicilian',
        name: 'Open Sicilian',
        side: 'b',
        cue: 'the 2...d6 system',
        goal: 'Know the first five moves by heart: both the Dragon and the Najdorf start here',
        pgn: `e4 {White takes the center and opens lines for the queen and bishop. @d5 @f5}
    c5 {This is the Sicilian Defense. Black controls d4 with a wing pawn rather than a center pawn, so the position is unbalanced and Black can play for a win. @c5d4}
    Nf3 {Prepares d4.}
    d6 {Covers e5 first, so the knight can come to f6 without being chased by e5. @d6e5}
    d4 {White opens the center, offering the d-pawn for Black's c-pawn.}
    cxd4 {Black trades a wing pawn for a center pawn. Black keeps two center pawns (d and e) against White's one. @d6 @e7}
    Nxd4 {In return, White gets space and faster development.}
    Nf6 {Attacks the e4 pawn at once and forces White to defend it. @f6e4}
    Nc3 {The knight blocks the c-pawn, so White can no longer clamp the center with c4. From here Black picks a line: ...a6 is the Najdorf, ...g6 is the Dragon. @c8c3}`,
      },
    ],
  },
  {
    id: 'dragon',
    title: 'Dragon',
    about: 'A g7 bishop on the long diagonal and a clear plan: a good first line',
    lines: [
      {
        id: 'dragon-yugoslav',
        name: 'Yugoslav Attack',
        side: 'b',
        sys: ['Dragon'],
        goal: 'A race on opposite wings: White attacks the king, Black attacks down the c-file',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3
    g6 {The Dragon. The bishop is heading for g7. @g7d4}
    Be3 {White sets up Be3 + Qd2 to trade off the Dragon bishop.}
    Bg7 {Always develop the bishop first. Never 6...Ng4??, because 7.Bb5+ wins material (see the traps section). @g7d4}
    f3 {Stops ...Ng4 and supports g4. @f3g4}
    O-O {The king is safe and the rook is ready.}
    Qd2 {Planning Bh6. @e3h6}
    Nc6 {Pressures the d4 knight together with the g7 bishop. @c6d4}
    Bc4 {Controls d5 to stop ...d5, Black's freeing move. @c4d5}
    Bd7 {Clears c8 for the rook.}
    O-O-O {The kings are on opposite sides. Whoever breaks through first wins.}
    Rc8 {The rook takes the half-open file, eyeing the bishop and the white king. @c8c4}
    Bb3 {The bishop steps off the rook's file.}
    Ne5 {The knight eyes c4. @e5c4}
    h4 {White wants to open the h-file.}
    h5 {The Soltis Variation. It stops the h-pawn, so White has to spend time opening lines. @h5}
    Bg5 {Threatens to put pressure on the f6 knight.}
    Rc5 {The rook guards the fifth rank and is ready to double on the c-file. @c5g5}`,
      },
      {
        id: 'dragon-classical',
        name: 'Classical 6.Be2',
        side: 'b',
        sys: ['Dragon'],
        goal: 'White plays quietly, so Black develops and then uses the c4 square',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
    Be2 {White chooses to castle short, and the game slows down.}
    Bg7 {The standard Dragon move.}
    O-O O-O {Both sides castle short, so there is no Yugoslav-style race.}
    Be3 Nc6 {Pressures the d4 knight. (...Ng4 does not work here, because the e2 bishop covers g4.) @c6d4}
    Nb3 {Avoids the trade and holds back ...d5 for now.}
    Be6 {Eyes c4. @e6c4}
    f4 {Threatens f5, hitting the bishop. @f4f5}
    Na5 {The knight heads for c4 or trades itself for the b3 knight. @a5c4}
    f5 {Chases the bishop.}
    Bc4 {Trades light-squared bishops and takes the sting out of White's kingside attack. @c4e2}`,
      },
    ],
  },
  {
    id: 'najdorf',
    title: 'Najdorf',
    about: 'The choice of Fischer and Kasparov: flexible, but a lot to remember',
    lines: [
      {
        id: 'najdorf-be2',
        name: 'Classical 6.Be2',
        side: 'b',
        sys: ['Najdorf'],
        goal: 'Understand why ...a6 is followed by ...e5',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3
    a6 {The Najdorf. It keeps White's knights and bishop off b5 and prepares ...b5. @b5}
    Be2 {A positional choice.}
    e5 {Takes the center and chases the knight. This works because ...a6 has already covered b5. The price is a weaker d5 square. @e5d4 @d5}
    Nb3 {The main retreat.}
    Be7 {Develops and prepares to castle.}
    O-O O-O {The king is safe, so the middlegame plans can begin.}
    Be3 Be6 {Covers d5 and prepares ...d5. If Black gets ...d5 in safely, the position is usually equal or better. @e6d5}`,
      },
      {
        id: 'najdorf-english',
        name: 'English Attack 6.Be3',
        side: 'b',
        sys: ['Najdorf'],
        goal: 'Meet the setup you will see most: Be3, f3, Qd2, O-O-O and g4',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
    Be3 {White plans to castle long and push the kingside pawns.}
    e5 {Chases the knight at once. @e5d4}
    Nb3 Be6 {Covers d5 and c4. @e6d5 @e6c4}
    f3 {Supports e4 and prepares g4.}
    Be7 {Finish developing first.}
    Qd2 O-O {Black allows the attack, because Black's own queenside attack is just as fast.}
    O-O-O Nbd7 {The knight supports ...b5 and can go to b6. @d7b6}
    g4 {Threatens g5, chasing the knight. @g4g5}
    b5 {Counterattack at once. If g5 comes, ...b4 hits the c3 knight in return. @b5b4}`,
      },
    ],
  },
  {
    id: 'bg5',
    title: 'Najdorf 6.Bg5 in depth',
    about: 'Start with the main line, then choose between 7...Be7 and the Poisoned Pawn 7...Qb6',
    guide: [
      [
        'What White wants',
        '6.Bg5 leans on the f6 knight, then 7.f4 prepares e5. White usually castles long and pushes g4-g5 or f4-f5. Ask yourself every move: if White plays e5 now, what do I lose?',
      ],
      [
        'Choose 7...Be7 when',
        'you want a plan you can understand: control e5 with ...Qc7 and ...Nbd7, then push ...b5. The risk is that your king stays in the center for a long time.',
      ],
      [
        'Choose 7...Qb6 when',
        'you are ready to learn long theory. Black takes on b2 and then has to survive an attack. One slip can lose, but if you survive you are ahead in material.',
      ],
      [
        'A move order to respect',
        "After 7...Be7 8.Qf3, do not rush 8...b5?, because 9.e5 opens the queen's line from f3 to the a8 rook while attacking the f6 knight. Play ...Qc7 first.",
      ],
      [
        "White's usual sacrifices",
        'Bxe6 or Nxe6 opens lines around e6, Bxb5 opens the queenside, and Nd5 opens the e-file toward your king. Before every move, count the defenders of e6, b5 and d5.',
      ],
      [
        "e5 is the heart of Black's position",
        "When a black knight sits firmly on e5, White's attack often stalls. That is why ...Ne5 appears in both 13...Bxg5+ and 10.Bd3 h6.",
      ],
    ],
    lines: [
      {
        id: 'najdorf-bg5',
        name: 'Main line to 13.f5',
        side: 'b',
        sys: ['Najdorf', 'Main line'],
        goal: 'Get the first 13 moves in the right order before the lines split',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
    Bg5 {Threatens to damage the pawns with Bxf6. @g5f6}
    e6 {Not ...e5 this time: d5 would become too weak once White trades on f6. This move lets the queen recapture on f6. @d8f6}
    f4 {Threatens e5, hitting the pinned knight. @f4e5 @e4e5}
    Be7 {Breaks the pin. If White plays e5, the knight can now move.}
    Qf3 {Supports e4, prepares to castle long and looks down the diagonal at b7 and a8. @f3a8}
    Qc7 {Controls e5 and takes the c-file. Always play this before ...b5. @c7e5 @c7c3}
    O-O-O Nbd7 {Another guard for e5, and ready to recapture on f6 with a knight. @d7e5 @d7f6}
    g4 {White launches the pawn storm. This is the most common move; the other is 10.Bd3.}
    b5 {Black attacks on the queenside. Do not castle short yet, as that walks into the pawn storm. @b5b4}
    Bxf6 {Trades first so that g5 comes with tempo.}
    Nxf6 {Recapture with the knight and the pawn structure stays healthy.}
    g5 Nd7 {The knight retreats and eyes c5 and e5. @d7c5 @d7e5}
    f5 {White hits e6 and opens lines toward the king. Black has two choices: 13...Nc5 keeps the structure, 13...Bxg5+ takes a pawn. @f5e6}`,
      },
      {
        id: 'bg5-nc5',
        name: '13...Nc5',
        side: 'b',
        sys: ['Najdorf', 'Main line', 'Keep the pawn structure'],
        cue: 'Najdorf › Main line 7...Be7 › 13...Nc5',
        goal: 'Defend e6 with the knight, then meet f6 calmly',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 g4 b5 Bxf6 Nxf6 g5 Nd7 f5
    Nc5 {Adds a defender to e6 and attacks e4, while preparing ...b4 against the c3 knight. @c5e6 @c5e4}
    f6 {White tears open the kingside and hits the bishop. @f6e7}
    gxf6 {Black has to take, or the f6 pawn captures a piece.}
    gxf6 Bf8 {The bishop goes home. It looks passive, but it guards g7, the square White's rook wants. The black king stays on e8 or goes to the queenside. @f8g7}
    Rg1 {Takes the g-file, aiming for Rg7. @g1g7}
    Bd7 {Develops, defends b5 and e6, and clears the way to castle long. @d7b5 @d7e6}`,
      },
      {
        id: 'bg5-bxg5',
        name: '13...Bxg5+',
        side: 'b',
        sys: ['Najdorf', 'Main line', 'Take the pawn, then hold e5'],
        cue: 'Najdorf › Main line 7...Be7 › 13...Bxg5+',
        goal: 'Take a pawn with check, then win the e5 square with tempo',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 g4 b5 Bxf6 Nxf6 g5 Nd7 f5
    Bxg5+ {Takes a pawn and checks the king on c1. Black gains a pawn and a tempo, but opens the g-file for White. @g5c1}
    Kb1 Ne5 {The knight takes e5 and hits the queen on f3. @e5f3}
    Qh5 {The queen attacks the g5 bishop and eyes f7. @h5g5 @h5f7}
    Qe7 {Defends the g5 bishop, e6 and f7 in one move. 15...Qd8 is the other common choice. @e7g5 @e7e6}
    Nxe6 {White trades the knight to open the center.}
    Bxe6 {Recaptures and completes the minor-piece development.}
    fxe6 g6 {Chases the queen before dealing with the e6 pawn. The timing matters. @g6h5}
    exf7+ Kxf7 {The king takes, and will step to g7 behind solid cover. @f7g7}
    Qe2 Kg7 {The king is safe. Black has a strong knight on e5, while White gets d5 for a knight, for example 20.Nd5 Qd8. @g7 @e5}`,
      },
      {
        id: 'bg5-bd3',
        name: '10.Bd3 h6',
        side: 'b',
        sys: ['Najdorf', 'Main line'],
        goal: 'Hit back with ...h6 and ...g5 to win the e5 square',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 
    Bd3 {White develops quickly, preparing Rhe1 and a sacrifice on d5 or b5.}
    h6 {First ask the bishop whether it will trade or retreat. @h6g5}
    Bh4 {Keeps the pressure on the f6 knight.}
    g5 {Offers a pawn to drag the f4 pawn away from e5. @g5f4 @e5}
    fxg5 Ne5 {The knight lands on e5 and hits the queen. This is the point of ...g5. @e5f3}
    Qe2 Nfg4 {Escapes the g5 pawn and takes over the kingside with two knights. @g4 @e5}
    Nf3 {Challenges the e5 knight.}
    hxg5 {Wins the pawn back, attacks the h4 bishop and opens the h-file for the rook. @g5h4 @h8h4}
    Bg3 Bd7 {The minor pieces are out. Black can castle long or attack down the c-file. @a8c8}`,
      },
      {
        id: 'bg5-poison-e5',
        name: 'Poisoned Pawn 10.e5',
        side: 'b',
        sys: ['Najdorf', 'Poisoned Pawn'],
        goal: "Take the pawn, then break up White's center before you get mated",
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 
    Qb6 {The Poisoned Pawn. It attacks b2 and d4 at the same time. @b6b2 @b6d4}
    Qd2 {White gives up the pawn for speed.}
    Qxb2 {Black can take because the queen can still retreat to a3. If White had played 8.a3 instead, taking would lose the queen. @b2a3}
    Rb1 Qa3 {The queen's main retreat, still pressing the c3 knight. @a3c3}
    e5 {White's try for a win. @e5f6}
    h6 {Makes the bishop commit before the center opens. @h6g5}
    Bh4 dxe5 {Opens the center and removes the pawn that cramps Black.}
    fxe5 Nfd7 {Avoids the pawn and attacks e5. @d7e5}
    Ne4 {White eyes d6 and f6. @e4d6 @e4f6}
    Qxa2 {Takes a second pawn and attacks the b1 rook. @a2b1}
    Rd1 Qd5 {The queen comes back to defend the center, attacking e4 and e5. @d5e4 @d5e5}
    Qe3 {Defends the e4 knight.}
    Qxe5 {Takes a third pawn. Black is three pawns up but far behind in development.}
    Be2 Bc5 {Develops and presses the d4 knight, which shields the queen on e3. @c5d4}`,
      },
      {
        id: 'bg5-poison-f5',
        name: 'Poisoned Pawn 10.f5',
        side: 'b',
        sys: ['Najdorf', 'Poisoned Pawn'],
        goal: 'Trade the central knight, then keep the queen and bishop away from your king',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 Qd2 Qxb2 Rb1 Qa3
    f5 {White hits e6 to open the f-file and the diagonals toward the king. @f5e6}
    Nc6 {Develops and offers to trade the d4 knight, which weakens the attack. @c6d4}
    fxe6 fxe6 {Recapture with the pawn to keep control of d5. @e6d5}
    Nxc6 bxc6 {The c6 pawn helps cover d5 and b5. @c6d5}
    e5 {Offers another pawn to free e4 for the knight.}
    dxe5 {Accept it, rather than let the e5 pawn attack the f6 knight.}
    Bxf6 gxf6 {Recapture with the pawn, covering e5 and g5.}
    Ne4 {The knight eyes f6 and d6. @e4f6 @e4d6}
    Be7 {Defends f6 and d6. @e7f6 @e7d6}
    Be2 {Threatens Bh5+ to disturb the black king. @e2h5}
    h5 {Closes h5 at once. Black is ahead in material, but the king has to stay in the center. @h5}`,
      },
      {
        id: 'bg5-nb3',
        name: '8.Nb3 sidesteps the Poisoned Pawn',
        side: 'b',
        sys: ['Najdorf', 'Poisoned Pawn'],
        goal: "Return to the main-line setup with White's knight misplaced",
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 
    Nb3 {Defends b2, but the knight leaves the center.}
    Be7 {Breaks the pin as usual.}
    Qf3 Nbd7 {Controls e5 and is ready to recapture on f6. @d7e5 @d7f6}
    O-O-O Qc7 {The same setup as the main line, but without a white knight on d4, so an attack on e6 is harder. Next comes ...b5. @b7b5}`,
      },
      {
        id: 'bg5-a3',
        name: '8.a3 queen trap',
        side: 'b',
        sys: ['Najdorf', 'Poisoned Pawn'],
        goal: 'Know that this time you must not take on b2',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 
    a3 {A trap. After 8...Qxb2?? 9.Na4 the queen has no escape, because the a3 pawn and the a1 rook cover every exit. @c3a4 @b2}
    Nc6 {Do not take. Develop and attack the d4 knight together with the queen. @c6d4 @b6d4}`,
      },
    ],
  },
  {
    id: 'sveshnikov',
    title: 'Sveshnikov',
    about: 'Accept a weak d5 square in return for active pieces',
    lines: [
      {
        id: 'sveshnikov-nd5',
        name: 'Main line 9.Nd5',
        side: 'b',
        sys: ['Sveshnikov'],
        goal: 'Trade the bishop, then plan ...Bg5 and ...f5',
        pgn: `e4 c5 Nf3
    Nc6 {This time develop the knight instead of playing ...d6. @c6d4}
    d4 cxd4 {Trades a wing pawn for a center pawn and half-opens the c-file for the rook. @c5d4} Nxd4 Nf6 {Attacks e4. @f6e4}
    Nc3 e5 {The key move of this line. It chases the knight and accepts a permanently weak d5. @d5}
    Ndb5 {Threatens Nd6+. @b5d6}
    d6 {Covers d6.}
    Bg5 {Wants to take the f6 knight and claim d5. @g5f6}
    a6 {Sends the knight back to the edge. @a6b5}
    Na3 {The a3 knight is far away. That is Black's compensation. @a3}
    b5 {Threatens ...b4, forking two knights. @b5b4}
    Nd5 Be7 {Breaks the pin and keeps the pawns intact.}
    Bxf6 Bxf6 {Black has the bishop pair.}
    c3 {Lets the a3 knight come back through c2.}
    O-O {The king is safe and the f8 rook is ready to support ...f5. @f7f5}
    Nc2 {The knight is going to b4 or e3 to control d5.}
    Bg5 {Covers e3 and clears the way for ...f5. @g5e3 @f7f5}`,
      },
      {
        id: 'sveshnikov-bxf6',
        name: '9.Bxf6 gxf6',
        side: 'b',
        sys: ['Sveshnikov'],
        goal: 'Damaged pawns, but you get ...f5 and the bishop pair',
        pgn: `e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5
    Bxf6 {White doubles the f-pawns.}
    gxf6 {Take with the pawn. After 9...Qxf6? 10.Nd5 the knight hits the queen and threatens Nc7+. @d5c7}
    Nd5 {The knight sits on its best square. @d5}
    f5 {Uses the doubled pawn to break White's center. @f5e4}
    Bd3 Be6 {Challenges the d5 knight. @e6d5}
    O-O Bxd5 {Trades off White's best knight.}
    exd5 Ne7 {Targets the d5 pawn. Black's central e- and f-pawns are ready to advance. @e7d5}`,
      },
    ],
  },
  {
    id: 'e6',
    title: 'Taimanov and Kan',
    about: '2...e6: a flexible setup with less theory than the Najdorf',
    lines: [
      {
        id: 'taimanov',
        name: 'Taimanov',
        side: 'b',
        sys: ['Taimanov'],
        goal: 'A queen on c7 and a bishop on b4 press along the c-file',
        pgn: `e4 c5 Nf3
    e6 {Opens the way for the f8 bishop and covers d5. @e6d5}
    d4 cxd4 {Trades a wing pawn for a center pawn and half-opens the c-file for the rook. @c5d4} Nxd4 Nc6 {The Taimanov. It attacks the d4 knight. @c6d4}
    Nc3 Qc7 {Controls e5 and takes the c-file. @c7e5}
    Be3 a6 {Stops Nb5 and Ndb5. @b5}
    Qd2 Nf6 {Develops and attacks e4.}
    O-O-O Bb4 {Pins the c3 knight, which weakens e4. @b4c3}
    f3 {Supports e4.}
    Ne5 {The knight eyes c4. @e5c4}
    Nb3 b5 {Expands on the queenside and supports c4. @b5c4}`,
      },
      {
        id: 'kan',
        name: 'Kan (Hedgehog)',
        side: 'b',
        sys: ['Kan'],
        goal: 'Set up the hedgehog and wait to strike with ...b5 or ...d5',
        pgn: `e4 c5 Nf3 e6 d4 cxd4 Nxd4
    a6 {The Kan. It does not yet show where the knight is going. @b5}
    Bd3 {White keeps the option of c4.}
    Nf6 {Attacks e4 and makes White find a defense. @f6e4}
    O-O Qc7 {Controls e5 and stops the e5 push. @c7e5}
    Qe2 d6 {A wall of pawns on a6, d6 and e6 that is hard to break. @d6 @e6 @a6}
    c4 {The Maroczy Bind, controlling d5. @c4d5}
    g6 {The bishop goes to g7 to press on the long diagonal.}
    Nc3 Bg7 {Eyes d4. @g7d4}
    Rd1 O-O {Black has less space but no weaknesses, and waits for the right moment to play ...b5 or ...d5.}`,
      },
    ],
  },
  {
    id: 'anti',
    title: 'Anti-Sicilians',
    about: 'When White avoids 2.Nf3 and 3.d4, which happens a lot in real games',
    lines: [
      {
        id: 'alapin',
        name: 'Alapin 2.c3',
        side: 'b',
        cue: 'respond to what White plays',
        goal: "Answer with ...Nf6 at once, because White's knight cannot use c3",
        pgn: `e4 c5
    c3 {White wants a center with d4 and e4. @c3d4}
    Nf6 {Attacks e4 at once. White cannot defend with Nc3 because the pawn is in the way. @f6e4}
    e5 Nd5 {The knight sits in the center. White can chase it with c4, but that weakens d4. @d5}
    d4 cxd4 {Opens the center.}
    Nf3 Nc6 {Develops and presses d4. @c6d4}
    cxd4 d6 {Hits the e5 pawn. @d6e5}
    Bc4 Nb6 {Retreats and attacks the bishop. @b6c4}
    Bb5 dxe5 {Trades off the cramping pawn.}
    Nxe5 Bd7 {Breaks the pin on the c6 knight. Black is equal and has a target: the isolated d4 pawn. @d4}`,
      },
      {
        id: 'smith-morra',
        name: 'Smith-Morra Gambit',
        side: 'b',
        sys: ['Solid Smith-Morra'],
        cue: 'accept the gambit and set up with ...d6',
        goal: 'Take the pawn, then finish developing and do not get greedy',
        pgn: `e4 c5
    d4 cxd4 {Safe to take.}
    c3 {Offers a pawn for speed.}
    dxc3 {Accepts. If you do not want to face an attack, 3...Nf6 goes back to the Alapin.}
    Nxc3 {White is two moves ahead in development.}
    Nc6 {Develop first.}
    Nf3 d6 {Stops e5. @d6e5}
    Bc4 e6 {Closes the c4 bishop's diagonal. @e6}
    O-O Nf6 {Presses e4 and prepares to castle. It is safe because ...d6 already covers e5. @f6e4}
    Qe2 {Clears d1 for the rook.}
    Be7 {Prepares to castle and shields the d8 queen from a rook on d1.}
    Rd1 {The rook faces the queen and threatens e5. @d1d6 @e4e5}
    e5 {Stops White's e5 push for good. @e5}
    Be3 O-O {Black has castled and is still a pawn up.}`,
      },
      {
        id: 'grand-prix',
        name: 'Grand Prix Attack',
        side: 'b',
        cue: 'respond to what White plays',
        goal: 'Stop the f4-f5 attack with ...e6 and ...Nge7',
        pgn: `e4 c5 Nc3 Nc6 {Controls d4. @c6d4}
    f4 {White will attack the kingside with f5. @f4f5}
    g6 {The bishop goes to g7, where it also protects the king.}
    Nf3 Bg7 {Takes the long diagonal. @g7d4}
    Bc4 {Eyes f7. @c4f7}
    e6 {Closes the diagonal and prepares ...Nge7 and ...d5. @e6d5}
    f5 {Offers a pawn to open lines.}
    Nge7 {No need to take. Develop and cover f5. @e7f5}
    fxe6 dxe6 {Recaptures and opens lines for the c8 bishop and the queen.}
    O-O O-O {The king is safe before the f-file opens fully.}
    d3 Nd4 {The knight lands in the center and Black is comfortable. @d4}`,
      },
      {
        id: 'closed',
        name: 'Closed Sicilian',
        side: 'b',
        cue: 'respond to what White plays',
        goal: 'White attacks slowly on the kingside, so Black expands on the queenside',
        pgn: `e4 c5 Nc3 Nc6 {Controls d4. @c6d4}
    g3 {White keeps the center closed.}
    g6 {Prepares a g7 bishop to contest the center from the long diagonal. @g7d4}
    Bg2 Bg7 {The bishop is on the long diagonal and controls d4. @g7d4}
    d3 d6 {Covers e5 and opens the way for the c8 bishop. @d6e5}
    f4 {Prepares a kingside attack.}
    e6 {Prepares ...Nge7, which keeps the g7 bishop's diagonal open and covers f5. @e7f5}
    Nf3 Nge7 {Ready for f5. @e7f5}
    O-O O-O {Castle first, then expand on the queenside.}
    Be3 {Prepares d4. @e3d4}
    Nd4 {Blocks d4 before White can push. Next come ...Rb8 and ...b5. @b7b5}`,
      },
      {
        id: 'moscow',
        name: 'Moscow 3.Bb5+',
        side: 'b',
        cue: 'the 2...d6 system',
        goal: 'The standard answer if you play 2...d6 (Dragon or Najdorf)',
        pgn: `e4 c5 Nf3 d6
    Bb5+ {White avoids Open Sicilian theory. @b5e8}
    Bd7 {The simplest and most solid reply.}
    Bxd7+ Qxd7 {Take with the queen to keep c6 for the knight. @b8c6}
    O-O Nc6 {The knight takes the square you saved for it and controls d4 and e5. @c6d4 @c6e5}
    c3 {Prepares d4.}
    Nf6 {Attacks e4. @f6e4}
    Re1 e6 {Prepares ...d5. @e6d5}
    d4 cxd4 {Trade first, so ...d5 can follow without leaving the c-pawn hanging.}
    cxd4 d5 {The central counterstrike comes just in time. @d5e4}
    e5 Ne4 {The knight takes a strong square and the game is balanced. @e4}`,
      },
      {
        id: 'rossolimo',
        name: 'Rossolimo 3.Bb5',
        side: 'b',
        cue: 'the 2...Nc6 system',
        goal: 'The answer if you play 2...Nc6 (Sveshnikov)',
        pgn: `e4 c5 Nf3 Nc6
    Bb5 {Threatens to double the pawns on c6. @b5c6}
    g6 {Prepares a bishop on g7.}
    Bxc6 dxc6 {Take with the d-pawn to open the c8 bishop. @c8g4}
    d3 Bg7 {The bishop on the long diagonal is Black's main asset in this line. @g7d4}
    h3 {Stops ...Bg4.}
    Nf6 {Develops, attacks e4 and prepares to castle. @f6e4}
    Nc3 O-O {Castle first, then arrange the pawns.}
    Be3 b6 {Defends c5. @b6c5}
    Qd2 e5 {Closes the center and controls d4. The bishop pair is Black's long-term asset. @e5d4}`,
      },
    ],
  },
  {
    id: 'traps',
    title: 'Traps and tactics',
    about: 'Practice spotting winning shots, and learn what Black must avoid',
    lines: [
      {
        id: 'siberian',
        name: 'Siberian Trap',
        side: 'b',
        sys: ['Siberian Trap'],
        cue: 'accept the gambit and set the Siberian Trap',
        goal: 'Checkmate a careless Smith-Morra player',
        pgn: `e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3
    e6 {Closes the c4-f7 diagonal and keeps c7 free for the queen. @e6}
    Bc4
    Qc7 {The queen looks down the diagonal at h2. @c7h2}
    O-O Nf6 {The knight is on its way to g4. @f6g4}
    Qe2
    Ng4 {Sets the trap and threatens ...Nd4. @g4h2 @c6d4}
    h3 {A losing mistake. It looks like it chases the knight, but it loses at once.}
    Nd4 {Attacks the queen and hits the f3 knight, the defender of h2. @d4e2 @d4f3}
    Nxd4 {Taking the knight leaves nobody guarding h2.}
    Qh2# {Checkmate. @h2g1}`,
      },
      {
        id: 'qa5',
        name: '4.Nxe5 loses a knight',
        side: 'b',
        sys: ['Bait with ...e5'],
        cue: 'tempt White into taking the e5 pawn',
        goal: 'Use ...Qa5+ to attack two things at once',
        pgn: `e4 c5 d4 cxd4 Nf3
    e5 {Tempts White to take the pawn.}
    Nxe5 {White should not take.}
    Qa5+ {Checks and attacks the e5 knight at the same time. @a5e1 @a5e5}
    Nc3 {Blocks the check but still loses material.}
    dxc3 {Black simply takes on c3, because the d4 pawn is still there.}`,
      },
      {
        id: 'exchange-sac',
        name: 'Exchange sacrifice on c3',
        side: 'b',
        sys: ['Dragon'],
        goal: "The Dragon's signature tactic",
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8 Bb3 Ne5
    Bh6 {White hurries to trade bishops.}
    Bxh6 {Lures the queen away from d2, where it defended c3.}
    Qxh6 Rxc3 {Gives up a rook for a knight to wreck the pawns in front of White's king. @c3 @c1}
    bxc3 Qa5 {The queen goes after c3 and a2, and Black has full compensation. @a5c3 @a5a2}`,
      },
      {
        id: 'dragon-ng4',
        name: 'Never 6...Ng4 in the Dragon',
        side: 'w',
        goal: 'Play White and punish this mistake',
        pgn: `e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3
    Ng4 {It looks like Black can trade the bishop, but it is a mistake.}
    Bb5+ {Check at once. @b5e8}
    Bd7 {7...Nc6 8.Nxc6 bxc6 9.Bxc6+ also loses material.}
    Qxg4 {Wins a knight for free: the d7 bishop is pinned to the king and cannot recapture. @b5e8 @g4}`,
      },
      {
        id: 'nd6-mate',
        name: 'Checkmate in 6 moves',
        side: 'w',
        goal: 'See how dangerous the d6 square can be',
        pgn: `e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5
    Nf5 {The knight eyes d6. @f5d6}
    Nge7 {Takes away the king's escape square and blocks the f8 bishop, which was guarding d6.}
    Nd6# {Smothered mate: the king is boxed in by its own pieces. @d6e8}`,
      },
      {
        id: 'fischer-reshevsky',
        name: 'Fischer–Reshevsky 1958',
        side: 'w',
        goal: 'Fischer wins the queen in 12 moves through the e6 square',
        pgn: `e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 O-O Bb3
    Na5 {The knight goes to the edge and leaves e5 to White.}
    e5 {Chases the f6 knight. @e5f6}
    Ne8 {The wrong retreat: the king and queen are now cramped.}
    Bxf7+ {Sacrifices the bishop to drag the king out. @f7g8}
    Kxf7 {After 10...Rxf7 11.Ne6 the queen has nowhere to go either.}
    Ne6 {The d8 queen has no escape. @e6d8}
    dxe6 {11...Kxe6 12.Qd5+ Kf5 13.g4+ leads to mate.}
    Qxd8 {White has won the queen.}`,
      },
    ],
  },
];
if (typeof module !== 'undefined') module.exports = COURSE;
