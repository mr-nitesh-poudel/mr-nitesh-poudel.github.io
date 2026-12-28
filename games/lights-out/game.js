/**
 * Lights Out — 5×5 classic toggle puzzle.
 *
 * Strict CSP & Trusted Types safe: uses only api.el, textContent, dataset, and setAttribute.
 */

const SIZE = 5;
const TOTAL = SIZE * SIZE;

const DIFFICULTIES = {
  easy: { label: 'Easy (5)', toggles: 5 },
  normal: { label: 'Normal (8)', toggles: 8 },
  hard: { label: 'Hard (12)', toggles: 12 },
};

function applyToggle(board, index) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const targets = [
    [row, col],
    [row - 1, col],
    [row + 1, col],
    [row, col - 1],
    [row, col + 1],
  ];

  for (const [r, c] of targets) {
    if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      const i = r * SIZE + c;
      board[i] = !board[i];
    }
  }
}

function countLit(board) {
  let n = 0;
  for (let i = 0; i < TOTAL; i += 1) {
    if (board[i]) n += 1;
  }
  return n;
}

function pickDistinctIndices(count) {
  const pool = Array.from({ length: TOTAL }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}

function generatePuzzle(toggles) {
  for (;;) {
    const board = Array(TOTAL).fill(false);
    const moves = pickDistinctIndices(toggles);
    for (const idx of moves) {
      applyToggle(board, idx);
    }
    if (countLit(board) > 0) {
      return board;
    }
  }
}

export function mount(root, api) {
  const savedDifficulty = api.storage.get('difficulty', 'normal');
  let difficulty = Object.hasOwn(DIFFICULTIES, savedDifficulty) ? savedDifficulty : 'normal';

  const rawBest = api.getBest();
  let solved = typeof rawBest === 'number' && Number.isFinite(rawBest) && rawBest > 0 ? Math.floor(rawBest) : 0;

  let initialBoard = [];
  let board = [];
  let moves = 0;
  let par = DIFFICULTIES[difficulty].toggles;
  let won = false;

  const parEl = api.el('span', { className: 'lo-par' }, `Par: ${par}`);
  const litEl = api.el('span', { className: 'lo-lit' }, '');
  const subbarEl = api.el('div', { className: 'lo-subbar' }, parEl, litEl);

  const cells = [];
  const gridEl = api.el('div', {
    className: 'lo-grid',
    role: 'group',
    'aria-label': 'Lights Out 5 by 5 board',
    dataset: { won: 'false' },
  });

  for (let i = 0; i < TOTAL; i += 1) {
    const row = Math.floor(i / SIZE) + 1;
    const col = (i % SIZE) + 1;
    const btn = api.el('button', {
      type: 'button',
      className: 'lo-cell',
      'aria-pressed': 'false',
      'aria-label': `Row ${row}, Column ${col}, off`,
      dataset: { lit: 'false', index: String(i) },
      onClick: () => handleCellClick(i),
    });
    cells.push(btn);
    gridEl.append(btn);
  }

  const wrapEl = api.el('div', { className: 'lo-wrap' }, subbarEl, gridEl);

  const diffSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Difficulty',
      onChange: (event) => {
        const next = event.currentTarget.value;
        if (!Object.hasOwn(DIFFICULTIES, next) || next === difficulty) return;
        difficulty = next;
        api.storage.set('difficulty', difficulty);
        api.sound.play('tick');
        reset();
      },
    },
    Object.entries(DIFFICULTIES).map(([key, cfg]) =>
      api.el('option', { value: key, selected: key === difficulty }, cfg.label),
    ),
  );

  const retryBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: retryPuzzle,
    },
    'Retry Puzzle',
  );

  api.addControls(diffSelect, retryBtn);

  function render() {
    const litCount = countLit(board);
    for (let i = 0; i < TOTAL; i += 1) {
      const isLit = board[i];
      const row = Math.floor(i / SIZE) + 1;
      const col = (i % SIZE) + 1;
      const btn = cells[i];
      btn.dataset.lit = String(isLit);
      btn.setAttribute('aria-pressed', String(isLit));
      btn.setAttribute('aria-label', `Row ${row}, Column ${col}, ${isLit ? 'on' : 'off'}`);
    }
    gridEl.dataset.won = String(won);
    parEl.textContent = `Par: ${par}`;
    litEl.textContent = `Lights on: ${litCount}`;
    api.setScore(moves, 'Moves');
  }

  function handleCellClick(index) {
    if (won) return;
    applyToggle(board, index);
    moves += 1;
    const litCount = countLit(board);

    if (litCount === 0) {
      won = true;
      solved += 1;
      api.setBest(solved, { label: 'Solved' });
      api.sound.play('win');
      render();
      const moveWord = moves === 1 ? 'move' : 'moves';
      api.setStatus(`Solved in ${moves} ${moveWord} (Par: ${par})! Click Restart for a new puzzle.`);
      return;
    }

    api.sound.play('move');
    render();
    api.setStatus(`${litCount} light${litCount === 1 ? '' : 's'} remaining — Par: ${par}.`);
  }

  function retryPuzzle() {
    board = initialBoard.slice();
    moves = 0;
    won = false;
    api.sound.play('tick');
    render();
    const litCount = countLit(board);
    api.setStatus(`Puzzle reset — ${litCount} light${litCount === 1 ? '' : 's'} on. Par: ${par}.`);
  }

  function reset() {
    par = DIFFICULTIES[difficulty].toggles;
    initialBoard = generatePuzzle(par);
    board = initialBoard.slice();
    moves = 0;
    won = false;
    render();
    const litCount = countLit(board);
    api.setStatus(`Turn off all lights. ${litCount} on — Par: ${par}.`);
  }

  api.setBest(solved, { label: 'Solved' });
  api.onReset(reset);

  api.registerAgent({
    description: 'Toggle a light cell (0-indexed row 0-4, col 0-4) and its orthogonal neighbors.',
    moveSchema: {
      type: 'object',
      properties: {
        row: { type: 'integer', minimum: 0, maximum: 4 },
        col: { type: 'integer', minimum: 0, maximum: 4 },
      },
      required: ['row', 'col'],
    },
    getState() {
      const grid = Array.from({ length: SIZE }, (_, r) =>
        board.slice(r * SIZE, r * SIZE + SIZE),
      );
      return { grid, moves, par, won, difficulty };
    },
    move({ row, col } = {}) {
      if (won) {
        return { ok: false, error: 'Puzzle already solved. Reset to play again.' };
      }
      if (
        !Number.isInteger(row) ||
        row < 0 ||
        row >= SIZE ||
        !Number.isInteger(col) ||
        col < 0 ||
        col >= SIZE
      ) {
        return { ok: false, error: 'Row and col must be integers between 0 and 4.' };
      }
      handleCellClick(row * SIZE + col);
      return { ok: true };
    },
  });

  root.append(wrapEl);
  reset();

  return { reset };
}
