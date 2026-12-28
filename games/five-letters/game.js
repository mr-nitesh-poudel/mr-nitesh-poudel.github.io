/**
 * Five Letters — Daily and Unlimited 5-letter word guessing game.
 *
 * Contract:
 *   export function mount(root, api) -> { reset?: () => void }
 */

import { ANSWERS } from './words.js';

const MAX_ROWS = 6;
const WORD_LEN = 5;
const WORD_RE = /^[a-z]{5}$/;

const KEYBOARD_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['enter', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'backspace'],
];

const STATE_PRIORITY = {
  correct: 3,
  present: 2,
  absent: 1,
};

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDailyAnswer(dateKey) {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % ANSWERS.length;
  return ANSWERS[index];
}

function pickRandomAnswer(exclude) {
  if (ANSWERS.length <= 1) return ANSWERS[0];
  let next = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
  if (exclude && next === exclude) {
    next = ANSWERS[(ANSWERS.indexOf(next) + 1) % ANSWERS.length];
  }
  return next;
}

/**
 * Exact two-pass evaluation:
 *   1. Mark exact positional matches as 'correct' and decrement remaining counts.
 *   2. Mark remaining letters as 'present' while count > 0, else 'absent'.
 */
function evaluateGuess(guess, target) {
  const result = new Array(WORD_LEN).fill('absent');
  const remaining = Object.create(null);

  for (let i = 0; i < WORD_LEN; i += 1) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      const ch = target[i];
      remaining[ch] = (remaining[ch] || 0) + 1;
    }
  }

  for (let i = 0; i < WORD_LEN; i += 1) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }

  return result;
}

export function mount(root, api) {
  let mode = api.storage.get('mode', 'daily') === 'unlimited' ? 'unlimited' : 'daily';
  let streak = Number(api.storage.get('streak', 0)) || 0;
  let target = '';
  let guesses = [];
  let current = '';
  let status = 'playing'; // 'playing' | 'won' | 'lost'
  let dateKey = getLocalDateKey();
  let shakeTimer = null;
  let revealing = false;
  let animTimers = [];

  const prefersReducedMotion = () =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const modeSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Game mode',
      onChange: (e) => {
        mode = e.target.value === 'unlimited' ? 'unlimited' : 'daily';
        api.storage.set('mode', mode);
        loadMode({ forceNewUnlimited: true });
      },
    },
    api.el('option', { value: 'daily' }, 'Daily'),
    api.el('option', { value: 'unlimited' }, 'Unlimited'),
  );
  modeSelect.value = mode;
  api.addControls(modeSelect);

  const rowEls = [];
  const tileEls = [];
  const boardEl = api.el('div', {
    className: 'fl-board',
    role: 'grid',
    'aria-label': 'Five Letters board',
  });

  for (let r = 0; r < MAX_ROWS; r += 1) {
    const rowEl = api.el('div', {
      className: 'fl-row',
      role: 'row',
      'aria-label': `Row ${r + 1}`,
    });
    const tiles = [];
    for (let c = 0; c < WORD_LEN; c += 1) {
      const tile = api.el('div', {
        className: 'fl-tile',
        role: 'gridcell',
        dataset: { state: 'empty' },
        'aria-label': 'Empty',
      });
      tiles.push(tile);
      rowEl.append(tile);
    }
    rowEls.push(rowEl);
    tileEls.push(tiles);
    boardEl.append(rowEl);
  }

  const keyButtons = new Map();
  const kbEl = api.el('div', {
    className: 'fl-keyboard',
    role: 'group',
    'aria-label': 'On-screen keyboard',
  });

  for (const row of KEYBOARD_ROWS) {
    const kbRow = api.el('div', { className: 'fl-kb-row' });
    for (const key of row) {
      const isEnter = key === 'enter';
      const isBack = key === 'backspace';
      const label = isEnter ? 'Enter' : isBack ? '⌫' : key.toUpperCase();
      const ariaLabel = isEnter ? 'Submit guess' : isBack ? 'Delete letter' : key.toUpperCase();

      const btn = api.el(
        'button',
        {
          type: 'button',
          className: isEnter || isBack ? 'fl-key fl-key--wide' : 'fl-key',
          'aria-label': ariaLabel,
          dataset: { key },
          onClick: () => handleVirtualKey(key),
        },
        label,
      );
      if (!isEnter && !isBack) {
        keyButtons.set(key, btn);
      }
      kbRow.append(btn);
    }
    kbEl.append(kbRow);
  }

  const wrapper = api.el('div', { className: 'fl-game' }, boardEl, kbEl);
  root.append(wrapper);

  function syncScore() {
    api.setScore(streak, 'Streak');
    api.setBest(streak, { label: 'Best' });
  }

  function saveDailyState() {
    if (mode !== 'daily') return;
    api.storage.set('daily', {
      dateKey,
      guesses,
      status,
    });
  }

  function clearAnimations() {
    while (animTimers.length > 0) {
      window.clearTimeout(animTimers.pop());
    }
    revealing = false;
    for (let r = 0; r < MAX_ROWS; r += 1) {
      for (let c = 0; c < WORD_LEN; c += 1) {
        tileEls[r][c].classList.remove('fl-tile--reveal', 'fl-tile--win');
      }
    }
  }

  function triggerShake(rowIndex) {
    const rowEl = rowEls[rowIndex];
    if (!rowEl) return;
    rowEl.classList.remove('fl-row--shake');
    void rowEl.offsetWidth;
    rowEl.classList.add('fl-row--shake');
    if (shakeTimer) window.clearTimeout(shakeTimer);
    shakeTimer = window.setTimeout(() => {
      rowEl.classList.remove('fl-row--shake');
      shakeTimer = null;
    }, 340);
  }

  function render() {
    const keyStates = Object.create(null);

    for (let r = 0; r < MAX_ROWS; r += 1) {
      const committed = r < guesses.length;
      const isActive = r === guesses.length && status === 'playing';
      const word = committed ? guesses[r] : isActive ? current : '';
      const evalStates = committed ? evaluateGuess(word, target) : null;

      for (let c = 0; c < WORD_LEN; c += 1) {
        const tile = tileEls[r][c];
        const ch = word[c] || '';
        const state = evalStates ? evalStates[c] : ch ? 'filled' : 'empty';

        tile.textContent = ch;
        tile.dataset.state = state;

        if (!ch) {
          tile.setAttribute('aria-label', 'Empty');
        } else if (evalStates) {
          tile.setAttribute('aria-label', `${ch.toUpperCase()}, ${state}`);
          const prev = keyStates[ch];
          if (!prev || STATE_PRIORITY[state] > STATE_PRIORITY[prev]) {
            keyStates[ch] = state;
          }
        } else {
          tile.setAttribute('aria-label', ch.toUpperCase());
        }
      }
    }

    for (const [ch, btn] of keyButtons.entries()) {
      const state = keyStates[ch];
      if (state) {
        btn.dataset.state = state;
        btn.setAttribute('aria-label', `${ch.toUpperCase()}, ${state}`);
      } else {
        delete btn.dataset.state;
        btn.setAttribute('aria-label', ch.toUpperCase());
      }
    }
  }

  function statusForFinished() {
    if (status === 'won') {
      const tries = guesses.length === 1 ? '1 try' : `${guesses.length} tries`;
      return mode === 'daily'
        ? `Solved today's puzzle in ${tries}! Come back tomorrow or switch to Unlimited.`
        : `Solved in ${tries}! Press Restart for a new word.`;
    }
    if (status === 'lost') {
      const answer = target.toUpperCase();
      return mode === 'daily'
        ? `Out of tries — today's word was ${answer}. Come back tomorrow or switch to Unlimited.`
        : `Out of tries — the word was ${answer}. Press Restart to play again.`;
    }
    return mode === 'daily'
      ? `Daily puzzle (${dateKey}) — guess the five-letter word.`
      : 'Unlimited mode — guess the five-letter word.';
  }

  function addLetter(ch) {
    if (status !== 'playing' || revealing || current.length >= WORD_LEN) return;
    current += ch;
    api.sound.play('tick');
    render();
  }

  function deleteLetter() {
    if (status !== 'playing' || revealing || current.length === 0) return;
    current = current.slice(0, -1);
    api.sound.play('tick');
    render();
  }

  function finalizeGuess(guess) {
    if (guess === target) {
      status = 'won';
      streak += 1;
      api.storage.set('streak', streak);
      syncScore();
      api.sound.play('win');
    } else if (guesses.length >= MAX_ROWS) {
      status = 'lost';
      streak = 0;
      api.storage.set('streak', streak);
      syncScore();
      api.sound.play('lose');
    } else {
      api.sound.play('move');
    }
  }

  function triggerWinWave(rowIndex) {
    const row = tileEls[rowIndex];
    if (!row) return;
    for (let c = 0; c < WORD_LEN; c += 1) {
      row[c].classList.add('fl-tile--win');
    }
    const timer = window.setTimeout(() => {
      for (let c = 0; c < WORD_LEN; c += 1) {
        row[c].classList.remove('fl-tile--win');
      }
    }, 800);
    animTimers.push(timer);
  }

  function submitGuess() {
    if (status !== 'playing' || revealing) return;

    if (!WORD_RE.test(current)) {
      triggerShake(guesses.length);
      api.setStatus('Enter 5 letters (A–Z).');
      return;
    }

    const rowIndex = guesses.length;
    const guess = current;
    const evalStates = evaluateGuess(guess, target);
    guesses = [...guesses, guess];
    current = '';

    if (prefersReducedMotion()) {
      finalizeGuess(guess);
      saveDailyState();
      render();
      api.setStatus(statusForFinished());
      return;
    }

    // Update status now so Daily state is safely persisted even if refreshed mid-flip.
    if (guess === target) {
      status = 'won';
    } else if (guesses.length >= MAX_ROWS) {
      status = 'lost';
    }
    saveDailyState();
    status = 'playing';

    revealing = true;
    const row = tileEls[rowIndex];
    for (let c = 0; c < WORD_LEN; c += 1) {
      const tile = row[c];
      tile.classList.add('fl-tile--reveal');
      const revealTimer = window.setTimeout(() => {
        const ch = guess[c];
        const state = evalStates[c];
        tile.dataset.state = state;
        tile.setAttribute('aria-label', `${ch.toUpperCase()}, ${state}`);
      }, c * 80 + 90);
      animTimers.push(revealTimer);
    }

    const doneTimer = window.setTimeout(() => {
      for (let c = 0; c < WORD_LEN; c += 1) {
        row[c].classList.remove('fl-tile--reveal');
      }
      revealing = false;
      finalizeGuess(guess);
      render();
      api.setStatus(statusForFinished());
      if (status === 'won') {
        triggerWinWave(rowIndex);
      }
    }, (WORD_LEN - 1) * 80 + 360);
    animTimers.push(doneTimer);
  }

  function handleVirtualKey(key) {
    if (key === 'enter') {
      submitGuess();
    } else if (key === 'backspace') {
      deleteLetter();
    } else {
      addLetter(key);
    }
  }

  function loadMode({ forceNewUnlimited = false } = {}) {
    clearAnimations();
    if (mode === 'daily') {
      dateKey = getLocalDateKey();
      target = getDailyAnswer(dateKey);
      const saved = api.storage.get('daily', null);
      if (
        saved &&
        saved.dateKey === dateKey &&
        Array.isArray(saved.guesses) &&
        saved.guesses.every((g) => typeof g === 'string' && WORD_RE.test(g)) &&
        saved.guesses.length <= MAX_ROWS
      ) {
        guesses = saved.guesses.slice();
        const last = guesses[guesses.length - 1];
        if (last === target) {
          status = 'won';
        } else if (guesses.length >= MAX_ROWS) {
          status = 'lost';
        } else {
          status = 'playing';
        }
      } else {
        guesses = [];
        status = 'playing';
      }
      current = '';
      render();
      syncScore();
      api.setStatus(statusForFinished());
      return;
    }

    if (forceNewUnlimited || !target) {
      target = pickRandomAnswer(target);
    }
    guesses = [];
    current = '';
    status = 'playing';
    render();
    syncScore();
    api.setStatus(statusForFinished());
  }

  function reset() {
    clearAnimations();
    if (mode === 'daily') {
      const today = getLocalDateKey();
      if (today !== dateKey) {
        dateKey = today;
        target = getDailyAnswer(dateKey);
      }
      guesses = [];
      current = '';
      status = 'playing';
      saveDailyState();
      render();
      api.setStatus(statusForFinished());
      return;
    }

    target = pickRandomAnswer(target);
    guesses = [];
    current = '';
    status = 'playing';
    render();
    api.setStatus(statusForFinished());
  }

  const keyHandlers = {
    Enter: (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target?.closest?.('button, a')) return;
      e.preventDefault();
      submitGuess();
    },
    Backspace: (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      deleteLetter();
    },
  };

  for (let code = 97; code <= 122; code += 1) {
    const ch = String.fromCharCode(code);
    keyHandlers[ch] = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      addLetter(ch);
    };
  }

  api.onKeys(keyHandlers, { preventDefault: false });
  api.onReset(reset);
  api.onCleanup(() => {
    clearAnimations();
    if (shakeTimer) {
      window.clearTimeout(shakeTimer);
      shakeTimer = null;
    }
  });

  api.registerAgent({
    description: 'Submit a 5-letter word guess in Five Letters.',
    moveSchema: {
      type: 'object',
      properties: {
        guess: {
          type: 'string',
          pattern: '^[a-zA-Z]{5}$',
          description: 'A 5-letter English word guess',
        },
      },
      required: ['guess'],
    },
    getState() {
      return {
        mode,
        status,
        maxRows: MAX_ROWS,
        rowsRemaining: MAX_ROWS - guesses.length,
        streak,
        history: guesses.map((g) => ({ guess: g, feedback: evaluateGuess(g, target) })),
        ...(status !== 'playing' ? { answer: target } : {}),
      };
    },
    move({ guess } = {}) {
      if (status !== 'playing' || revealing) {
        return {
          ok: false,
          error: status !== 'playing' ? 'Game is over.' : 'Reveal animation in progress.',
        };
      }
      const word = String(guess ?? '').toLowerCase();
      if (!WORD_RE.test(word)) {
        return { ok: false, error: 'Guess must be exactly 5 letters (A–Z).' };
      }
      guesses = [...guesses, word];
      current = '';
      finalizeGuess(word);
      saveDailyState();
      render();
      api.setStatus(statusForFinished());
      return { ok: true, feedback: evaluateGuess(word, target) };
    },
  });

  loadMode({ forceNewUnlimited: true });

  return { reset };
}
