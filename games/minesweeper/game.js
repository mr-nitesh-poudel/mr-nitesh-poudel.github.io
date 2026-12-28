/**
 * Minesweeper — classic grid deduction game.
 *
 * Contract:
 *   export function mount(root, api) -> { reset: () => void }
 */

const DIFFICULTIES = {
  beginner: { label: 'Beginner (9×9)', rows: 9, cols: 9, mines: 10 },
  intermediate: { label: 'Intermediate (16×16)', rows: 16, cols: 16, mines: 40 },
  expert: { label: 'Expert (16×30)', rows: 16, cols: 30, mines: 99 },
};

const DEFAULT_DIFFICULTY = 'beginner';
const FLAG_GLYPH = '⚑';
const MINE_GLYPH = '✹';

export function mount(root, api) {
  const savedDifficulty = api.storage.get('difficulty', DEFAULT_DIFFICULTY);
  let difficulty = DIFFICULTIES[savedDifficulty] ? savedDifficulty : DEFAULT_DIFFICULTY;

  let rows = 0;
  let cols = 0;
  let totalMines = 0;
  let cells = [];
  let firstClick = true;
  let gameOver = false;
  let flagMode = false;
  let revealedCount = 0;
  let flagCount = 0;
  let elapsedSec = 0;
  let startTime = 0;
  let timerId = null;

  const difficultySelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Difficulty',
      onChange: (e) => {
        const next = e.target.value;
        if (!DIFFICULTIES[next]) return;
        difficulty = next;
        api.storage.set('difficulty', difficulty);
        reset();
      },
    },
    ...Object.entries(DIFFICULTIES).map(([key, cfg]) =>
      api.el('option', { value: key, selected: key === difficulty }, cfg.label),
    ),
  );

  const flagModeBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      'aria-pressed': 'false',
      onClick: () => toggleFlagMode(),
    },
    'Flag Mode',
  );

  api.addControls(difficultySelect, flagModeBtn);

  const timerText = api.el('span', { className: 'ms-timer' }, '0s');
  const modeText = api.el('span', { className: 'ms-mode' }, 'Reveal mode');
  const hud = api.el(
    'div',
    { className: 'ms-hud' },
    api.el('span', null, 'Time: ', timerText),
    modeText,
  );

  const boardEl = api.el('div', {
    className: 'ms-board',
    role: 'group',
    'aria-label': 'Minesweeper board',
  });

  const scrollEl = api.el('div', { className: 'ms-scroll' }, boardEl);
  const wrap = api.el('div', { className: 'ms-wrap' }, hud, scrollEl);
  root.append(wrap);

  function indexOf(r, c) {
    return r * cols + c;
  }

  function inBounds(r, c) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
  }

  function forEachNeighbor(r, c, fn) {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) fn(nr, nc);
      }
    }
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function updateTimerDisplay() {
    timerText.textContent = `${elapsedSec}s`;
  }

  function startTimer() {
    stopTimer();
    startTime = Date.now();
    elapsedSec = 0;
    updateTimerDisplay();
    timerId = window.setInterval(() => {
      const next = Math.floor((Date.now() - startTime) / 1000);
      if (next !== elapsedSec) {
        elapsedSec = next;
        updateTimerDisplay();
      }
    }, 250);
  }

  function updateMinesScore() {
    api.setScore(totalMines - flagCount, 'Mines');
  }

  function syncFlagMode() {
    flagModeBtn.setAttribute('aria-pressed', String(flagMode));
    modeText.textContent = flagMode ? 'Flag mode' : 'Reveal mode';
  }

  function toggleFlagMode() {
    flagMode = !flagMode;
    syncFlagMode();
    api.sound.play('tick');
  }

  function renderCell(cell) {
    const { btn, r, c } = cell;
    const rowNum = r + 1;
    const colNum = c + 1;

    btn.removeAttribute('data-n');
    btn.removeAttribute('data-wrong');

    if (cell.exploded) {
      btn.dataset.state = 'exploded';
      btn.textContent = MINE_GLYPH;
      btn.setAttribute('aria-label', `Row ${rowNum}, Column ${colNum}, mine`);
      return;
    }

    if (gameOver && cell.mine && !cell.flagged) {
      btn.dataset.state = 'mine';
      btn.textContent = MINE_GLYPH;
      btn.setAttribute('aria-label', `Row ${rowNum}, Column ${colNum}, mine`);
      return;
    }

    if (cell.flagged) {
      btn.dataset.state = 'flagged';
      btn.textContent = FLAG_GLYPH;
      if (gameOver && !cell.mine) {
        btn.setAttribute('data-wrong', 'true');
      }
      btn.setAttribute('aria-label', `Row ${rowNum}, Column ${colNum}, flagged`);
      return;
    }

    if (cell.revealed) {
      btn.dataset.state = 'revealed';
      if (cell.adj > 0) {
        btn.dataset.n = String(cell.adj);
        btn.textContent = String(cell.adj);
      } else {
        btn.textContent = '';
      }
      btn.setAttribute('aria-label', `Row ${rowNum}, Column ${colNum}, ${cell.adj}`);
      return;
    }

    btn.dataset.state = 'hidden';
    btn.textContent = '';
    btn.setAttribute('aria-label', `Row ${rowNum}, Column ${colNum}, hidden`);
  }

  function placeMines(safeR, safeC) {
    const excluded = new Set();
    excluded.add(indexOf(safeR, safeC));
    forEachNeighbor(safeR, safeC, (nr, nc) => excluded.add(indexOf(nr, nc)));

    const candidates = [];
    for (let i = 0; i < cells.length; i += 1) {
      if (!excluded.has(i)) candidates.push(i);
    }

    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const mineCount = Math.min(totalMines, candidates.length);
    for (let i = 0; i < mineCount; i += 1) {
      cells[candidates[i]].mine = true;
    }

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (cell.mine) continue;
      let count = 0;
      forEachNeighbor(cell.r, cell.c, (nr, nc) => {
        if (cells[indexOf(nr, nc)].mine) count += 1;
      });
      cell.adj = count;
    }
  }

  function triggerLoss(explodedCell) {
    gameOver = true;
    stopTimer();
    elapsedSec = firstClick ? 0 : Math.floor((Date.now() - startTime) / 1000);
    updateTimerDisplay();
    explodedCell.exploded = true;

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (cell.mine || cell.flagged) {
        renderCell(cell);
      }
    }

    api.sound.play('lose');
    api.setStatus('Boom! You hit a mine. Press Restart to play again.');
  }

  function triggerWin() {
    gameOver = true;
    stopTimer();
    elapsedSec = Math.floor((Date.now() - startTime) / 1000);
    updateTimerDisplay();

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if (cell.mine && !cell.flagged) {
        cell.flagged = true;
        flagCount += 1;
        renderCell(cell);
      }
    }
    updateMinesScore();

    const isNewBest = api.setBest(elapsedSec, {
      lowerIsBetter: true,
      label: 'Best',
      format: (s) => `${s}s`,
    });
    api.sound.play('win');
    api.setStatus(
      isNewBest
        ? `Cleared in ${elapsedSec}s — new best time!`
        : `Cleared in ${elapsedSec}s! Well played.`,
    );
  }

  function revealFrom(startR, startC) {
    const startCell = cells[indexOf(startR, startC)];
    if (startCell.revealed || startCell.flagged || gameOver) return false;

    if (firstClick) {
      firstClick = false;
      placeMines(startR, startC);
      startTimer();
    }

    if (startCell.mine) {
      triggerLoss(startCell);
      return true;
    }

    const queue = [startCell];
    const visited = new Set([indexOf(startR, startC)]);
    let head = 0;
    let newlyRevealed = 0;

    while (head < queue.length) {
      const current = queue[head];
      head += 1;

      if (current.revealed || current.flagged || current.mine) continue;

      current.revealed = true;
      revealedCount += 1;
      newlyRevealed += 1;
      renderCell(current);

      if (current.adj === 0) {
        forEachNeighbor(current.r, current.c, (nr, nc) => {
          const nIdx = indexOf(nr, nc);
          if (visited.has(nIdx)) return;
          const neighbor = cells[nIdx];
          if (!neighbor.revealed && !neighbor.flagged && !neighbor.mine) {
            visited.add(nIdx);
            queue.push(neighbor);
          }
        });
      }
    }

    if (newlyRevealed > 0) {
      const safeTotal = rows * cols - totalMines;
      if (revealedCount >= safeTotal) {
        triggerWin();
      } else {
        api.sound.play('move');
      }
      return true;
    }

    return false;
  }

  function chordReveal(cell) {
    if (!cell.revealed || cell.adj === 0 || gameOver) return;

    let adjacentFlags = 0;
    forEachNeighbor(cell.r, cell.c, (nr, nc) => {
      if (cells[indexOf(nr, nc)].flagged) adjacentFlags += 1;
    });

    if (adjacentFlags !== cell.adj) return;

    let hitMine = null;
    let revealedAny = false;
    const targets = [];

    forEachNeighbor(cell.r, cell.c, (nr, nc) => {
      const neighbor = cells[indexOf(nr, nc)];
      if (!neighbor.revealed && !neighbor.flagged) {
        targets.push(neighbor);
      }
    });

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      if (target.mine) {
        hitMine = target;
        break;
      }
      if (revealFrom(target.r, target.c)) {
        revealedAny = true;
      }
      if (gameOver) return;
    }

    if (hitMine) {
      triggerLoss(hitMine);
    } else if (!revealedAny) {
      return;
    }
  }

  function toggleFlag(cell) {
    if (gameOver || cell.revealed) return;
    cell.flagged = !cell.flagged;
    flagCount += cell.flagged ? 1 : -1;
    renderCell(cell);
    updateMinesScore();
    api.sound.play('tick');
  }

  function handleCellClick(cell) {
    if (gameOver) return;

    if (cell.revealed) {
      chordReveal(cell);
      return;
    }

    if (flagMode) {
      toggleFlag(cell);
      return;
    }

    if (cell.flagged) return;
    revealFrom(cell.r, cell.c);
  }

  function buildBoard() {
    const cfg = DIFFICULTIES[difficulty];
    rows = cfg.rows;
    cols = cfg.cols;
    totalMines = cfg.mines;
    cells = [];

    boardEl.dataset.difficulty = difficulty;
    api.clear(boardEl);

    const fragment = document.createDocumentFragment();
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cell = {
          r,
          c,
          mine: false,
          revealed: false,
          flagged: false,
          exploded: false,
          adj: 0,
          btn: null,
        };

        const btn = api.el('button', {
          type: 'button',
          className: 'ms-cell',
          'data-state': 'hidden',
          'aria-label': `Row ${r + 1}, Column ${c + 1}, hidden`,
          onClick: () => handleCellClick(cell),
          onContextmenu: (e) => {
            e.preventDefault();
            toggleFlag(cell);
          },
        });

        cell.btn = btn;
        cells.push(cell);
        fragment.append(btn);
      }
    }

    boardEl.append(fragment);
  }

  function reset() {
    stopTimer();
    firstClick = true;
    gameOver = false;
    revealedCount = 0;
    flagCount = 0;
    elapsedSec = 0;
    startTime = 0;

    updateTimerDisplay();
    buildBoard();
    updateMinesScore();
    syncFlagMode();
    api.setStatus('Click any cell to start — your first click is always safe.');
  }

  api.onKeys({
    f: () => toggleFlagMode(),
  });
  api.onReset(reset);
  api.onCleanup(stopTimer);

  api.registerAgent({
    description: 'Reveal, flag, or chord a cell (0-indexed row and col) on the Minesweeper board.',
    moveSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['reveal', 'flag', 'chord'],
        },
        row: {
          type: 'integer',
          minimum: 0,
        },
        col: {
          type: 'integer',
          minimum: 0,
        },
      },
      required: ['action', 'row', 'col'],
    },
    getState() {
      const board = [];
      for (let r = 0; r < rows; r += 1) {
        const row = [];
        for (let c = 0; c < cols; c += 1) {
          const cell = cells[indexOf(r, c)];
          if (cell.exploded) {
            row.push('X');
          } else if (gameOver && cell.mine && !cell.flagged) {
            row.push('*');
          } else if (cell.flagged) {
            row.push('F');
          } else if (cell.revealed) {
            row.push(String(cell.adj));
          } else {
            row.push('.');
          }
        }
        board.push(row);
      }

      const status = !gameOver ? 'playing' : cells.some((c) => c.exploded) ? 'lost' : 'won';
      return {
        difficulty,
        rows,
        cols,
        minesLeft: totalMines - flagCount,
        status,
        elapsedSec,
        board,
      };
    },
    move({ action, row, col } = {}) {
      if (gameOver) {
        return { ok: false, error: 'Game is over.' };
      }
      if (!Number.isInteger(row) || !Number.isInteger(col) || !inBounds(row, col)) {
        return { ok: false, error: 'Coordinates out of bounds.' };
      }
      if (action !== 'reveal' && action !== 'flag' && action !== 'chord') {
        return { ok: false, error: 'Action must be reveal, flag, or chord.' };
      }

      const cell = cells[indexOf(row, col)];
      if (action === 'reveal') {
        if (cell.revealed) return { ok: false, error: 'Cell is already revealed.' };
        if (cell.flagged) return { ok: false, error: 'Cell is flagged.' };
        revealFrom(row, col);
        return { ok: true };
      }
      if (action === 'flag') {
        if (cell.revealed) return { ok: false, error: 'Cannot flag a revealed cell.' };
        toggleFlag(cell);
        return { ok: true };
      }
      if (!cell.revealed) {
        return { ok: false, error: 'Cannot chord an unrevealed cell.' };
      }
      chordReveal(cell);
      return { ok: true };
    },
  });

  reset();

  return { reset };
}
