// All state of the site. Other files read it as state.name and change it only through the functions below.
// No page code, no engine calls and no saving here.
globalThis.ChessApp ??= {};

ChessApp.state = (() => {
  'use strict';
  const { START_FEN, opponent, buildPath, findEnding } = ChessApp.utils;

  // A game against the computer or between two players.
  // stage: 'setup' or 'on'   bot: index of the opponent, null for two players   you: the user's color
  // at: number of moves shown   over: color that resigned   old: the game before, for "Restore last game"
  // busy: the computer is thinking   fail: engine error   err: review error   review: finished review of this game
  // Records in path also get: isGrading, analyses (before and after the move), grade
  const createGame = (values) => ({
    path: [],
    at: 0,
    flip: false,
    stage: 'setup',
    bot: null,
    you: 'w',
    over: '',
    old: null,
    ...values,
  });

  // stage: 'setup', 'run' or 'done'   from: mode it was opened from, '' for the Review page
  // try: the "Retry" exercise {wait, isSolved, fen, last, msg}, or null
  // analyses, result: the engine results and the graded game, when done
  const createReview = (values) => ({
    stage: 'setup',
    path: [],
    at: 0,
    flip: false,
    try: null,
    text: '',
    err: '',
    deep: false,
    from: '',
    ...values,
  });

  // The user plays White against the lessons. replies: the answers to choose from   job: goes up when work is cancelled
  const createExplore = () => ({ path: [], replies: null, job: 0, wait: null, fail: null });
  const createRound = () => ({ on: false, number: 0, clean: 0, bag: [] });

  const data = {
    mode: 'play', // play, review, hub, op, plans, learn, drill, quiz, mix or white
    options: { vs: true, bot: 1, side: 'w', coach: true, bar: true, hint: false, flip: false },
    play: createGame(),
    review: createReview(), // the review on the screen
    ownReview: null, // the one that belongs to the Review page
    explore: null,

    opening: null,
    lesson: null,
    step: 0, // moves of the lesson shown
    mistakes: 0, // in this run of the lesson
    wrongTries: 0, // at this move
    feedback: null, // [title, text, isBad] after a wrong move
    quiz: null, // {questions, index, score, answer, isRight}
    round: null, // random practice: {on, number, clean: rounds without mistakes, bag: lessons left}

    selected: null, // square of the picked piece
    promotion: null, // [from, to] while the user chooses a piece
    hintLevel: 0, // 0 none, 1 shows the piece, 2 also the target square
    hintMoves: [], // shown on Play: the best move first, then moves about as good
    cardOpen: false, // the "game finished" card was opened by the user
    cardClosedFor: '', // key of the game whose card was closed

    learned: new Set(), // lesson ids
    selectedLessons: new Set(), // lesson ids used in random practice
    bestScores: {}, // opening id -> best quiz score
  };
  data.ownReview = data.review;

  // ---------- questions about the state ----------

  const isAtEnd = () => data.play.at === data.play.path.length;
  const isPractising = () => data.mode === 'drill' || (data.mode === 'mix' && !!data.round?.on);
  // The game that Back and Forward move through, if this mode has one
  function viewedGame() {
    if (data.mode === 'play') return data.play;
    return data.mode === 'review' && data.review.stage !== 'setup' ? data.review : null;
  }
  // The game that the "game finished" card is about
  function playedGame() {
    if (data.mode === 'play' && data.play.stage === 'on') return data.play;
    return data.mode === 'white' ? data.explore : null;
  }
  // Tells apart the ends of games. A new move forgets a closed card, so that the same moves in a new game show it again.
  const gameKey = (mode, game) => mode + game.path.map((m) => m.san).join(' ') + (game.over || '');
  const isCardClosed = () => data.cardClosedFor === gameKey(data.mode, playedGame());
  const lessonPool = () => data.opening.own.filter((l) => data.selectedLessons.has(l.id));

  // ---------- shared ----------

  // Forgets everything that belongs to the position on the board
  function resetBoard() {
    data.selected = data.promotion = data.feedback = null;
    data.cardOpen = false;
    data.hintLevel = data.wrongTries = 0;
    data.hintMoves = [];
  }

  const allowGradingAgain = () => {
    for (const record of data.play.path) if (!record.grade) record.isGrading = false;
  };

  // Marks all running work as dropped. The engine itself is stopped by the caller.
  function cancelWork() {
    data.play.busy = false;
    allowGradingAgain();
    if (data.explore) {
      data.explore.job++;
      data.explore.replies = data.explore.wait = data.explore.fail = null;
    }
    if (data.review.stage === 'run') {
      const setup = createReview({ text: data.review.text, deep: data.review.deep });
      if (data.ownReview === data.review) data.ownReview = setup;
      data.review = setup;
    }
    data.review.try = null;
    data.promotion = null;
  }

  function openScreen(mode) {
    data.quiz = data.round = data.explore = null;
    data.mode = mode;
    resetBoard();
  }

  // Shows the position after this many moves
  function goTo(count) {
    const game = viewedGame();
    const clamp = (max) => Math.max(0, Math.min(max, count));
    if (game) {
      game.try = null;
      game.at = clamp(game.path.length);
      if (game === data.play) faceSideToMove();
    } else data.step = clamp(data.lesson.moves.length);
    resetBoard();
  }

  function flipBoard() {
    const game = viewedGame();
    game.flip = !game.flip;
  }

  const select = (square) => {
    data.selected = square;
  };
  const askPromotion = (from, to) => {
    data.promotion = [from, to];
  };
  function takePromotion() {
    const move = data.promotion;
    data.promotion = null;
    return move;
  }

  // ---------- game against the computer or two players ----------

  // Two players with auto-flip: turn the board to the side to move. Looking back leaves it alone.
  function faceSideToMove() {
    const { play, options } = data;
    if (play.stage !== 'on' || play.bot !== null || !options.flip) return;
    if (!isAtEnd() || findEnding(play)) return;
    play.flip = new Chess(play.path.at(-1)?.fen || START_FEN).turn() === 'b';
  }

  const startsFlipped = () => data.options.vs && data.options.side === 'b';

  const setOption = (name, value) => {
    data.options[name] = value;
  };
  function choosePlayers(againstComputer) {
    data.options.vs = againstComputer;
    data.play.flip = startsFlipped();
  }
  function chooseSide(side) {
    data.options.side = side;
    data.play.flip = side === 'b';
  }

  function startGame() {
    const { vs, side, bot } = data.options;
    const drawn = () => (Math.random() < 0.5 ? 'w' : 'b');
    const you = !vs ? 'w' : side === 'r' ? drawn() : side;
    data.play = createGame({ stage: 'on', bot: vs ? bot : null, you, flip: vs && you === 'b' });
    resetBoard();
  }

  // Only one older game is kept
  function keepAsOld(game) {
    if (game) game.old = null;
    return game;
  }

  function openGameSetup() {
    const old = keepAsOld(data.play.path.length ? data.play : data.play.old);
    data.play = createGame({ old, flip: startsFlipped() });
    resetBoard();
  }

  function restoreOldGame() {
    data.play = data.play.old;
    faceSideToMove();
    resetBoard();
    data.cardClosedFor = gameKey('play', data.play);
  }

  // Shows the next move. record: a new move that replaces everything after this point, or null to replay.
  function playMove(record) {
    const { play } = data;
    if (record) {
      play.path = [...play.path.slice(0, play.at), record];
      data.cardClosedFor = '';
    }
    play.at++;
    faceSideToMove();
    resetBoard();
  }

  function addComputerMove(game, record) {
    const wasAtEnd = game.at === game.path.length;
    game.path.push(record);
    data.cardClosedFor = '';
    if (wasAtEnd) game.at++;
    game.fail = '';
    game.busy = false;
    resetBoard();
  }

  // Against the computer this goes back to the user's turn
  function takeBack() {
    const { play } = data;
    play.path.pop();
    if (play.bot !== null)
      while (play.path.length && play.path.at(-1).color === play.you) play.path.pop();
    play.at = play.path.length;
    faceSideToMove();
    resetBoard();
  }

  function resign() {
    data.play.over = data.play.you;
    data.play.at = data.play.path.length;
    resetBoard();
  }

  const setThinking = (game, thinking) => {
    game.busy = thinking;
  };
  const setGameError = (game, message) => {
    game.fail = message;
  };
  function clearGameError() {
    data.play.fail = '';
    allowGradingAgain();
  }

  const setGrading = (record, running) => {
    record.isGrading = running;
  };
  function setGrade(game, record, analyses, grade) {
    record.analyses = analyses;
    record.grade = grade;
    game.fail = '';
  }

  function showHint(moves) {
    data.hintMoves = moves;
    data.hintLevel = 2;
  }
  function hideHint() {
    data.hintMoves = [];
    data.hintLevel = 0;
  }

  // ---------- the card at the end of a game ----------

  const openCard = () => {
    data.cardOpen = true;
  };
  function closeCard() {
    const game = playedGame();
    data.cardOpen = false;
    if (!game) return;
    data.cardClosedFor = gameKey(data.mode, game);
    game.err = '';
  }

  // ---------- review ----------

  const gameUnderReview = (review) => (review.from === 'play' ? data.play : data.explore);

  // Starts a review and returns it. values: {path, names, from, flip}
  function startReview(values) {
    data.mode = 'review';
    data.quiz = data.round = null;
    if (values.from !== 'white') data.explore = null;
    resetBoard();
    data.review = createReview({
      stage: 'run',
      pct: 0,
      text: data.review.text,
      deep: data.review.deep,
      msg: 'Getting Stockfish ready',
      at: values.path.length,
      ...values,
    });
    if (!data.review.from) data.ownReview = data.review;
    return data.review;
  }
  function setReviewProgress(review, checked, total) {
    review.msg = `Checked ${checked} of ${total} positions`;
    review.pct = Math.round((checked / total) * 100);
  }
  function finishReview(review, analyses, result) {
    Object.assign(review, { analyses: analyses, result: result, stage: 'done', at: 0 });
    if (review.from) gameUnderReview(review).review = review;
    resetBoard();
  }
  function failReview(review, message) {
    if (review.from) gameUnderReview(review).err = message;
    else
      data.review = data.ownReview = createReview({
        text: review.text,
        deep: review.deep,
        err: message,
      });
  }
  // Opens a review that was finished earlier
  function openReview(review) {
    data.mode = 'review';
    data.review = review;
    resetBoard();
  }
  // From an embedded review back to the mode it was opened from
  function leaveReview(from) {
    data.review = data.ownReview;
    data.mode = from;
    resetBoard();
    data.cardClosedFor = gameKey(from, playedGame());
  }
  const showOwnReview = () => {
    data.review = data.ownReview;
  };
  function newReviewSetup() {
    const { text, deep } = data.review;
    data.review = data.ownReview = createReview({ text, deep });
    resetBoard();
  }
  // changes: text, deep or err
  const setReviewInput = (changes) => {
    Object.assign(data.review, changes);
  };
  function startRetry() {
    data.review.try = {};
    resetBoard();
  }
  const updateRetry = (retry, changes) => {
    Object.assign(retry, changes);
  };
  // Continues the reviewed game from the position on the board as a two-player game
  function playFromReview() {
    const { path, at, flip } = data.review;
    const old = keepAsOld(data.play.path.length ? data.play : null);
    const moves = path.slice(0, at).map((m) => m.san);
    data.play = createGame({ stage: 'on', path: buildPath(moves), at, flip, old });
    data.cardClosedFor = gameKey('play', data.play);
    data.review = data.ownReview;
    data.mode = 'play';
  }

  // ---------- lessons ----------

  const setOpening = (opening) => {
    data.opening = opening;
  };
  function startLesson(lesson) {
    data.lesson = lesson;
    data.opening = lesson.opening;
    data.step = data.mistakes = 0;
  }
  function advanceLesson() {
    data.step++;
    resetBoard();
  }
  // More wrong tries give more help
  function countWrongMove() {
    data.mistakes++;
    data.wrongTries++;
    if (data.wrongTries > 1) data.hintLevel = Math.max(data.hintLevel, 1);
    if (data.wrongTries > 2) data.hintLevel = 2;
  }
  const setFeedback = (feedback) => {
    data.feedback = feedback;
  };
  function giveHint() {
    data.hintLevel = Math.min(2, data.hintLevel + 1);
    data.mistakes++;
  }
  const markLearned = (id) => {
    data.learned.add(id);
  };
  function resetProgress() {
    for (const lesson of data.opening.lines) data.learned.delete(lesson.id);
    data.bestScores[data.opening.id] = 0;
  }

  // ---------- random practice ----------

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function openRandomPractice() {
    openScreen('mix');
    data.round = createRound();
    data.step = data.mistakes = 0;
  }
  function selectLesson(id, on) {
    if (on) data.selectedLessons.add(id);
    else data.selectedLessons.delete(id);
  }
  // Every selected lesson comes once before any comes again
  function startNextRound() {
    data.round ??= createRound();
    const { round } = data;
    if (!round.bag.length) {
      round.bag = shuffle(lessonPool());
      const repeats = round.number && round.bag.length > 1 && round.bag.at(-1) === data.lesson;
      if (repeats) round.bag.unshift(round.bag.pop());
    }
    data.mode = 'mix';
    data.lesson = round.bag.pop();
    round.on = true;
    round.number++;
    data.step = data.mistakes = 0;
    resetBoard();
  }
  const countCleanRound = () => {
    data.round.clean++;
  };

  // ---------- quiz ----------

  function startQuiz() {
    openScreen('quiz');
    const questions = shuffle([...data.opening.book.values()].filter((q) => q.index > 2));
    data.quiz = {
      questions: questions.slice(0, 10),
      index: 0,
      score: 0,
      answer: null,
      isRight: false,
    };
  }
  // san: the user's move, or null to see the answer
  function answerQuestion(san) {
    const { quiz } = data;
    quiz.answer = san || '-';
    quiz.isRight = !!san && quiz.questions[quiz.index].accepted.has(san);
    if (quiz.isRight) quiz.score++;
    resetBoard();
  }
  // Returns true if the quiz ended with a new best score
  function nextQuestion() {
    const { quiz, opening, bestScores } = data;
    quiz.index++;
    quiz.answer = null;
    resetBoard();
    const isRecord =
      quiz.index >= quiz.questions.length && quiz.score > (bestScores[opening.id] || 0);
    if (isRecord) bestScores[opening.id] = quiz.score;
    return isRecord;
  }

  // ---------- explore ----------

  function openExplore() {
    openScreen('white');
    data.explore = createExplore();
  }
  function addExploreMove(game, record) {
    game.path.push(record);
    data.cardClosedFor = '';
    resetBoard();
  }
  // changes: replies, wait or fail
  const updateExplore = (game, changes) => {
    Object.assign(game, changes);
  };
  function chooseReply(index) {
    const reply = data.explore.replies[index];
    data.explore.replies = null;
    addExploreMove(data.explore, reply);
  }
  function takeBackExplore() {
    const { path } = data.explore;
    do path.pop();
    while (path.length && path.at(-1).color === 'w');
    resetBoard();
  }
  const setMoveText = (record, text) => {
    record.text = text;
  };

  // ---------- saved data ----------

  // saved: the result of storage.load(). botCount: opponents that exist.
  function restore(saved, { opening, lessons, botCount }) {
    const isBot = (index) =>
      index !== null && index !== '' && Number.isInteger(+index) && index >= 0 && index < botCount;
    data.opening = opening;
    data.lesson = lessons[0];
    data.learned = new Set(saved.learned);
    data.bestScores = saved.bestScores;
    data.selectedLessons = new Set(saved.selected || lessons.map((l) => l.id));
    Object.assign(data.options, saved.options);
    if (!isBot(data.options.bot)) data.options.bot = 1;

    const loadGame = ({ m, bot, you, over, on }) => {
      const path = buildPath(m);
      const isComputerGame = isBot(bot);
      return createGame({
        path,
        at: path.length,
        bot: isComputerGame ? bot : null,
        you: you === 'b' ? 'b' : 'w',
        over: over || '',
        flip: isComputerGame && you === 'b',
        stage: path.length || on ? 'on' : 'setup',
      });
    };
    if (saved.game) {
      data.play = loadGame(saved.game);
      const old = saved.game.old && loadGame(saved.game.old);
      if (old?.path.length) data.play.old = old;
    }
    if (data.play.stage === 'setup') data.play.flip = startsFlipped();
    if (data.play.path.length) data.cardClosedFor = gameKey('play', data.play);
    faceSideToMove();
  }

  const gameToSave = (game) => ({
    m: game.path.map((move) => move.san),
    bot: game.bot,
    you: game.you,
    over: game.over,
    on: game.stage === 'on',
  });
  // What storage.save() needs
  function snapshot() {
    const game = gameToSave(data.play);
    if (data.play.old) game.old = gameToSave(data.play.old);
    return {
      learned: [...data.learned],
      bestScores: data.bestScores,
      selected: [...data.selectedLessons],
      options: data.options,
      game,
    };
  }

  const winner = (game) => {
    if (game.over) return opponent(game.over);
    return findEnding(game) === 'Checkmate' ? game.path.at(-1).color : '';
  };

  const state = {
    isAtEnd,
    isPractising,
    viewedGame,
    playedGame,
    isCardClosed,
    lessonPool,
    winner,

    restore,
    snapshot,
    resetBoard,
    cancelWork,
    openScreen,
    goTo,
    flipBoard,
    select,
    askPromotion,
    takePromotion,

    setOption,
    choosePlayers,
    chooseSide,
    startGame,
    openGameSetup,
    restoreOldGame,
    playMove,
    addComputerMove,
    takeBack,
    resign,
    faceSideToMove,
    setThinking,
    setGameError,
    clearGameError,
    setGrading,
    setGrade,
    showHint,
    hideHint,
    openCard,
    closeCard,

    startReview,
    setReviewProgress,
    finishReview,
    failReview,
    openReview,
    leaveReview,
    showOwnReview,
    newReviewSetup,
    setReviewInput,
    startRetry,
    updateRetry,
    playFromReview,

    setOpening,
    startLesson,
    advanceLesson,
    countWrongMove,
    setFeedback,
    giveHint,
    markLearned,
    resetProgress,
    openRandomPractice,
    selectLesson,
    startNextRound,
    countCleanRound,
    startQuiz,
    answerQuestion,
    nextQuestion,

    openExplore,
    addExploreMove,
    updateExplore,
    chooseReply,
    takeBackExplore,
    setMoveText,
  };
  // state.mode, state.play, ... can be read but not assigned
  for (const name of Object.keys(data))
    Object.defineProperty(state, name, { get: () => data[name], enumerable: true });
  return Object.freeze(state);
})();
