/**
 * Classic Snake — plug-and-play game module.
 * 20×20 grid rendered on a 400×400 canvas with buffered direction queue,
 * smooth speed ramp, pause/resume, keyboard + swipe + D-pad controls.
 */

const GRID_SIZE = 20;
const CELL = 20;
const BOARD_PX = GRID_SIZE * CELL; // 400
const MAX_CELLS = GRID_SIZE * GRID_SIZE;
const MAX_QUEUE = 2;

const BASE_TICK_MS = 135;
const MIN_TICK_MS = 65;
const SPEED_STEP_MS = 2;

const COLORS = {
  bg: '#121212',
  grid: '#1d1d1d',
  head: '#ededed',
  body: '#a3a3a3',
  food: '#538d4e',
  eye: '#121212',
};

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function isOpposite(a, b) {
  return a.x === -b.x && a.y === -b.y;
}

function tickDelayForScore(score) {
  return Math.max(MIN_TICK_MS, BASE_TICK_MS - score * SPEED_STEP_MS);
}

export function mount(root, api) {
  const canvas = api.el('canvas', {
    className: 'snake-canvas',
    width: BOARD_PX,
    height: BOARD_PX,
    role: 'img',
    'aria-label': 'Snake game board',
  });
  const ctx = canvas.getContext('2d');

  const wrap = api.el('div', {
    className: 'snake-wrap',
    'data-state': 'ready',
  });

  const pauseBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: togglePause,
    },
    'Pause',
  );

  api.addControls(pauseBtn);

  // State
  let snake = [];
  let dir = DIRS.right;
  let dirQueue = [];
  let food = null;
  let score = 0;
  let state = 'ready'; // 'ready' | 'running' | 'paused' | 'gameover' | 'won'
  let timerId = null;

  function setState(next) {
    state = next;
    wrap.dataset.state = next;
    syncPauseButton();
  }

  function syncPauseButton() {
    if (state === 'paused') {
      pauseBtn.textContent = 'Resume';
      pauseBtn.disabled = false;
      pauseBtn.setAttribute('aria-pressed', 'true');
    } else if (state === 'running') {
      pauseBtn.textContent = 'Pause';
      pauseBtn.disabled = false;
      pauseBtn.setAttribute('aria-pressed', 'false');
    } else {
      pauseBtn.textContent = 'Pause';
      pauseBtn.disabled = true;
      pauseBtn.setAttribute('aria-pressed', 'false');
    }
  }

  function stopLoop() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  }

  function scheduleNextTick() {
    stopLoop();
    if (state !== 'running') return;
    timerId = window.setTimeout(step, tickDelayForScore(score));
  }

  function placeFood() {
    if (snake.length >= MAX_CELLS) {
      food = null;
      return;
    }
    const occupied = new Set();
    for (let i = 0; i < snake.length; i += 1) {
      occupied.add(snake[i].y * GRID_SIZE + snake[i].x);
    }
    const free = [];
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        if (!occupied.has(y * GRID_SIZE + x)) {
          free.push({ x, y });
        }
      }
    }
    food = free[Math.floor(Math.random() * free.length)];
  }

  function drawGrid() {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i += 1) {
      const pos = i * CELL + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, BOARD_PX);
      ctx.moveTo(0, pos);
      ctx.lineTo(BOARD_PX, pos);
    }
    ctx.stroke();
  }

  function drawFood() {
    if (!food) return;
    const cx = food.x * CELL + CELL / 2;
    const cy = food.y * CELL + CELL / 2;
    ctx.fillStyle = COLORS.food;
    ctx.beginPath();
    ctx.arc(cx, cy, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEyes(head) {
    const px = head.x * CELL;
    const py = head.y * CELL;
    const size = 2.5;
    let e1;
    let e2;

    if (dir === DIRS.right) {
      e1 = { x: px + CELL - 6, y: py + 5.5 };
      e2 = { x: px + CELL - 6, y: py + CELL - 5.5 };
    } else if (dir === DIRS.left) {
      e1 = { x: px + 6, y: py + 5.5 };
      e2 = { x: px + 6, y: py + CELL - 5.5 };
    } else if (dir === DIRS.up) {
      e1 = { x: px + 5.5, y: py + 6 };
      e2 = { x: px + CELL - 5.5, y: py + 6 };
    } else {
      e1 = { x: px + 5.5, y: py + CELL - 6 };
      e2 = { x: px + CELL - 5.5, y: py + CELL - 6 };
    }

    ctx.fillStyle = COLORS.eye;
    ctx.beginPath();
    ctx.arc(e1.x, e1.y, size * 0.65, 0, Math.PI * 2);
    ctx.arc(e2.x, e2.y, size * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSnake() {
    for (let i = snake.length - 1; i >= 0; i -= 1) {
      const seg = snake[i];
      const pad = i === 0 ? 1 : 2;
      ctx.fillStyle = i === 0 ? COLORS.head : COLORS.body;
      ctx.fillRect(
        seg.x * CELL + pad,
        seg.y * CELL + pad,
        CELL - pad * 2,
        CELL - pad * 2,
      );
    }
    if (snake.length > 0) {
      drawEyes(snake[0]);
    }
  }

  function render() {
    if (!ctx) return;
    drawGrid();
    drawFood();
    drawSnake();
  }

  function finishGame(won) {
    stopLoop();
    setState(won ? 'won' : 'gameover');
    const isNewBest = api.setBest(score);
    if (won) {
      api.sound.play('win');
      api.setStatus(
        `Perfect game! You filled the entire board (${score}). Press Space or Restart to play again.`,
      );
    } else {
      api.sound.play('lose');
      api.setStatus(
        isNewBest && score > 0
          ? `Game over — new personal best: ${score}! Press Space or Restart.`
          : `Game over — score: ${score}. Press Space or Restart.`,
      );
    }
    render();
  }

  function step() {
    if (state !== 'running') return;

    if (dirQueue.length > 0) {
      dir = dirQueue.shift();
    }

    const head = snake[0];
    const next = { x: head.x + dir.x, y: head.y + dir.y };

    // Wall collision
    if (next.x < 0 || next.x >= GRID_SIZE || next.y < 0 || next.y >= GRID_SIZE) {
      finishGame(false);
      return;
    }

    const eating = food !== null && next.x === food.x && next.y === food.y;

    // Self collision (ignore tail cell if it moves away this tick)
    const checkLength = eating ? snake.length : snake.length - 1;
    for (let i = 0; i < checkLength; i += 1) {
      if (snake[i].x === next.x && snake[i].y === next.y) {
        finishGame(false);
        return;
      }
    }

    snake.unshift(next);

    if (eating) {
      score += 1;
      api.setScore(score);
      const isNewBest = api.setBest(score);
      if (snake.length >= MAX_CELLS) {
        finishGame(true);
        return;
      }
      placeFood();
      api.sound.play('match');
      api.setStatus(isNewBest ? `New best: ${score}!` : `Score: ${score}`);
    } else {
      snake.pop();
    }

    render();
    scheduleNextTick();
  }

  function startRunning() {
    if (state === 'ready' || state === 'paused') {
      setState('running');
      api.setStatus('Playing — eat the green food and avoid collisions.');
      scheduleNextTick();
    }
  }

  function queueDirection(name) {
    const nextDir = DIRS[name];
    if (!nextDir) return;
    if (state === 'gameover' || state === 'won') return;

    const lastDir = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : dir;

    if (state === 'ready') {
      if (isOpposite(dir, nextDir)) return;
      dir = nextDir;
      api.sound.play('move');
      startRunning();
      return;
    }

    if (state === 'paused') {
      if (!isOpposite(lastDir, nextDir) && nextDir !== lastDir && dirQueue.length < MAX_QUEUE) {
        dirQueue.push(nextDir);
      }
      startRunning();
      return;
    }

    if (nextDir === lastDir || isOpposite(lastDir, nextDir)) return;
    if (dirQueue.length >= MAX_QUEUE) return;

    dirQueue.push(nextDir);
    api.sound.play('move');
  }

  function togglePause() {
    if (state === 'running') {
      stopLoop();
      setState('paused');
      api.setStatus('Paused — press Space or Resume to continue.');
    } else if (state === 'paused') {
      startRunning();
    } else if (state === 'ready') {
      startRunning();
    }
  }

  function reset() {
    stopLoop();
    const midY = Math.floor(GRID_SIZE / 2);
    const startX = Math.floor(GRID_SIZE / 2);
    snake = [
      { x: startX, y: midY },
      { x: startX - 1, y: midY },
      { x: startX - 2, y: midY },
    ];
    dir = DIRS.right;
    dirQueue = [];
    score = 0;
    placeFood();
    api.setScore(0);
    setState('ready');
    api.setStatus('Press an arrow key, WASD, or swipe to start.');
    render();
  }

  function makeDpadButton(name, symbol, label) {
    return api.el(
      'button',
      {
        type: 'button',
        className: `btn snake-dpad__btn snake-dpad__${name}`,
        'aria-label': label,
        onClick: () => queueDirection(name),
      },
      symbol,
    );
  }

  const dpad = api.el(
    'div',
    { className: 'snake-dpad', role: 'group', 'aria-label': 'Direction controls' },
    makeDpadButton('up', '▲', 'Up'),
    makeDpadButton('left', '◀', 'Left'),
    makeDpadButton('down', '▼', 'Down'),
    makeDpadButton('right', '▶', 'Right'),
  );

  wrap.append(api.el('div', { className: 'snake-board' }, canvas), dpad);
  root.append(wrap);

  api.onKeys({
    ArrowUp: () => queueDirection('up'),
    w: () => queueDirection('up'),
    ArrowDown: () => queueDirection('down'),
    s: () => queueDirection('down'),
    ArrowLeft: () => queueDirection('left'),
    a: () => queueDirection('left'),
    ArrowRight: () => queueDirection('right'),
    d: () => queueDirection('right'),
    ' ': () => {
      if (state === 'gameover' || state === 'won') {
        reset();
      } else {
        togglePause();
      }
    },
  });

  api.onSwipe(canvas, queueDirection);
  api.onReset(reset);
  api.onCleanup(stopLoop);

  reset();

  return { reset };
}
