/**
 * Tic-Tac-Toe plug-and-play game module.
 * Modes: unbeatable (minimax), easy, pvp.
 */

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const MODES = [
  { value: 'unbeatable', label: 'vs AI (Unbeatable)' },
  { value: 'easy', label: 'vs AI (Easy)' },
  { value: 'pvp', label: '2 Players' },
];

const VALID_MODES = new Set(MODES.map((m) => m.value));
const AI_DELAY_MS = 240;

function checkWinner(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return { winner: mark, line };
    }
  }
  return null;
}

function getEmptyIndices(board) {
  const empty = [];
  for (let i = 0; i < 9; i += 1) {
    if (board[i] === null) empty.push(i);
  }
  return empty;
}

function findImmediateWin(board, mark) {
  for (const idx of getEmptyIndices(board)) {
    board[idx] = mark;
    const won = checkWinner(board) !== null;
    board[idx] = null;
    if (won) return idx;
  }
  return -1;
}

function minimax(board, depth, isMaximizing) {
  const result = checkWinner(board);
  if (result) {
    return result.winner === 'O' ? 10 - depth : depth - 10;
  }

  const empty = getEmptyIndices(board);
  if (empty.length === 0) return 0;

  if (isMaximizing) {
    let bestScore = -Infinity;
    for (const idx of empty) {
      board[idx] = 'O';
      const score = minimax(board, depth + 1, false);
      board[idx] = null;
      if (score > bestScore) bestScore = score;
    }
    return bestScore;
  }

  let bestScore = Infinity;
  for (const idx of empty) {
    board[idx] = 'X';
    const score = minimax(board, depth + 1, true);
    board[idx] = null;
    if (score < bestScore) bestScore = score;
  }
  return bestScore;
}

function pickBestMove(board) {
  const empty = getEmptyIndices(board);
  if (empty.length === 0) return -1;

  // Center opening shortcut when AI responds to X's first move
  if (empty.length >= 8 && board[4] === null) {
    return 4;
  }

  let bestScore = -Infinity;
  let bestIdx = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const score = minimax(board, 0, false);
    board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

function pickEasyMove(board) {
  const winIdx = findImmediateWin(board, 'O');
  if (winIdx !== -1) return winIdx;

  const empty = getEmptyIndices(board);
  if (empty.length === 0) return -1;

  return empty[Math.floor(Math.random() * empty.length)];
}

export function mount(root, api) {
  const savedMode = api.storage.get('mode', 'unbeatable');
  let mode = VALID_MODES.has(savedMode) ? savedMode : 'unbeatable';
  let board = Array(9).fill(null);
  let turn = 'X';
  let gameOver = false;
  let winLine = null;
  let aiTimer = null;
  let streak = 0;
  let tally = { X: 0, D: 0, O: 0 };

  const modeSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Game mode',
      onChange: () => {
        const next = modeSelect.value;
        if (!VALID_MODES.has(next)) return;
        mode = next;
        api.storage.set('mode', mode);
        tally = { X: 0, D: 0, O: 0 };
        streak = 0;
        syncTally();
        reset();
      },
    },
    ...MODES.map((m) =>
      api.el('option', { value: m.value, selected: m.value === mode }, m.label),
    ),
  );

  api.addControls(modeSelect);

  const cells = [];
  const boardEl = api.el('div', {
    className: 'ttt-board',
    role: 'group',
    'aria-label': 'Tic-Tac-Toe board',
  });

  for (let i = 0; i < 9; i += 1) {
    const btn = api.el('button', {
      type: 'button',
      className: 'ttt-cell',
      onClick: () => handleCellClick(i),
    });
    cells.push(btn);
    boardEl.append(btn);
  }

  const xValue = api.el('span', { className: 'ttt-tally__value' }, '0');
  const dValue = api.el('span', { className: 'ttt-tally__value' }, '0');
  const oLabel = api.el('span', { className: 'ttt-tally__label' }, mode === 'pvp' ? 'O' : 'AI');
  const oValue = api.el('span', { className: 'ttt-tally__value' }, '0');

  const tallyEl = api.el(
    'div',
    { className: 'ttt-tally', 'aria-label': 'Session tally' },
    api.el(
      'div',
      { className: 'ttt-tally__item' },
      api.el('span', { className: 'ttt-tally__label' }, 'X'),
      xValue,
    ),
    api.el(
      'div',
      { className: 'ttt-tally__item' },
      api.el('span', { className: 'ttt-tally__label' }, 'Draws'),
      dValue,
    ),
    api.el('div', { className: 'ttt-tally__item' }, oLabel, oValue),
  );

  const hintEl = api.el(
    'p',
    { className: 'ttt-hint' },
    'Keys 1–9 play cells left to right, top to bottom.',
  );

  root.append(api.el('div', { className: 'ttt-wrap' }, boardEl, tallyEl, hintEl));

  function clearAiTimer() {
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function syncTally() {
    xValue.textContent = String(tally.X);
    dValue.textContent = String(tally.D);
    oLabel.textContent = mode === 'pvp' ? 'O' : 'AI';
    oValue.textContent = String(tally.O);
  }

  function syncStreak() {
    api.setScore(streak, 'Streak');
  }

  function renderBoard() {
    const winSet = winLine ? new Set(winLine) : null;
    const locked = gameOver || aiTimer !== null;

    for (let i = 0; i < 9; i += 1) {
      const btn = cells[i];
      const mark = board[i];
      const row = Math.floor(i / 3) + 1;
      const col = (i % 3) + 1;

      btn.textContent = mark ?? '';
      btn.setAttribute('aria-label', `Row ${row}, Column ${col}, ${mark ?? 'empty'}`);

      if (mark) {
        btn.setAttribute('data-mark', mark);
      } else {
        btn.removeAttribute('data-mark');
      }

      if (winSet && winSet.has(i)) {
        btn.setAttribute('data-win', 'true');
      } else {
        btn.removeAttribute('data-win');
      }

      btn.disabled = locked || mark !== null;
    }
  }

  function finishRound(result) {
    gameOver = true;
    clearAiTimer();

    if (result) {
      winLine = result.line;
      if (result.winner === 'X') {
        tally.X += 1;
        if (mode !== 'pvp') {
          streak += 1;
          api.setScore(streak, 'Streak');
          const isNewBest = api.setBest(streak);
          api.sound.play('win');
          api.setStatus(
            isNewBest
              ? `X wins! New best streak: ${streak}.`
              : `X wins! Streak: ${streak}.`,
          );
        } else {
          api.sound.play('win');
          api.setStatus('X wins!');
        }
      } else {
        tally.O += 1;
        if (mode !== 'pvp') {
          streak = 0;
          syncStreak();
          api.sound.play('lose');
          api.setStatus('AI wins — try again.');
        } else {
          api.sound.play('win');
          api.setStatus('O wins!');
        }
      }
    } else {
      tally.D += 1;
      api.sound.play('tick');
      api.setStatus("It's a draw.");
    }

    syncTally();
    renderBoard();
  }

  function playMove(index, mark) {
    board[index] = mark;
    const result = checkWinner(board);
    if (result) {
      finishRound(result);
      return;
    }
    if (getEmptyIndices(board).length === 0) {
      finishRound(null);
      return;
    }

    api.sound.play(mark === 'X' ? 'move' : 'tick');
    turn = mark === 'X' ? 'O' : 'X';
    renderBoard();

    if (mode !== 'pvp' && turn === 'O') {
      api.setStatus('AI is thinking…');
      aiTimer = window.setTimeout(() => {
        aiTimer = null;
        if (gameOver) return;
        const aiIdx = mode === 'unbeatable' ? pickBestMove(board) : pickEasyMove(board);
        if (aiIdx !== -1) {
          playMove(aiIdx, 'O');
        }
      }, AI_DELAY_MS);
      renderBoard();
    } else {
      api.setStatus(mode === 'pvp' ? `${turn}'s turn.` : 'Your turn (X).');
    }
  }

  function handleCellClick(index) {
    if (gameOver || aiTimer !== null || board[index] !== null) return;
    playMove(index, turn);
  }

  function reset() {
    clearAiTimer();
    board = Array(9).fill(null);
    turn = 'X';
    gameOver = false;
    winLine = null;
    syncTally();
    syncStreak();
    renderBoard();
    api.setStatus(mode === 'pvp' ? "X's turn." : 'Your turn (X).');
  }

  const keyMap = {};
  for (let i = 0; i < 9; i += 1) {
    keyMap[String(i + 1)] = () => handleCellClick(i);
  }

  api.onKeys(keyMap);
  api.onReset(reset);
  api.onCleanup(clearAiTimer);

  api.registerAgent({
    description: 'Place X or O in cell 0-8 (row-major: 0-2 top, 3-5 middle, 6-8 bottom).',
    moveSchema: {
      type: 'object',
      properties: {
        cell: {
          type: 'integer',
          minimum: 0,
          maximum: 8,
          description: 'Board index 0-8 (row-major)',
        },
      },
      required: ['cell'],
    },
    getState() {
      return {
        board: board.slice(),
        turn,
        mode,
        over: gameOver,
        tally: { ...tally },
        streak,
      };
    },
    move({ cell } = {}) {
      if (!Number.isInteger(cell) || cell < 0 || cell > 8) {
        return { ok: false, error: 'Cell must be an integer between 0 and 8.' };
      }
      if (gameOver) {
        return { ok: false, error: 'Game is over.' };
      }
      if (mode !== 'pvp' && turn === 'O') {
        return { ok: false, error: 'Waiting for AI move.' };
      }
      if (board[cell] !== null) {
        return { ok: false, error: 'Cell is already occupied.' };
      }
      handleCellClick(cell);
      return { ok: true };
    },
  });

  reset();

  return { reset };
}
