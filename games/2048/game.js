/**
 * 2048 — plug-and-play sliding tile puzzle.
 *
 * Contract:
 *   export function mount(root, api) -> { reset }
 */

const SIZE = 4;

const ROTATIONS = {
  left: 0,
  up: 3,
  right: 2,
  down: 1,
};

function createEmptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function rotateCW(grid) {
  const next = createEmptyGrid();
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      next[c][SIZE - 1 - r] = grid[r][c];
    }
  }
  return next;
}

function rotateGrid(grid, times) {
  let result = cloneGrid(grid);
  const count = ((times % 4) + 4) % 4;
  for (let i = 0; i < count; i += 1) {
    result = rotateCW(result);
  }
  return result;
}

function mapCoordBack(r, c, rotations) {
  const steps = ((4 - rotations) % 4 + 4) % 4;
  let rr = r;
  let cc = c;
  for (let i = 0; i < steps; i += 1) {
    const nextR = cc;
    const nextC = SIZE - 1 - rr;
    rr = nextR;
    cc = nextC;
  }
  return `${rr},${cc}`;
}

function slideAndMergeLeft(row) {
  const nonZero = row.filter((v) => v !== 0);
  const result = [];
  const mergedCols = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      mergedCols.push(result.length);
      result.push(merged);
      gained += merged;
      i += 2;
    } else {
      result.push(nonZero[i]);
      i += 1;
    }
  }

  while (result.length < SIZE) {
    result.push(0);
  }

  const changed = result.some((v, idx) => v !== row[idx]);
  return { row: result, gained, changed, mergedCols };
}

function canMove(grid) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const val = grid[r][c];
      if (val === 0) return true;
      if (c + 1 < SIZE && grid[r][c + 1] === val) return true;
      if (r + 1 < SIZE && grid[r + 1][c] === val) return true;
    }
  }
  return false;
}

function hasValue(grid, target) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c] === target) return true;
    }
  }
  return false;
}

function tileAttr(value) {
  if (value === 0) return null;
  return value > 2048 ? 'super' : String(value);
}

export function mount(root, api) {
  let grid = createEmptyGrid();
  let score = 0;
  let won = false;
  let over = false;
  let prevState = null;

  const tiles = [];

  const boardEl = api.el('div', {
    className: 'g2048-board',
    role: 'grid',
    'aria-label': '2048 game board',
  });

  for (let r = 0; r < SIZE; r += 1) {
    const rowEl = api.el('div', { className: 'g2048-row', role: 'row' });
    const rowTiles = [];
    for (let c = 0; c < SIZE; c += 1) {
      const tileEl = api.el('div', { className: 'g2048-tile', role: 'gridcell' });
      rowTiles.push(tileEl);
      rowEl.append(tileEl);
    }
    tiles.push(rowTiles);
    boardEl.append(rowEl);
  }

  const undoBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      disabled: true,
      onClick: undo,
    },
    'Undo',
  );

  api.addControls(undoBtn);

  function syncUndo() {
    undoBtn.disabled = prevState === null;
  }

  function render(newKey = null, mergedKeys = null) {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const val = grid[r][c];
        const cell = tiles[r][c];
        const key = `${r},${c}`;

        cell.classList.remove('is-new', 'is-merged');
        cell.textContent = val === 0 ? '' : String(val);

        const dataVal = tileAttr(val);
        if (dataVal === null) {
          cell.removeAttribute('data-v');
          cell.setAttribute('aria-label', 'Empty');
        } else {
          cell.setAttribute('data-v', dataVal);
          cell.setAttribute('aria-label', String(val));
        }

        if (newKey === key) {
          // Force reflow only when replaying CSS animations on the same cell
          void cell.offsetWidth;
          cell.classList.add('is-new');
        } else if (mergedKeys && mergedKeys.has(key)) {
          void cell.offsetWidth;
          cell.classList.add('is-merged');
        }
      }
    }
  }

  function spawnRandomTile() {
    const empty = [];
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (grid[r][c] === 0) empty.push([r, c]);
      }
    }
    if (empty.length === 0) return null;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    grid[r][c] = Math.random() < 0.9 ? 2 : 4;
    return `${r},${c}`;
  }

  function move(direction) {
    if (over) return;
    const rotations = ROTATIONS[direction];
    if (rotations === undefined) return;

    const working = rotateGrid(grid, rotations);
    let changed = false;
    let gained = 0;
    const mergedKeys = new Set();

    for (let r = 0; r < SIZE; r += 1) {
      const outcome = slideAndMergeLeft(working[r]);
      working[r] = outcome.row;
      if (outcome.changed) changed = true;
      gained += outcome.gained;
      for (const col of outcome.mergedCols) {
        mergedKeys.add(mapCoordBack(r, col, rotations));
      }
    }

    if (!changed) return;

    prevState = {
      grid: cloneGrid(grid),
      score,
      won,
      over,
    };

    grid = rotateGrid(working, 4 - rotations);
    score += gained;
    const newKey = spawnRandomTile();

    api.setScore(score);
    api.setBest(score);
    syncUndo();
    render(newKey, mergedKeys);

    const reached2048 = !won && hasValue(grid, 2048);
    if (reached2048) {
      won = true;
      api.sound.play('win');
      api.setStatus('You reached 2048! Keep going or restart.');
    } else if (!canMove(grid)) {
      over = true;
      api.sound.play('lose');
      api.setStatus(`Game over! Final score: ${score}. Press Undo or Restart.`);
    } else {
      api.sound.play(gained > 0 ? 'match' : 'move');
      api.setStatus(won ? '2048 reached — keep merging!' : 'Combine matching tiles to reach 2048.');
    }
  }

  function undo() {
    if (!prevState) return;
    grid = cloneGrid(prevState.grid);
    score = prevState.score;
    won = prevState.won;
    over = prevState.over;
    prevState = null;

    api.setScore(score);
    syncUndo();
    render();
    api.sound.play('tick');
    api.setStatus('Undid last move.');
  }

  function reset() {
    grid = createEmptyGrid();
    score = 0;
    won = false;
    over = false;
    prevState = null;

    spawnRandomTile();
    const secondKey = spawnRandomTile();

    api.setScore(0);
    syncUndo();
    render(secondKey);
    api.setStatus('Use arrow keys, WASD, or swipe to combine tiles.');
  }

  api.onKeys({
    ArrowLeft: () => move('left'),
    ArrowRight: () => move('right'),
    ArrowUp: () => move('up'),
    ArrowDown: () => move('down'),
    a: () => move('left'),
    d: () => move('right'),
    w: () => move('up'),
    s: () => move('down'),
    z: undo,
  });

  api.onSwipe(boardEl, move);
  api.onReset(reset);

  api.registerAgent({
    description: 'Slide tiles up, down, left, or right, or undo the previous move.',
    moveSchema: {
      type: 'object',
      properties: {
        direction: {
          type: 'string',
          enum: ['up', 'down', 'left', 'right', 'undo'],
        },
      },
      required: ['direction'],
    },
    getState() {
      return {
        grid: grid.map((r) => r.slice()),
        score,
        won,
        over,
        canUndo: Boolean(prevState),
      };
    },
    move({ direction } = {}) {
      if (direction === 'undo') {
        if (!prevState) {
          return { ok: false, error: 'Nothing to undo.' };
        }
        undo();
        return { ok: true };
      }
      if (
        direction === 'up' ||
        direction === 'down' ||
        direction === 'left' ||
        direction === 'right'
      ) {
        if (over) {
          return { ok: false, error: 'Game is over.' };
        }
        move(direction);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid direction.' };
    },
  });

  root.append(boardEl);
  reset();

  return { reset };
}
