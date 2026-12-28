/**
 * Pong — classic paddle game against an AI opponent.
 *
 * Contract:
 *   export function mount(root, api) -> { reset: () => void }
 */

const WIDTH = 600;
const HEIGHT = 360;
const WIN_SCORE = 7;

const PADDLE_W = 10;
const PADDLE_H = 68;
const PADDLE_MARGIN = 18;
const PLAYER_SPEED = 320;

const BALL_SIZE = 10;
const BASE_BALL_SPEED = 270;
const SPEED_RAMP = 18;
const MAX_BALL_SPEED = 520;
const MAX_BOUNCE_ANGLE = 0.92;
const SERVE_DELAY = 0.55;

const COLORS = {
  bg: '#121212',
  net: '#2a2a2a',
  fg: '#ededed',
  score: 'rgba(237, 237, 237, 0.14)',
  overlay: 'rgba(18, 18, 18, 0.62)',
  overlayText: '#ededed',
  overlaySub: '#b8b8b8',
};

const DIFFICULTIES = {
  easy: {
    label: 'Easy',
    aiSpeed: 185,
    aiReaction: 0.72,
    aiDeadzone: 14,
    aimJitter: 18,
  },
  normal: {
    label: 'Normal',
    aiSpeed: 245,
    aiReaction: 0.88,
    aiDeadzone: 8,
    aimJitter: 10,
  },
  hard: {
    label: 'Hard',
    aiSpeed: 315,
    aiReaction: 1,
    aiDeadzone: 4,
    aimJitter: 4,
  },
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function mount(root, api) {
  const savedDifficulty = api.storage.get('difficulty', 'normal');
  let difficulty = DIFFICULTIES[savedDifficulty] ? savedDifficulty : 'normal';

  const savedWins = Number(api.storage.get('wins', 0));
  const savedBest = Number(api.getBest());
  let wins = Math.max(
    Number.isFinite(savedWins) && savedWins > 0 ? savedWins : 0,
    Number.isFinite(savedBest) && savedBest > 0 ? savedBest : 0,
  );

  // 'ready' | 'playing' | 'paused' | 'over'
  let phase = 'ready';
  let playerScore = 0;
  let aiScore = 0;
  let winner = null;
  let serveTimer = 0;
  let nextServeDir = 1;
  let aiOffset = 0;

  let playerY = (HEIGHT - PADDLE_H) / 2;
  let aiY = (HEIGHT - PADDLE_H) / 2;

  const ball = {
    x: (WIDTH - BALL_SIZE) / 2,
    y: (HEIGHT - BALL_SIZE) / 2,
    vx: 0,
    vy: 0,
    speed: BASE_BALL_SPEED,
  };

  const heldKeys = new Set();
  let dragging = false;
  let activePointerId = null;
  let rafId = null;
  let lastTime = 0;

  const canvas = api.el('canvas', {
    className: 'pong-canvas',
    width: WIDTH,
    height: HEIGHT,
    role: 'img',
    'aria-label': 'Pong court. Use W and S, Up and Down arrows, or drag to move your paddle.',
  });
  const ctx = canvas.getContext('2d');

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
        if (phase === 'ready') {
          api.setStatus(`Difficulty: ${DIFFICULTIES[difficulty].label}. Press Space to start.`);
        }
      },
    },
    Object.entries(DIFFICULTIES).map(([key, cfg]) =>
      api.el('option', { value: key, selected: key === difficulty }, cfg.label),
    ),
  );
  difficultySelect.value = difficulty;

  const pauseBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: () => togglePauseOrStart(),
    },
    'Start',
  );

  api.addControls(difficultySelect, pauseBtn);
  root.append(api.el('div', { className: 'pong-wrap' }, canvas));

  function syncPauseButton() {
    if (phase === 'playing') {
      pauseBtn.textContent = 'Pause';
      pauseBtn.setAttribute('aria-pressed', 'false');
    } else if (phase === 'paused') {
      pauseBtn.textContent = 'Resume';
      pauseBtn.setAttribute('aria-pressed', 'true');
    } else if (phase === 'over') {
      pauseBtn.textContent = 'Play again';
      pauseBtn.setAttribute('aria-pressed', 'false');
    } else {
      pauseBtn.textContent = 'Start';
      pauseBtn.setAttribute('aria-pressed', 'false');
    }
  }

  function updateScoreUI() {
    api.setScore(playerScore, 'You');
    api.setBest(wins, { label: 'Wins' });
  }

  function centerBall(direction = 1) {
    ball.x = (WIDTH - BALL_SIZE) / 2;
    ball.y = (HEIGHT - BALL_SIZE) / 2;
    ball.speed = BASE_BALL_SPEED;
    const angle = (Math.random() * 0.6 - 0.3);
    ball.vx = Math.cos(angle) * ball.speed * direction;
    ball.vy = Math.sin(angle) * ball.speed;
    aiOffset = (Math.random() * 2 - 1) * DIFFICULTIES[difficulty].aimJitter;
  }

  function startLoop() {
    if (rafId !== null) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function togglePauseOrStart() {
    if (phase === 'ready') {
      phase = 'playing';
      serveTimer = 0;
      api.setStatus(`First to ${WIN_SCORE} wins.`);
      syncPauseButton();
      startLoop();
      return;
    }
    if (phase === 'playing') {
      phase = 'paused';
      api.setStatus('Paused — press Space or Resume to continue.');
      syncPauseButton();
      render();
      return;
    }
    if (phase === 'paused') {
      phase = 'playing';
      lastTime = performance.now();
      api.setStatus(`First to ${WIN_SCORE} wins.`);
      syncPauseButton();
      startLoop();
      return;
    }
    if (phase === 'over') {
      reset();
      phase = 'playing';
      api.setStatus(`First to ${WIN_SCORE} wins.`);
      syncPauseButton();
      startLoop();
    }
  }

  function reset() {
    playerScore = 0;
    aiScore = 0;
    winner = null;
    serveTimer = 0;
    nextServeDir = Math.random() < 0.5 ? 1 : -1;
    playerY = (HEIGHT - PADDLE_H) / 2;
    aiY = (HEIGHT - PADDLE_H) / 2;
    centerBall(nextServeDir);
    phase = 'ready';
    updateScoreUI();
    syncPauseButton();
    api.setStatus(`First to ${WIN_SCORE} — press Space or Start to play.`);
    render();
  }

  function handlePoint(scoredByPlayer) {
    if (scoredByPlayer) {
      playerScore += 1;
      nextServeDir = -1;
      if (playerScore >= WIN_SCORE) {
        winner = 'player';
        phase = 'over';
        wins += 1;
        api.storage.set('wins', wins);
        updateScoreUI();
        api.sound.play('win');
        api.setStatus(`You win ${playerScore}–${aiScore}! Press Space to play again.`);
        syncPauseButton();
        return;
      }
      api.sound.play('match');
    } else {
      aiScore += 1;
      nextServeDir = 1;
      if (aiScore >= WIN_SCORE) {
        winner = 'ai';
        phase = 'over';
        updateScoreUI();
        api.sound.play('lose');
        api.setStatus(`AI wins ${aiScore}–${playerScore}. Press Space to try again.`);
        syncPauseButton();
        return;
      }
      api.sound.play('tick');
    }

    updateScoreUI();
    centerBall(nextServeDir);
    serveTimer = SERVE_DELAY;
  }

  function deflectFromPaddle(paddleY, dirX) {
    const paddleCenter = paddleY + PADDLE_H / 2;
    const ballCenter = ball.y + BALL_SIZE / 2;
    const relative = clamp((ballCenter - paddleCenter) / (PADDLE_H / 2), -1, 1);
    const angle = relative * MAX_BOUNCE_ANGLE;
    ball.speed = Math.min(MAX_BALL_SPEED, ball.speed + SPEED_RAMP);
    ball.vx = Math.cos(angle) * ball.speed * dirX;
    ball.vy = Math.sin(angle) * ball.speed;
  }

  function step(dt) {
    // Player keyboard movement
    let move = 0;
    if (heldKeys.has('w') || heldKeys.has('arrowup')) move -= 1;
    if (heldKeys.has('s') || heldKeys.has('arrowdown')) move += 1;
    if (move !== 0) {
      playerY = clamp(playerY + move * PLAYER_SPEED * dt, 0, HEIGHT - PADDLE_H);
    }

    // AI movement
    const cfg = DIFFICULTIES[difficulty];
    const aiCenter = aiY + PADDLE_H / 2;
    const targetY = ball.vx > 0
      ? ball.y + BALL_SIZE / 2 + aiOffset
      : HEIGHT / 2;
    const diff = targetY - aiCenter;
    if (Math.abs(diff) > cfg.aiDeadzone) {
      const dir = diff > 0 ? 1 : -1;
      const stepSpeed = ball.vx > 0 ? cfg.aiSpeed : cfg.aiSpeed * cfg.aiReaction * 0.7;
      aiY = clamp(aiY + dir * Math.min(Math.abs(diff), stepSpeed * dt), 0, HEIGHT - PADDLE_H);
    }

    if (serveTimer > 0) {
      serveTimer = Math.max(0, serveTimer - dt);
      return;
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Top / bottom wall bounce
    if (ball.y <= 0) {
      ball.y = 0;
      ball.vy = Math.abs(ball.vy);
      api.sound.play('tick');
    } else if (ball.y + BALL_SIZE >= HEIGHT) {
      ball.y = HEIGHT - BALL_SIZE;
      ball.vy = -Math.abs(ball.vy);
      api.sound.play('tick');
    }

    const playerX = PADDLE_MARGIN;
    const aiX = WIDTH - PADDLE_MARGIN - PADDLE_W;

    // Player paddle collision (left)
    if (
      ball.vx < 0 &&
      ball.x <= playerX + PADDLE_W &&
      ball.x + BALL_SIZE >= playerX &&
      ball.y + BALL_SIZE >= playerY &&
      ball.y <= playerY + PADDLE_H
    ) {
      ball.x = playerX + PADDLE_W;
      deflectFromPaddle(playerY, 1);
      aiOffset = (Math.random() * 2 - 1) * cfg.aimJitter;
      api.sound.play('move');
    }

    // AI paddle collision (right)
    if (
      ball.vx > 0 &&
      ball.x + BALL_SIZE >= aiX &&
      ball.x <= aiX + PADDLE_W &&
      ball.y + BALL_SIZE >= aiY &&
      ball.y <= aiY + PADDLE_H
    ) {
      ball.x = aiX - BALL_SIZE;
      deflectFromPaddle(aiY, -1);
      api.sound.play('tick');
    }

    // Scoring
    if (ball.x + BALL_SIZE < 0) {
      handlePoint(false);
    } else if (ball.x > WIDTH) {
      handlePoint(true);
    }
  }

  function render() {
    if (!ctx) return;

    // Background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Dashed center net
    ctx.save();
    ctx.strokeStyle = COLORS.net;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, 10);
    ctx.lineTo(WIDTH / 2, HEIGHT - 10);
    ctx.stroke();
    ctx.restore();

    // Subtle score numbers on canvas
    ctx.fillStyle = COLORS.score;
    ctx.font = '700 56px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(playerScore), WIDTH * 0.25, 28);
    ctx.fillText(String(aiScore), WIDTH * 0.75, 28);

    // Paddles
    ctx.fillStyle = COLORS.fg;
    ctx.fillRect(PADDLE_MARGIN, Math.round(playerY), PADDLE_W, PADDLE_H);
    ctx.fillRect(WIDTH - PADDLE_MARGIN - PADDLE_W, Math.round(aiY), PADDLE_W, PADDLE_H);

    // Ball
    ctx.fillRect(Math.round(ball.x), Math.round(ball.y), BALL_SIZE, BALL_SIZE);

    // State overlay
    if (phase === 'paused' || phase === 'over' || phase === 'ready') {
      ctx.fillStyle = COLORS.overlay;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.overlayText;
      ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

      let headline = 'Press Space or Start';
      let sub = 'W / S, ↑ / ↓, or drag to move';
      if (phase === 'paused') {
        headline = 'Paused';
        sub = 'Press Space or Resume to continue';
      } else if (phase === 'over') {
        headline = winner === 'player' ? 'You win' : 'AI wins';
        sub = `${playerScore} – ${aiScore} · Press Space to play again`;
      }

      ctx.fillText(headline, WIDTH / 2, HEIGHT / 2 - 12);
      ctx.fillStyle = COLORS.overlaySub;
      ctx.font = '400 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(sub, WIDTH / 2, HEIGHT / 2 + 16);
    }
  }

  function loop(now) {
    rafId = null;
    if (phase !== 'playing') {
      render();
      return;
    }

    const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
    lastTime = now;

    step(dt);
    render();

    if (phase === 'playing') {
      rafId = requestAnimationFrame(loop);
    }
  }

  function isEditableTarget(target) {
    const tag = target?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
  }

  function onKeyDown(e) {
    if (isEditableTarget(e.target)) return;
    const key = e.key.toLowerCase();
    if (key === 'w' || key === 's' || key === 'arrowup' || key === 'arrowdown') {
      e.preventDefault();
      heldKeys.add(key);
      if (phase === 'ready') {
        togglePauseOrStart();
      }
    }
  }

  function onKeyUp(e) {
    const key = e.key.toLowerCase();
    heldKeys.delete(key);
  }

  function onBlur() {
    heldKeys.clear();
  }

  function onVisibilityChange() {
    if (document.hidden && phase === 'playing') {
      phase = 'paused';
      api.setStatus('Paused — press Space or Resume to continue.');
      syncPauseButton();
      render();
    }
  }

  function setPaddleFromPointer(clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;
    const y = ((clientY - rect.top) / rect.height) * HEIGHT;
    playerY = clamp(y - PADDLE_H / 2, 0, HEIGHT - PADDLE_H);
    if (phase !== 'playing') render();
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    activePointerId = e.pointerId;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures
      }
    }
    setPaddleFromPointer(e.clientY);
    if (phase === 'ready') {
      togglePauseOrStart();
    }
  }

  function onPointerMove(e) {
    if (!dragging || e.pointerId !== activePointerId) return;
    setPaddleFromPointer(e.clientY);
  }

  function onPointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  api.onKeys({ ' ': togglePauseOrStart });
  api.onReset(reset);

  api.onCleanup(() => {
    stopLoop();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
  });

  reset();

  return { reset };
}
