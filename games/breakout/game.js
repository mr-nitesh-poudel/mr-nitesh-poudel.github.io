/**
 * Breakout — Classic brick-breaker game.
 *
 * Contract:
 *   export function mount(root, api) -> { reset: () => void }
 */

const WIDTH = 480;
const HEIGHT = 360;

const COLS = 10;
const ROWS = 5;
const BRICK_GAP = 4;
const BRICK_SIDE_PAD = 18;
const BRICK_TOP = 52;
const BRICK_W = (WIDTH - BRICK_SIDE_PAD * 2 - BRICK_GAP * (COLS - 1)) / COLS;
const BRICK_H = 18;

const PADDLE_W = 84;
const PADDLE_H = 12;
const PADDLE_Y = HEIGHT - 28;
const PADDLE_SPEED = 360;

const BALL_R = 6;
const BASE_BALL_SPEED = 260;
const SPEED_STEP = 22;
const MAX_BALL_SPEED = 420;
const MAX_BOUNCE_ANGLE = Math.PI * 0.36; // ~65 deg from vertical

const INITIAL_LIVES = 3;

// Muted dark-mode row colors (top to bottom)
const ROW_COLORS = [
  '#b85c5c', // muted crimson
  '#b8824c', // muted amber-rust
  '#b0a04c', // muted ochre
  '#5c8f62', // muted sage
  '#587da1', // muted slate blue
];

const ROW_POINTS = [50, 40, 30, 20, 10];

// 4 looping 5x10 level layouts (1 = brick, 0 = empty)
const LEVELS = [
  // Level 1: Classic wall
  [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  ],
  // Level 2: Checkerboard
  [
    [1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
    [0, 1, 0, 1, 0, 0, 1, 0, 1, 0],
    [1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
    [0, 1, 0, 1, 0, 0, 1, 0, 1, 0],
    [1, 1, 1, 0, 1, 1, 0, 1, 1, 1],
  ],
  // Level 3: Castle arch
  [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
    [1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
    [1, 1, 1, 0, 0, 0, 0, 1, 1, 1],
    [1, 1, 1, 1, 0, 0, 1, 1, 1, 1],
  ],
  // Level 4: Diamond fortress
  [
    [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
    [0, 1, 1, 1, 0, 0, 1, 1, 1, 0],
    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
    [0, 1, 1, 1, 0, 0, 1, 1, 1, 0],
    [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
  ],
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function buildBricks(levelIndex) {
  const layout = LEVELS[levelIndex % LEVELS.length];
  const bricks = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (layout[r][c]) {
        bricks.push({
          x: BRICK_SIDE_PAD + c * (BRICK_W + BRICK_GAP),
          y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
          w: BRICK_W,
          h: BRICK_H,
          color: ROW_COLORS[r],
          points: ROW_POINTS[r],
          alive: true,
        });
      }
    }
  }
  return bricks;
}

export function mount(root, api) {
  const canvas = api.el('canvas', {
    className: 'bo-canvas',
    width: WIDTH,
    height: HEIGHT,
    'aria-label': 'Breakout game canvas',
  });
  const ctx = canvas.getContext('2d');

  const pauseBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: togglePauseOrLaunch,
    },
    'Pause',
  );
  api.addControls(pauseBtn);

  // Game state: 'serving' | 'playing' | 'paused' | 'gameover'
  let state = 'serving';
  let score = 0;
  let lives = INITIAL_LIVES;
  let level = 1;
  let bricks = [];

  const paddle = { x: (WIDTH - PADDLE_W) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
  const ball = { x: WIDTH / 2, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, r: BALL_R };

  const heldKeys = new Set();
  let pointerDragging = false;
  let pointerMoved = false;
  let pointerDownX = 0;
  let rafId = 0;
  let lastTime = 0;
  let destroyed = false;

  function currentSpeed() {
    return Math.min(MAX_BALL_SPEED, BASE_BALL_SPEED + (level - 1) * SPEED_STEP);
  }

  function parkBallOnPaddle() {
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r - 1;
    ball.vx = 0;
    ball.vy = 0;
  }

  function syncUI(extraNote) {
    canvas.dataset.state = state;
    if (state === 'paused') {
      pauseBtn.textContent = 'Resume';
      pauseBtn.disabled = false;
    } else if (state === 'gameover') {
      pauseBtn.textContent = 'Pause';
      pauseBtn.disabled = true;
    } else {
      pauseBtn.textContent = 'Pause';
      pauseBtn.disabled = state === 'serving';
    }

    if (extraNote) {
      api.setStatus(extraNote);
    } else if (state === 'serving') {
      api.setStatus(`Level ${level} · Lives: ${lives} — Press Space or click canvas to launch.`);
    } else if (state === 'playing') {
      api.setStatus(`Level ${level} · Lives: ${lives}`);
    } else if (state === 'paused') {
      api.setStatus(`Paused · Level ${level} · Lives: ${lives} — Press Space or Resume.`);
    } else if (state === 'gameover') {
      api.setStatus(`Game over · Level ${level} · Final score: ${score} — Press Space or Restart.`);
    }
  }

  function launchBall() {
    if (state !== 'serving') return;
    const speed = currentSpeed();
    // Launch upward with a slight random horizontal tilt
    const angle = (Math.random() * 0.5 - 0.25) * Math.PI * 0.6;
    ball.vx = speed * Math.sin(angle);
    ball.vy = -speed * Math.cos(angle);
    state = 'playing';
    api.sound.play('move');
    syncUI();
  }

  function togglePauseOrLaunch() {
    if (state === 'serving') {
      launchBall();
    } else if (state === 'playing') {
      state = 'paused';
      api.sound.play('tick');
      syncUI();
    } else if (state === 'paused') {
      state = 'playing';
      lastTime = performance.now();
      api.sound.play('tick');
      syncUI();
    } else if (state === 'gameover') {
      reset();
    }
  }

  function reset() {
    score = 0;
    lives = INITIAL_LIVES;
    level = 1;
    bricks = buildBricks(level - 1);
    paddle.x = (WIDTH - PADDLE_W) / 2;
    state = 'serving';
    parkBallOnPaddle();
    api.setScore(0);
    syncUI();
    draw();
  }

  function nextLevel() {
    level += 1;
    bricks = buildBricks(level - 1);
    paddle.x = (WIDTH - PADDLE_W) / 2;
    state = 'serving';
    parkBallOnPaddle();
    api.sound.play('win');
    syncUI(`Level ${level - 1} cleared! · Level ${level} · Lives: ${lives} — Press Space to launch.`);
  }

  function loseLife() {
    lives -= 1;
    if (lives <= 0) {
      lives = 0;
      state = 'gameover';
      const isNewBest = api.setBest(score);
      api.sound.play('lose');
      syncUI(
        isNewBest
          ? `Game over · New best: ${score}! · Press Space or Restart.`
          : `Game over · Final score: ${score} · Level ${level} — Press Space or Restart.`,
      );
    } else {
      state = 'serving';
      parkBallOnPaddle();
      api.sound.play('lose');
      syncUI(`Ball lost · Level ${level} · Lives: ${lives} — Press Space or click to launch.`);
    }
  }

  function update(dt) {
    if (state === 'paused' || state === 'gameover') return;

    // Keyboard paddle movement
    let moveDir = 0;
    if (heldKeys.has('ArrowLeft') || heldKeys.has('a')) moveDir -= 1;
    if (heldKeys.has('ArrowRight') || heldKeys.has('d')) moveDir += 1;
    if (moveDir !== 0) {
      paddle.x = clamp(paddle.x + moveDir * PADDLE_SPEED * dt, 0, WIDTH - paddle.w);
    }

    if (state === 'serving') {
      parkBallOnPaddle();
      return;
    }

    // Move ball
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Wall collisions
    if (ball.x - ball.r < 0) {
      ball.x = ball.r;
      ball.vx = Math.abs(ball.vx);
      api.sound.play('tick');
    } else if (ball.x + ball.r > WIDTH) {
      ball.x = WIDTH - ball.r;
      ball.vx = -Math.abs(ball.vx);
      api.sound.play('tick');
    }

    if (ball.y - ball.r < 0) {
      ball.y = ball.r;
      ball.vy = Math.abs(ball.vy);
      api.sound.play('tick');
    }

    // Bottom edge -> lose life
    if (ball.y - ball.r > HEIGHT) {
      loseLife();
      return;
    }

    // Paddle collision (angled bounce based on hit offset)
    if (
      ball.vy > 0 &&
      ball.x + ball.r >= paddle.x &&
      ball.x - ball.r <= paddle.x + paddle.w &&
      ball.y + ball.r >= paddle.y &&
      ball.y - ball.r <= paddle.y + paddle.h
    ) {
      const paddleCenter = paddle.x + paddle.w / 2;
      const offset = clamp((ball.x - paddleCenter) / (paddle.w / 2), -1, 1);
      const angle = offset * MAX_BOUNCE_ANGLE;
      const speed = currentSpeed();
      ball.vx = speed * Math.sin(angle);
      ball.vy = -speed * Math.cos(angle);
      ball.y = paddle.y - ball.r - 0.5;
      api.sound.play('move');
    }

    // Brick AABB collision (at most one brick per frame for clean bounces)
    let remaining = 0;
    let hitHandled = false;
    for (let i = 0; i < bricks.length; i += 1) {
      const b = bricks[i];
      if (!b.alive) continue;
      remaining += 1;

      if (hitHandled) continue;

      const closestX = clamp(ball.x, b.x, b.x + b.w);
      const closestY = clamp(ball.y, b.y, b.y + b.h);
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;

      if (dx * dx + dy * dy <= ball.r * ball.r) {
        b.alive = false;
        remaining -= 1;
        hitHandled = true;

        // Resolve bounce axis using minimum penetration into brick AABB
        const overlapLeft = ball.x + ball.r - b.x;
        const overlapRight = b.x + b.w - (ball.x - ball.r);
        const overlapTop = ball.y + ball.r - b.y;
        const overlapBottom = b.y + b.h - (ball.y - ball.r);
        const minOverlapX = Math.min(overlapLeft, overlapRight);
        const minOverlapY = Math.min(overlapTop, overlapBottom);

        if (minOverlapX < minOverlapY) {
          ball.vx = overlapLeft < overlapRight ? -Math.abs(ball.vx) : Math.abs(ball.vx);
          ball.x = overlapLeft < overlapRight ? b.x - ball.r : b.x + b.w + ball.r;
        } else {
          ball.vy = overlapTop < overlapBottom ? -Math.abs(ball.vy) : Math.abs(ball.vy);
          ball.y = overlapTop < overlapBottom ? b.y - ball.r : b.y + b.h + ball.r;
        }

        score += b.points;
        api.setScore(score);
        api.setBest(score);
        api.sound.play('match');
      }
    }

    if (remaining === 0) {
      nextLevel();
    }
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawOverlay(title, subtitle) {
    ctx.fillStyle = 'rgba(18, 18, 18, 0.72)';
    ctx.fillRect(0, HEIGHT / 2 - 42, WIDTH, 84);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#ededed';
    ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(title, WIDTH / 2, HEIGHT / 2 - 12);

    ctx.fillStyle = '#b0b0b0';
    ctx.font = '400 13px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(subtitle, WIDTH / 2, HEIGHT / 2 + 16);
  }

  function draw() {
    // Dark background
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle top HUD bar inside canvas for quick glance
    ctx.fillStyle = '#8f8f8f';
    ctx.font = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`LVL ${level}`, 18, 16);

    // Life pips on top-right
    for (let i = 0; i < INITIAL_LIVES; i += 1) {
      ctx.beginPath();
      ctx.arc(WIDTH - 18 - i * 16, 22, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = i < lives ? '#ededed' : '#2e2e2e';
      ctx.fill();
    }

    // Bricks
    for (let i = 0; i < bricks.length; i += 1) {
      const b = bricks[i];
      if (!b.alive) continue;
      ctx.fillStyle = b.color;
      drawRoundedRect(b.x, b.y, b.w, b.h, 3);
      // Subtle top highlight for depth without bright glare
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(b.x + 2, b.y + 1, b.w - 4, 2);
    }

    // Paddle
    ctx.fillStyle = '#ededed';
    drawRoundedRect(paddle.x, paddle.y, paddle.w, paddle.h, 4);

    // Ball
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ededed';
    ctx.fill();

    // State overlays
    if (state === 'serving') {
      drawOverlay(`Level ${level}`, 'Press Space or click canvas to launch');
    } else if (state === 'paused') {
      drawOverlay('Paused', 'Press Space or Resume to continue');
    } else if (state === 'gameover') {
      drawOverlay('Game Over', `Score: ${score} — Press Space or Restart`);
    }
  }

  function loop(now) {
    if (destroyed) return;
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    update(dt);
    draw();

    rafId = requestAnimationFrame(loop);
  }

  // Keyboard handling (held-key tracking + Space toggle)
  function normalizeKey(key) {
    if (key === 'ArrowLeft' || key === 'ArrowRight') return key;
    if (key === 'a' || key === 'A') return 'a';
    if (key === 'd' || key === 'D') return 'd';
    return null;
  }

  function onKeyDown(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const norm = normalizeKey(e.key);
    if (norm) {
      e.preventDefault();
      heldKeys.add(norm);
      return;
    }

    if (e.key === ' ' && !e.repeat) {
      if (tag === 'BUTTON' || tag === 'A') return;
      e.preventDefault();
      togglePauseOrLaunch();
    }
  }

  function onKeyUp(e) {
    const norm = normalizeKey(e.key);
    if (norm) {
      heldKeys.delete(norm);
    }
  }

  function onBlur() {
    heldKeys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // Pointer drag + tap-to-launch/pause on canvas
  function movePaddleToClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * WIDTH;
    paddle.x = clamp(x - paddle.w / 2, 0, WIDTH - paddle.w);
    if (state === 'serving') {
      parkBallOnPaddle();
    }
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDragging = true;
    pointerMoved = false;
    pointerDownX = e.clientX;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unavailable
      }
    }
    if (state !== 'paused' && state !== 'gameover') {
      movePaddleToClientX(e.clientX);
    }
  }

  function onPointerMove(e) {
    if (!pointerDragging) return;
    if (Math.abs(e.clientX - pointerDownX) > 6) {
      pointerMoved = true;
    }
    if (state !== 'paused' && state !== 'gameover') {
      movePaddleToClientX(e.clientX);
    }
  }

  function onPointerUp(e) {
    if (!pointerDragging) return;
    pointerDragging = false;
    if (typeof canvas.releasePointerCapture === 'function') {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (!pointerMoved) {
      togglePauseOrLaunch();
    }
  }

  function onPointerCancel() {
    pointerDragging = false;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  api.onReset(reset);
  api.onCleanup(() => {
    destroyed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    heldKeys.clear();
  });

  root.append(api.el('div', { className: 'bo-wrap' }, canvas));
  reset();
  rafId = requestAnimationFrame(loop);

  return { reset };
}
