// Shows the parts of the page around the board: menu, panel, buttons, messages and the card at the end of a game.
// Draws only what it is given and reports what the user does through bind(). Knows nothing about the state.
globalThis.ChessApp ??= {};

ChessApp.ui = (() => {
  const { colorName, escapeHtml } = ChessApp.utils;
  const { pieceSvg, gradeBadge, shortScore } = ChessApp.boardView;
  const $ = (id) => document.getElementById(id);

  // ---------- pieces of HTML ----------

  const icon = (shape) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
  // Icons of the round buttons, by button ID
  const ICONS = {
    xfirst: icon('<path d="M6 5v14M18 5l-8 7 8 7"/>'),
    xprev: icon('<path d="M15 5l-7 7 7 7"/>'),
    xnext: icon('<path d="M9 5l7 7-7 7"/>'),
    xlast: icon('<path d="M18 5v14M6 5l8 7-8 7"/>'),
    xflip: icon('<path d="M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4"/>'),
  };

  // style: '', 'go' (green) or 'go big'
  const button = (id, text, style = '', isDisabled) =>
    `<button class="b ${style}" id="${id}" ${isDisabled ? 'disabled' : ''}>${text}</button>`;
  const iconButton = (id, name, isDisabled) =>
    `<button class="b i" id="${id}" aria-label="${name}" title="${name}" ${isDisabled ? 'disabled' : ''}>${ICONS[id]}</button>`;
  const toggle = (id, isOn, title, about) =>
    `<label class="sw"><span>${title}<small>${about}</small></span><input type="checkbox" role="switch" id="${id}" ${isOn ? 'checked' : ''}></label>`;

  // ---------- menu ----------

  // section: the menu entry to mark, 'play', 'review' or 'openings'
  function showMode(mode, section) {
    document.body.dataset.mode = mode; // the style sheet depends on it
    for (const name of ['play', 'review', 'openings']) {
      const link = $('s-' + name);
      if (name === section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  // ---------- panel ----------

  function clearPanel() {
    for (const id of ['say', 'extra', 'moves', 'nav']) $(id).innerHTML = '';
    showTabs([]);
  }

  // back: where the back button leads, or nothing to hide it
  function showHeader(title, subtitle, back) {
    $('name').textContent = title;
    $('goal').textContent = subtitle || '';
    $('back').hidden = !back;
    $('back').dataset.to = back || '';
  }

  // tabs: [[name, text], ...]
  function showTabs(tabs, current) {
    $('tabs').hidden = !tabs.length;
    $('tabs').innerHTML = tabs
      .map(
        ([name, text]) =>
          `<button data-tab="${name}" aria-pressed="${name === current}">${text}</button>`,
      )
      .join('');
  }

  // The speech bubble. options: {c: grade of the move, ev: score, bad: true for a problem}
  function showMessage(title, text, { c: grade, ev: score, bad } = {}) {
    const chip = score
      ? `<span class="chip ${score.cp >= 0 ? 'w' : ''}">${shortScore(score)}</span>`
      : '';
    $('say').innerHTML =
      `<div class="ava">${pieceSvg({ type: 'n', color: 'w' })}</div><div class="bub ${bad ? 'bad' : ''}">` +
      `<b>${grade ? gradeBadge(grade) : ''}<span>${escapeHtml(title)}</span>${chip}</b>${escapeHtml(text || '')}</div>`;
  }

  // Grades worth a symbol in the move list
  const LISTED_GRADES = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'];

  // current: how many moves were played in the shown position, gradeOf(index): grade or nothing
  function showMoves(moves, current, gradeOf, isDisabled) {
    const moveHtml = (index) => {
      if (!moves[index]) return '';
      const grade = gradeOf?.(index);
      const symbol = LISTED_GRADES.includes(grade) ? gradeBadge(grade) : '';
      return `<button data-p="${index + 1}" class="${index + 1 === current ? 'on' : ''}" ${isDisabled ? 'disabled' : ''}>${moves[index].san}${symbol}</button>`;
    };
    let html = '';
    for (let i = 0; i < moves.length; i += 2)
      html += `<div><span>${i / 2 + 1}.</span>${moveHtml(i)}${moveHtml(i + 1)}</div>`;
    const list = $('moves');
    list.innerHTML = html;
    const shown = list.querySelector('.on');
    list.scrollTop = shown ? shown.offsetTop - list.offsetTop - 50 : 0;
  }

  // What the current screen needs between the message and the moves. Returns the element with the content.
  function showContent(html) {
    $('extra').innerHTML = html;
    return $('extra');
  }
  // Drawing replaces the content, so the control the user was on gets the focus back
  function focusContent(selector, options) {
    $('extra').querySelector(selector)?.focus(options);
  }
  function showButtons(html) {
    $('nav').innerHTML = html;
  }

  function scrollToTop() {
    $('body').scrollTop = 0;
  }
  function keepScroll(redraw) {
    const top = $('body').scrollTop;
    redraw();
    $('body').scrollTop = top;
  }

  function showPromotion() {
    const choices = [
      ['q', 'Queen'],
      ['r', 'Rook'],
      ['b', 'Bishop'],
      ['n', 'Knight'],
      ['', 'Cancel'],
    ];
    showContent(
      '<p class="cap2">Promote the pawn to</p><div class="opts small">' +
        choices.map(([piece, name]) => `<button data-q="${piece}">${name}</button>`).join('') +
        '</div>',
    );
  }

  // ---------- messages that need attention ----------

  // problem: why the last save failed ('full' or 'blocked'), or '' to remove the notice
  function showSaveProblem(problem) {
    const reasons = {
      full: "This browser's storage is full. Free some space, then make another move or change to try again.",
      blocked:
        'This browser does not let the site store data. Allow site data for this page, or leave private browsing.',
    };
    $('notice').hidden = !problem;
    $('notice').innerHTML = problem
      ? `<b>Not saved</b> You can keep playing, but recent changes will be lost when you close or reload this page. ${reasons[problem]}`
      : '';
  }

  let confirming = ''; // ID of the button that waits for a second click

  // Returns true on the second click. The first one only shows the question for 3 seconds.
  function isConfirmed(clicked, question) {
    const { id, textContent: text } = clicked;
    if (confirming === id) {
      confirming = '';
      return true;
    }
    confirming = id;
    clicked.textContent = question;
    setTimeout(() => {
      confirming = '';
      if ($(id)) $(id).textContent = text;
    }, 3000);
    return false;
  }

  // ---------- the card at the end of a game ----------

  const isCardOpen = () => !$('card').hidden;
  function hideCard() {
    $('card').hidden = true;
  }
  // end: how the game ended or '', winner: 'w', 'b' or '', you: your color or '' for two players,
  // error: why the review failed, canReview: the game is long enough
  function showCard({ end, winner, you, error, canReview }) {
    let title = 'Game finished';
    if (end && !winner) title = 'Draw';
    else if (end && you) title = winner === you ? 'You won!' : 'You lost';
    else if (end) title = colorName(winner) + ' won';
    const text = error
      ? escapeHtml(error)
      : (end ? end + '. ' : '') +
        (canReview ? 'See which moves were good and where the game turned.' : '');
    const wasOpen = isCardOpen();
    $('card').hidden = false;
    $('card').innerHTML =
      `<button class="x" id="c-no" aria-label="Close">×</button><h2 id="card-t">${title}</h2>` +
      `<p class="${error ? 'bad' : ''}">${text}</p>` +
      (canReview ? button('c-yes', error ? 'Try again' : 'Game Review', 'go big') : '') +
      '<button class="b" id="c-new">New game</button>';
    if (!wasOpen) ($('c-yes') || $('c-new')).focus({ preventScroll: true });
  }

  // ---------- what the user does ----------

  // handlers: openSection(name), goBack(to), openTab(name), press(buttonId, button), goToMove(number),
  // useContent(event): events of what showContent() added, reviewGame(), closeCard(), newGame(), canStep(), step(by)
  function bind(handlers) {
    document.querySelector('.side').addEventListener('click', (event) => {
      const link = event.target.closest('a[id]');
      if (!link) return;
      event.preventDefault();
      handlers.openSection(link.id.slice(2));
    });
    $('back').addEventListener('click', () => handlers.goBack($('back').dataset.to));
    $('tabs').addEventListener('click', (event) => {
      const name = event.target.dataset.tab;
      if (name) handlers.openTab(name);
    });
    $('nav').addEventListener('click', (event) => {
      const clicked = event.target.closest('button');
      if (clicked) handlers.press(clicked.id, clicked);
    });
    for (const type of ['click', 'input', 'change', 'pointermove', 'pointerout'])
      $('extra').addEventListener(type, handlers.useContent);
    $('moves').addEventListener('click', (event) => {
      const number = event.target.closest('[data-p]')?.dataset.p;
      if (number) handlers.goToMove(+number);
    });
    $('card').addEventListener('click', (event) => {
      const { id } = event.target;
      if (id === 'c-yes') handlers.reviewGame();
      if (id === 'c-no') handlers.closeCard();
      if (id === 'c-new') handlers.newGame();
    });
    addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isCardOpen()) {
        handlers.closeCard();
        return;
      }
      const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!by || event.target.matches?.('input,textarea') || !handlers.canStep()) return;
      handlers.step(by);
      event.preventDefault();
    });
  }

  return {
    button,
    iconButton,
    toggle,
    showMode,
    clearPanel,
    showHeader,
    showTabs,
    showMessage,
    showMoves,
    showContent,
    focusContent,
    scrollToTop,
    keepScroll,
    showButtons,
    showPromotion,
    showSaveProblem,
    isConfirmed,
    showCard,
    hideCard,
    bind,
  };
})();
