// The opening library. To add an opening: write its lessons in a new file (same format as course.js in this folder),
// load that file in index.html before this one, and add an entry here. Lesson ids must be unique across all openings.
const OPENINGS = [
  {
    id: 'sicilian',
    title: 'Sicilian Defense',
    moves: 'e4 c5',
    side: 'b',
    units: COURSE,
    about:
      'Black fights for a win from move one. Dragon, Najdorf, Sveshnikov, Taimanov, Kan, Anti-Sicilians and traps.',
    order: [
      [
        'Week 1',
        'Open Sicilian and both Dragon lessons. Practice until you can play them without hints.',
      ],
      [
        'Week 2',
        'Alapin, Smith-Morra, Moscow, Closed and Grand Prix, because they come up often in real games.',
      ],
      ['Week 3', 'All the traps, then use Random mix and aim for 8 out of 10 in the quiz.'],
      ['Week 4', 'Add one more line: Najdorf, Sveshnikov, Taimanov or Kan.'],
    ],
    ideas: [
      [
        'The c-file belongs to Black',
        'After ...cxd4 Black has a half-open c-file. Put a rook on c8 and use c4 as an outpost for a knight or bishop.',
      ],
      [
        '...d5 is the goal',
        'If Black gets ...d5 in without losing anything, the game is usually equal at once. That is why White keeps guarding d5. Before you push, count the attackers and defenders of that square.',
      ],
      [
        'Push ...b5-b4 to chase the c3 knight',
        "The c3 knight controls both e4 and d5. Once it is chased away, White's center gets weaker. The plan works in the Najdorf, Taimanov and Kan.",
      ],
      [
        'Sacrifice the rook on c3',
        "...Rxc3 gives a rook for a knight to wreck the king's pawn cover or win the e4 pawn. Look for it whenever White castles long.",
      ],
      [
        "Watch for White's sacrifices",
        'The danger squares are e6, d5, b5 and f7. While your king is still on e8, check Bxe6, Nd5 and Bxb5 before every move.',
      ],
      [
        'Opposite castling: be quick',
        'Do not spend moves only on defense. Compare who will open lines to the enemy king first, and do not move the pawns in front of your own king without a reason.',
      ],
    ],
  },
];
