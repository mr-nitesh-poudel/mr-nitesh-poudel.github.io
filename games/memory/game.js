/**
 * Memory Match — plug-and-play game module.
 * Strict CSP & Trusted Types safe: uses api.el(), textContent, replaceChildren(), CSS classes, and data-* attributes.
 */

const SYMBOLS = [
  { char: '●', label: 'Circle' },
  { char: '■', label: 'Square' },
  { char: '▲', label: 'Triangle' },
  { char: '◆', label: 'Diamond' },
  { char: '▼', label: 'Inverted triangle' },
  { char: '★', label: 'Star' },
  { char: '✦', label: 'Four-point star' },
  { char: '⬢', label: 'Hexagon' },
  { char: '⬟', label: 'Pentagon' },
  { char: '✚', label: 'Plus' },
  { char: '✕', label: 'Cross' },
  { char: '◎', label: 'Ring' },
  { char: '◐', label: 'Half circle' },
  { char: '❖', label: 'Diamond cluster' },
  { char: '⌘', label: 'Looped square' },
  { char: '∞', label: 'Infinity' },
  { char: '◈', label: 'Inset diamond' },
  { char: '⊗', label: 'Circled cross' },
];

const SIZES = {
  '4x4': { pairs: 8, label: '4×4 (8 pairs)' },
  '6x6': { pairs: 18, label: '6×6 (18 pairs)' },
};

const MISMATCH_DELAY_MS = 650;

function shuffle(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function mount(root, api) {
  const savedSize = api.storage.get('size', '4x4');
  let size = Object.hasOwn(SIZES, savedSize) ? savedSize : '4x4';

  let cards = [];
  let firstCard = null;
  let moves = 0;
  let matchedPairs = 0;
  let totalPairs = SIZES[size].pairs;
  let locked = false;
  let won = false;
  let elapsedSeconds = 0;
  let timerId = null;
  let mismatchTimeoutId = null;

  const sizeLabel = api.el('label', { className: 'sr-only', for: 'mem-size' }, 'Board size');
  const sizeSelect = api.el(
    'select',
    {
      id: 'mem-size',
      className: 'select',
      'aria-label': 'Board size',
      onChange: () => {
        const next = sizeSelect.value;
        if (Object.hasOwn(SIZES, next) && next !== size) {
          size = next;
          api.storage.set('size', size);
          reset();
        }
      },
    },
    Object.entries(SIZES).map(([key, cfg]) =>
      api.el('option', { value: key, selected: key === size }, cfg.label),
    ),
  );
  sizeSelect.value = size;

  api.addControls(sizeLabel, sizeSelect);

  const board = api.el('div', {
    className: 'mem-board',
    role: 'group',
    'aria-label': 'Memory cards',
    dataset: { size, locked: 'false' },
  });

  function clearTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function clearMismatchTimeout() {
    if (mismatchTimeoutId !== null) {
      window.clearTimeout(mismatchTimeoutId);
      mismatchTimeoutId = null;
    }
  }

  function clearTimers() {
    clearTimer();
    clearMismatchTimeout();
  }

  function updateStatus(prefix) {
    const base = `Matched ${matchedPairs}/${totalPairs} · ${formatTime(elapsedSeconds)}`;
    api.setStatus(prefix ? `${prefix} — ${base}` : base);
  }

  function startTimer() {
    if (timerId !== null || won) return;
    timerId = window.setInterval(() => {
      elapsedSeconds += 1;
      updateStatus();
    }, 1000);
  }

  function setCardState(card, state) {
    card.state = state;
    card.el.dataset.state = state;
    const num = card.index + 1;
    if (state === 'hidden') {
      card.el.setAttribute('aria-label', `Card ${num}, hidden`);
      card.el.setAttribute('aria-pressed', 'false');
      card.el.disabled = false;
    } else if (state === 'flipped') {
      card.el.setAttribute('aria-label', `Card ${num}, ${card.symbol.label}`);
      card.el.setAttribute('aria-pressed', 'true');
    } else if (state === 'matched') {
      card.el.setAttribute('aria-label', `Card ${num}, ${card.symbol.label}, matched`);
      card.el.setAttribute('aria-pressed', 'true');
      card.el.disabled = true;
    }
  }

  function handleCardClick(card) {
    if (locked || won || card.state !== 'hidden') return;

    startTimer();
    setCardState(card, 'flipped');

    if (!firstCard) {
      firstCard = card;
      api.sound.play('move');
      updateStatus();
      return;
    }

    const previous = firstCard;
    firstCard = null;
    moves += 1;
    api.setScore(moves, 'Moves');

    if (previous.symbol.char === card.symbol.char) {
      setCardState(previous, 'matched');
      setCardState(card, 'matched');
      matchedPairs += 1;

      if (matchedPairs === totalPairs) {
        won = true;
        clearTimer();
        const isNewBest = api.setBest(moves, { lowerIsBetter: true, label: 'Best' });
        api.sound.play('win');
        const note = isNewBest
          ? `Solved in ${moves} moves (new best!)`
          : `Solved in ${moves} moves`;
        updateStatus(note);
      } else {
        api.sound.play('match');
        updateStatus('Match!');
      }
      return;
    }

    locked = true;
    board.dataset.locked = 'true';
    api.sound.play('tick');
    updateStatus('Not a match');

    mismatchTimeoutId = window.setTimeout(() => {
      mismatchTimeoutId = null;
      setCardState(previous, 'hidden');
      setCardState(card, 'hidden');
      locked = false;
      board.dataset.locked = 'false';
    }, MISMATCH_DELAY_MS);
  }

  function buildDeck() {
    totalPairs = SIZES[size].pairs;
    const chosen = SYMBOLS.slice(0, totalPairs);
    const deck = shuffle([...chosen, ...chosen]);

    board.dataset.size = size;
    board.dataset.locked = 'false';

    cards = deck.map((symbol, index) => {
      const cardEl = api.el(
        'button',
        {
          type: 'button',
          className: 'mem-card',
          dataset: { state: 'hidden', index: String(index) },
          'aria-label': `Card ${index + 1}, hidden`,
          'aria-pressed': 'false',
        },
        api.el('span', { className: 'mem-card__face mem-card__face--front', 'aria-hidden': 'true' }, '·'),
        api.el('span', { className: 'mem-card__face mem-card__face--back', 'aria-hidden': 'true' }, symbol.char),
      );

      const card = { index, symbol, state: 'hidden', el: cardEl };
      cardEl.addEventListener('click', () => handleCardClick(card));
      return card;
    });

    board.replaceChildren(...cards.map((c) => c.el));
  }

  function reset() {
    clearTimers();
    firstCard = null;
    moves = 0;
    matchedPairs = 0;
    locked = false;
    won = false;
    elapsedSeconds = 0;
    sizeSelect.value = size;

    api.setScore(0, 'Moves');
    buildDeck();
    updateStatus('Pick any card to start');
  }

  api.onReset(reset);
  api.onCleanup(clearTimers);

  api.registerAgent({
    description: 'Flip a face-down card by 0-based index.',
    moveSchema: {
      type: 'object',
      properties: {
        index: { type: 'integer', minimum: 0, description: 'Card index (0-based)' },
      },
      required: ['index'],
    },
    getState() {
      return {
        size,
        moves,
        matchedPairs,
        totalPairs,
        over: won,
        locked,
        cards: cards.map((card) => ({
          index: card.index,
          state: card.state,
          symbol: card.state === 'hidden' ? null : { char: card.symbol.char, label: card.symbol.label },
        })),
      };
    },
    move({ index } = {}) {
      if (won) {
        return { ok: false, error: 'Game is already over.' };
      }
      if (locked) {
        return { ok: false, error: 'Board is temporarily locked while cards flip back.' };
      }
      if (!Number.isInteger(index) || index < 0 || index >= cards.length) {
        return { ok: false, error: `Card index must be an integer between 0 and ${cards.length - 1}.` };
      }
      const card = cards[index];
      if (card.state !== 'hidden') {
        return { ok: false, error: `Card ${index} is already ${card.state}.` };
      }
      handleCardClick(card);
      return { ok: true };
    },
  });

  root.append(board);
  reset();

  return { reset };
}
