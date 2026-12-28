/**
 * Conway's Game of Life — 50x30 toroidal cellular automaton.
 *
 * Contract:
 *   export function mount(root, api) -> { reset: () => void }
 */

const COLS = 50;
const ROWS = 30;
const CELL_SIZE = 12;
const WIDTH = COLS * CELL_SIZE;
const HEIGHT = ROWS * CELL_SIZE;
const TOTAL = COLS * ROWS;

const BG_COLOR = '#121212';
const GRID_COLOR = '#1d1d1d';
const CELL_COLOR = '#ededed';

const SPEEDS = {
  slow: 260,
  normal: 110,
  fast: 40,
};

const PRESETS = {
  gosper: [
    [0, 4], [0, 5], [1, 4], [1, 5],
    [10, 4], [10, 5], [10, 6],
    [11, 3], [11, 7],
    [12, 2], [12, 8],
    [13, 2], [13, 8],
    [14, 5],
    [15, 3], [15, 7],
    [16, 4], [16, 5], [16, 6],
    [17, 5],
    [20, 2], [20, 3], [20, 4],
    [21, 2], [21, 3], [21, 4],
    [22, 1], [22, 5],
    [24, 0], [24, 1], [24, 5], [24, 6],
    [34, 2], [34, 3], [35, 2], [35, 3],
  ],
  glider: [
    [1, 0], [2, 1], [0, 2], [1, 2], [2, 2],
  ],
  pulsar: (() => {
    const pts = [];
    const bars = [2, 3, 4, 8, 9, 10];
    const lines = [0, 5, 7, 12];
    for (const y of lines) {
      for (const x of bars) pts.push([x, y]);
    }
    for (const x of lines) {
      for (const y of bars) pts.push([x, y]);
    }
    return pts;
  })(),
  lwss: [
    [1, 0], [4, 0],
    [0, 1],
    [0, 2], [4, 2],
    [0, 3], [1, 3], [2, 3], [3, 3],
  ],
  beacon: [
    [0, 0], [1, 0],
    [0, 1],
    [3, 2],
    [2, 3], [3, 3],
  ],
};

function idx(x, y) {
  return y * COLS + x;
}

export function mount(root, api) {
  let grid = new Uint8Array(TOTAL);
  let nextGrid = new Uint8Array(TOTAL);
  let generation = 0;
  let running = false;
  let speedKey = 'normal';
  let currentPreset = 'gosper';
  let rafId = null;
  let lastTick = 0;

  let isDrawing = false;
  let drawValue = 1;
  let lastDrawIdx = -1;

  const canvas = api.el('canvas', {
    className: 'life-canvas',
    width: WIDTH,
    height: HEIGHT,
    role: 'img',
    'aria-label': 'Game of Life 50 by 30 grid. Click and drag to toggle cells.',
  });
  const ctx = canvas.getContext('2d');

  const playBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn btn--primary',
      'aria-pressed': 'false',
      onClick: togglePlay,
    },
    'Play',
  );

  const stepBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: stepOnce,
    },
    'Step',
  );

  const randomBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: randomize,
    },
    'Random',
  );

  const clearBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: clearGrid,
    },
    'Clear',
  );

  const speedSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Simulation speed',
      onChange: (e) => {
        const val = e.target.value;
        if (val in SPEEDS) {
          speedKey = val;
          updateStatus();
        }
      },
    },
    api.el('option', { value: 'slow' }, 'Slow'),
    api.el('option', { value: 'normal', selected: true }, 'Normal'),
    api.el('option', { value: 'fast' }, 'Fast'),
  );

  const presetSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Load preset pattern',
      onChange: (e) => {
        const val = e.target.value;
        if (val in PRESETS) {
          currentPreset = val;
          stop();
          loadPreset(val);
        }
      },
    },
    api.el('option', { value: 'glider' }, 'Glider'),
    api.el('option', { value: 'pulsar' }, 'Pulsar'),
    api.el('option', { value: 'gosper', selected: true }, 'Gosper Gun'),
    api.el('option', { value: 'lwss' }, 'LWSS'),
    api.el('option', { value: 'beacon' }, 'Beacon'),
  );

  api.addControls(playBtn, stepBtn, randomBtn, clearBtn, speedSelect, presetSelect);
  root.append(api.el('div', { className: 'life-board' }, canvas));

  function countAlive() {
    let alive = 0;
    for (let i = 0; i < TOTAL; i++) {
      alive += grid[i];
    }
    return alive;
  }

  function draw() {
    if (!ctx) return;

    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle grid lines
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= COLS; x++) {
      const px = x * CELL_SIZE + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, HEIGHT);
    }
    for (let y = 0; y <= ROWS; y++) {
      const py = y * CELL_SIZE + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(WIDTH, py);
    }
    ctx.stroke();

    // Live cells
    ctx.fillStyle = CELL_COLOR;
    for (let y = 0; y < ROWS; y++) {
      const rowOffset = y * COLS;
      const py = y * CELL_SIZE + 1;
      for (let x = 0; x < COLS; x++) {
        if (grid[rowOffset + x] === 1) {
          ctx.fillRect(x * CELL_SIZE + 1, py, CELL_SIZE - 1, CELL_SIZE - 1);
        }
      }
    }
  }

  function syncPlayButton() {
    playBtn.textContent = running ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', String(running));
  }

  function updateStatus() {
    const alive = countAlive();
    const stateLabel = running ? 'Running' : 'Paused';
    api.setScore(generation, 'Gen');
    api.setStatus(`${stateLabel} · ${alive} live ${alive === 1 ? 'cell' : 'cells'}`);
  }

  function advance() {
    for (let y = 0; y < ROWS; y++) {
      const yUp = ((y - 1 + ROWS) % ROWS) * COLS;
      const yMid = y * COLS;
      const yDown = ((y + 1) % ROWS) * COLS;

      for (let x = 0; x < COLS; x++) {
        const xLeft = (x - 1 + COLS) % COLS;
        const xRight = (x + 1) % COLS;

        const neighbors =
          grid[yUp + xLeft] +
          grid[yUp + x] +
          grid[yUp + xRight] +
          grid[yMid + xLeft] +
          grid[yMid + xRight] +
          grid[yDown + xLeft] +
          grid[yDown + x] +
          grid[yDown + xRight];

        const cell = grid[yMid + x];
        nextGrid[yMid + x] = neighbors === 3 || (cell === 1 && neighbors === 2) ? 1 : 0;
      }
    }

    const tmp = grid;
    grid = nextGrid;
    nextGrid = tmp;
    generation += 1;
    draw();
    updateStatus();
  }

  function loop(now) {
    if (!running) {
      rafId = null;
      return;
    }

    const interval = SPEEDS[speedKey] ?? SPEEDS.normal;
    if (now - lastTick >= interval) {
      lastTick = now;
      advance();
    }

    rafId = window.requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    lastTick = performance.now();
    syncPlayButton();
    updateStatus();
    rafId = window.requestAnimationFrame(loop);
  }

  function stop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (running) {
      running = false;
      syncPlayButton();
      updateStatus();
    } else {
      syncPlayButton();
    }
  }

  function togglePlay() {
    if (running) {
      stop();
    } else {
      start();
    }
  }

  function stepOnce() {
    stop();
    advance();
  }

  function loadPreset(name) {
    const pattern = PRESETS[name];
    if (!pattern) return;

    grid.fill(0);
    generation = 0;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pattern) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const patW = maxX - minX + 1;
    const patH = maxY - minY + 1;
    const offsetX = Math.floor((COLS - patW) / 2) - minX;
    const offsetY = Math.floor((ROWS - patH) / 2) - minY;

    for (const [x, y] of pattern) {
      const gx = (x + offsetX + COLS) % COLS;
      const gy = (y + offsetY + ROWS) % ROWS;
      grid[idx(gx, gy)] = 1;
    }

    draw();
    updateStatus();
  }

  function randomize() {
    stop();
    generation = 0;
    for (let i = 0; i < TOTAL; i++) {
      grid[i] = Math.random() < 0.28 ? 1 : 0;
    }
    draw();
    updateStatus();
  }

  function clearGrid() {
    stop();
    generation = 0;
    grid.fill(0);
    draw();
    updateStatus();
  }

  function getCellIndexFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return -1;
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    const cx = Math.floor(((e.clientX - rect.left) * scaleX) / CELL_SIZE);
    const cy = Math.floor(((e.clientY - rect.top) * scaleY) / CELL_SIZE);
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return -1;
    return idx(cx, cy);
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const cellIdx = getCellIndexFromEvent(e);
    if (cellIdx === -1) return;

    isDrawing = true;
    drawValue = grid[cellIdx] === 1 ? 0 : 1;
    lastDrawIdx = cellIdx;

    if (typeof canvas.setPointerCapture === 'function') {
      canvas.setPointerCapture(e.pointerId);
    }

    grid[cellIdx] = drawValue;
    draw();
    updateStatus();
  }

  function onPointerMove(e) {
    if (!isDrawing) return;
    const cellIdx = getCellIndexFromEvent(e);
    if (cellIdx === -1 || cellIdx === lastDrawIdx) return;

    lastDrawIdx = cellIdx;
    if (grid[cellIdx] !== drawValue) {
      grid[cellIdx] = drawValue;
      draw();
      updateStatus();
    }
  }

  function onPointerUp() {
    isDrawing = false;
    lastDrawIdx = -1;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  api.onCleanup(() => {
    stop();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
  });

  function reset() {
    stop();
    presetSelect.value = currentPreset;
    loadPreset(currentPreset);
  }

  api.onKeys({
    ' ': togglePlay,
    s: stepOnce,
    r: randomize,
    c: clearGrid,
  });
  api.onReset(reset);

  api.registerAgent({
    description: "Control Conway's Game of Life: toggle cells, step generations, play/pause, clear, randomize, or load a preset.",
    moveSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['toggle', 'step', 'play', 'pause', 'clear', 'random', 'preset'],
        },
        row: { type: 'integer', minimum: 0 },
        col: { type: 'integer', minimum: 0 },
        steps: { type: 'integer', minimum: 1, maximum: 100 },
        preset: {
          type: 'string',
          enum: ['glider', 'pulsar', 'gosper', 'lwss', 'beacon'],
        },
      },
      required: ['action'],
    },
    getState() {
      const liveCells = [];
      for (let y = 0; y < ROWS; y += 1) {
        const rowOffset = y * COLS;
        for (let x = 0; x < COLS; x += 1) {
          if (grid[rowOffset + x] === 1) {
            liveCells.push([y, x]);
          }
        }
      }
      return {
        width: COLS,
        height: ROWS,
        generation,
        running,
        liveCount: liveCells.length,
        liveCells,
      };
    },
    move({ action, row, col, steps, preset } = {}) {
      switch (action) {
        case 'toggle': {
          if (
            !Number.isInteger(row) ||
            row < 0 ||
            row >= ROWS ||
            !Number.isInteger(col) ||
            col < 0 ||
            col >= COLS
          ) {
            return { ok: false, error: `Row must be 0..${ROWS - 1} and col must be 0..${COLS - 1}.` };
          }
          const cellIdx = idx(col, row);
          grid[cellIdx] = grid[cellIdx] === 1 ? 0 : 1;
          draw();
          updateStatus();
          return { ok: true };
        }
        case 'step': {
          const count =
            steps === undefined
              ? 1
              : typeof steps === 'number' && Number.isFinite(steps)
                ? Math.max(1, Math.min(100, Math.floor(steps)))
                : null;
          if (count === null) {
            return { ok: false, error: 'Steps must be a finite number.' };
          }
          stop();
          for (let i = 0; i < count; i += 1) {
            advance();
          }
          return { ok: true };
        }
        case 'play':
          start();
          return { ok: true };
        case 'pause':
          stop();
          return { ok: true };
        case 'clear':
          clearGrid();
          return { ok: true };
        case 'random':
          randomize();
          return { ok: true };
        case 'preset': {
          if (typeof preset !== 'string' || !Object.hasOwn(PRESETS, preset)) {
            return { ok: false, error: 'Invalid preset name.' };
          }
          currentPreset = preset;
          presetSelect.value = preset;
          stop();
          loadPreset(preset);
          return { ok: true };
        }
        default:
          return { ok: false, error: `Unknown action: ${String(action)}.` };
      }
    },
  });

  reset();

  return { reset };
}
