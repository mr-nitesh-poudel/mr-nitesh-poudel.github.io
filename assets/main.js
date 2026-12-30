// Zero-dependency, Trusted-Types-safe full-viewport slide deck controller for niteshpoudel.com.
// Strictly avoids innerHTML / outerHTML / insertAdjacentHTML.

const REDUCED_QUERY = window.matchMedia('(prefers-reduced-motion: reduce)');
const DESKTOP_DECK_QUERY = window.matchMedia('(min-width: 56rem) and (min-height: 44rem)');
const INSTALL_CMD = 'brew install mr-nitesh-poudel/tap/tuitui';

const INITIAL_BOARD = [
  ['♜', '♞', '♝', '♛', '♚', '♝', '♞', '♜'],
  ['♟', '♟', '♟', '♟', '♟', '♟', '♟', '♟'],
  ['', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', '', ''],
  ['♙', '♙', '♙', '♙', '♙', '♙', '♙', '♙'],
  ['♖', '♘', '♗', '♕', '♔', '♗', '♘', '♖'],
];

const CHESS_MOVES = [
  { from: [6, 4], to: [4, 4], notation: '1. e4' },
  { from: [1, 4], to: [3, 4], notation: '1. e4 e5' },
  { from: [7, 6], to: [5, 5], notation: '1. e4 e5 2. Nf3' },
];

const WHITE_PIECES = new Set(['♔', '♕', '♖', '♗', '♘', '♙']);

const htmlEl = document.documentElement;
const deckEl = document.getElementById('main');
const slides = Array.from(document.querySelectorAll('main > section.slide[id]'));
const navLinks = Array.from(document.querySelectorAll('.chrome-nav a'));
const counterEl = document.getElementById('section-counter');
const prevBtn = document.getElementById('prev-slide');
const nextBtn = document.getElementById('next-slide');
const motionToggleBtn = document.getElementById('motion-toggle');
const progressBarEl = document.querySelector('.scroll-progress');
const scrollCueBtn = document.querySelector('[data-next-slide]');

const tuiCmdEl = document.getElementById('tui-cmd');
const tuiInstalledEl = document.getElementById('tui-installed');
const tuiSplitEl = document.querySelector('.tui-split');
const chessBoardEl = document.getElementById('chess-board');
const chessNotationEl = document.getElementById('chess-notation');
const replayBtn = document.getElementById('replay-tui');
const copyBtn = document.getElementById('copy-brew');

let motionPaused = REDUCED_QUERY.matches;
let activeSlideIndex = 0;
let wheelLockedUntil = 0;
let activeTuiTimers = [];
let tuiHasPlayed = false;

function isMotionAllowed() {
  return !motionPaused && !REDUCED_QUERY.matches;
}

function isDeckMode() {
  return DESKTOP_DECK_QUERY.matches;
}

function updateMotionButton() {
  if (!motionToggleBtn) return;
  motionToggleBtn.textContent = motionPaused ? 'Play motion' : 'Pause motion';
}

function clearTuiTimers() {
  while (activeTuiTimers.length > 0) {
    window.clearTimeout(activeTuiTimers.pop());
  }
}

function cloneBoard(src) {
  return src.map((row) => row.slice());
}

function renderBoard(board, highlights = []) {
  if (!chessBoardEl) return;
  const squares = chessBoardEl.children;
  if (squares.length !== 64) return;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = squares[r * 8 + c];
      const piece = board[r][c];
      const isLight = (r + c) % 2 === 0;
      const isHl = highlights.some(([hr, hc]) => hr === r && hc === c);

      sq.textContent = piece;
      sq.className = isLight ? 'sq sq--light' : 'sq sq--dark';
      if (piece) {
        sq.classList.add(WHITE_PIECES.has(piece) ? 'sq--white' : 'sq--black');
      }
      if (isHl) {
        sq.classList.add('is-highlight');
      }
    }
  }
}

function showFinalTuiState() {
  clearTuiTimers();
  if (tuiCmdEl) tuiCmdEl.textContent = INSTALL_CMD;
  if (tuiInstalledEl) tuiInstalledEl.classList.remove('is-hidden');
  if (tuiSplitEl) tuiSplitEl.classList.remove('is-pending');

  const board = cloneBoard(INITIAL_BOARD);
  let lastMove = [];
  for (const m of CHESS_MOVES) {
    const piece = board[m.from[0]][m.from[1]];
    board[m.from[0]][m.from[1]] = '';
    board[m.to[0]][m.to[1]] = piece;
    lastMove = [m.from, m.to];
  }
  renderBoard(board, lastMove);
  if (chessNotationEl) {
    chessNotationEl.textContent = CHESS_MOVES[CHESS_MOVES.length - 1].notation;
  }
}

function playTuiSequence() {
  if (!isMotionAllowed()) {
    showFinalTuiState();
    return;
  }

  clearTuiTimers();
  const board = cloneBoard(INITIAL_BOARD);
  renderBoard(board, []);
  if (tuiCmdEl) tuiCmdEl.textContent = '';
  if (tuiInstalledEl) tuiInstalledEl.classList.add('is-hidden');
  if (tuiSplitEl) tuiSplitEl.classList.add('is-pending');
  if (chessNotationEl) chessNotationEl.textContent = 'READY · WHITE';

  const charDelay = 26;
  for (let i = 1; i <= INSTALL_CMD.length; i++) {
    activeTuiTimers.push(
      window.setTimeout(() => {
        if (tuiCmdEl) tuiCmdEl.textContent = INSTALL_CMD.slice(0, i);
      }, 120 + i * charDelay),
    );
  }

  const afterType = 120 + INSTALL_CMD.length * charDelay;

  activeTuiTimers.push(
    window.setTimeout(() => {
      if (tuiInstalledEl) tuiInstalledEl.classList.remove('is-hidden');
    }, afterType + 140),
  );

  activeTuiTimers.push(
    window.setTimeout(() => {
      if (tuiSplitEl) tuiSplitEl.classList.remove('is-pending');
    }, afterType + 340),
  );

  CHESS_MOVES.forEach((move, idx) => {
    activeTuiTimers.push(
      window.setTimeout(() => {
        const piece = board[move.from[0]][move.from[1]];
        board[move.from[0]][move.from[1]] = '';
        board[move.to[0]][move.to[1]] = piece;
        renderBoard(board, [move.from, move.to]);
        if (chessNotationEl) chessNotationEl.textContent = move.notation;
      }, afterType + 860 + idx * 760),
    );
  });
}

function updateProgressFromScroll() {
  if (!progressBarEl) return;
  if (isDeckMode() && deckEl) {
    const maxScroll = Math.max(1, deckEl.scrollHeight - deckEl.clientHeight);
    const ratio = Math.min(1, Math.max(0, deckEl.scrollTop / maxScroll));
    progressBarEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  } else {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    progressBarEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
}

function setActiveSlide(index) {
  const clamped = Math.max(0, Math.min(slides.length - 1, index));
  const changed = clamped !== activeSlideIndex;
  activeSlideIndex = clamped;
  const activeSlide = slides[clamped];
  const activeId = activeSlide ? activeSlide.id : 'hero';

  slides.forEach((slide, idx) => {
    slide.classList.toggle('is-active', idx === clamped);
  });

  navLinks.forEach((link) => {
    const match = link.getAttribute('href') === `#${activeId}`;
    link.classList.toggle('target-current', match);
    if (match) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  if (counterEl) {
    const cur = String(clamped + 1).padStart(2, '0');
    const tot = String(slides.length).padStart(2, '0');
    counterEl.textContent = `${cur} / ${tot}`;
  }

  if (prevBtn) prevBtn.disabled = clamped === 0;
  if (nextBtn) nextBtn.disabled = clamped === slides.length - 1;

  if (activeId === 'projects' && !tuiHasPlayed) {
    tuiHasPlayed = true;
    playTuiSequence();
  }

  if (changed && progressBarEl && isDeckMode()) {
    const ratio = slides.length > 1 ? clamped / (slides.length - 1) : 1;
    progressBarEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
}

function goToSlide(index) {
  const clamped = Math.max(0, Math.min(slides.length - 1, index));
  const target = slides[clamped];
  if (!target) return;

  setActiveSlide(clamped);

  if (isDeckMode() && deckEl) {
    deckEl.scrollTo({
      top: clamped * deckEl.clientHeight,
      behavior: isMotionAllowed() ? 'smooth' : 'instant',
    });
  } else {
    target.scrollIntoView({
      behavior: isMotionAllowed() ? 'smooth' : 'instant',
      block: 'start',
    });
  }
}

// Progressive motion opt-in
if (REDUCED_QUERY.matches) {
  htmlEl.dataset.motion = 'paused';
} else {
  htmlEl.classList.add('js-motion');
  htmlEl.dataset.motion = 'running';
}
updateMotionButton();
setActiveSlide(0);
updateProgressFromScroll();

// Pause / Play motion toggle
if (motionToggleBtn) {
  motionToggleBtn.addEventListener('click', () => {
    motionPaused = !motionPaused;
    htmlEl.dataset.motion = motionPaused ? 'paused' : 'running';
    updateMotionButton();
    if (motionPaused) {
      showFinalTuiState();
    }
  });
}

REDUCED_QUERY.addEventListener('change', (e) => {
  motionPaused = e.matches;
  htmlEl.dataset.motion = motionPaused ? 'paused' : 'running';
  updateMotionButton();
  if (motionPaused) {
    htmlEl.classList.remove('js-motion');
    showFinalTuiState();
  }
});

// Wheel gesture stepping on desktop: one scroll flick = one full slide transition
if (deckEl) {
  deckEl.addEventListener(
    'wheel',
    (event) => {
      if (!isDeckMode()) return;
      if (event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaY) < 16) return;

      event.preventDefault();
      const now = performance.now();
      if (now < wheelLockedUntil) return;

      const dir = event.deltaY > 0 ? 1 : -1;
      const nextIndex = Math.max(0, Math.min(slides.length - 1, activeSlideIndex + dir));
      if (nextIndex !== activeSlideIndex) {
        wheelLockedUntil = now + 620;
        goToSlide(nextIndex);
      }
    },
    { passive: false },
  );

  // Sync progress bar during native scroll/drag
  let rafPending = false;
  deckEl.addEventListener(
    'scroll',
    () => {
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(() => {
          updateProgressFromScroll();
          rafPending = false;
        });
      }
    },
    { passive: true },
  );

  // Native scrollsnapchange when supported
  if ('onscrollsnapchange' in HTMLElement.prototype) {
    deckEl.addEventListener('scrollsnapchange', (event) => {
      const snapped = event.snapTargetBlock;
      if (!snapped) return;
      const idx = slides.indexOf(snapped);
      if (idx !== -1) {
        setActiveSlide(idx);
      }
    });
  }
}

// Window scroll progress for mobile / short viewports
window.addEventListener(
  'scroll',
  () => {
    if (!isDeckMode()) {
      updateProgressFromScroll();
    }
  },
  { passive: true },
);

// IntersectionObserver fallback & active slide sync across both desktop and mobile
const slideObserver = new IntersectionObserver(
  (entries) => {
    let best = null;
    for (const entry of entries) {
      if (entry.isIntersecting) {
        if (!best || entry.intersectionRatio > best.intersectionRatio) {
          best = entry;
        }
      }
    }
    if (best) {
      const idx = slides.indexOf(best.target);
      if (idx !== -1) {
        setActiveSlide(idx);
      }
    }
  },
  { threshold: [0.45, 0.7] },
);

slides.forEach((slide) => slideObserver.observe(slide));

// Keyboard slide navigation on desktop
window.addEventListener('keydown', (event) => {
  if (!isDeckMode()) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;

  const tag = document.activeElement ? document.activeElement.tagName : '';
  const isInteractive = tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA';

  if (event.key === 'ArrowDown' || event.key === 'PageDown') {
    event.preventDefault();
    goToSlide(activeSlideIndex + 1);
  } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
    event.preventDefault();
    goToSlide(activeSlideIndex - 1);
  } else if (event.key === ' ' && !isInteractive) {
    event.preventDefault();
    goToSlide(activeSlideIndex + (event.shiftKey ? -1 : 1));
  } else if (event.key === 'Home') {
    event.preventDefault();
    goToSlide(0);
  } else if (event.key === 'End') {
    event.preventDefault();
    goToSlide(slides.length - 1);
  }
});

// Anchor link interception for crisp slide jumps
document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener('click', (event) => {
    const id = anchor.getAttribute('href').slice(1);
    const idx = slides.findIndex((s) => s.id === id);
    if (idx !== -1) {
      event.preventDefault();
      goToSlide(idx);
      if (history.replaceState) {
        history.replaceState(null, '', `#${id}`);
      }
    }
  });
});

// Prev / Next chrome buttons & Hero scroll cue
if (prevBtn) {
  prevBtn.addEventListener('click', () => goToSlide(activeSlideIndex - 1));
}
if (nextBtn) {
  nextBtn.addEventListener('click', () => goToSlide(activeSlideIndex + 1));
}
if (scrollCueBtn) {
  scrollCueBtn.addEventListener('click', () => goToSlide(1));
}

// Replay & Copy buttons
if (replayBtn) {
  replayBtn.addEventListener('click', () => {
    if (!isMotionAllowed()) {
      motionPaused = false;
      htmlEl.dataset.motion = 'running';
      htmlEl.classList.add('js-motion');
      updateMotionButton();
    }
    tuiHasPlayed = true;
    playTuiSequence();
  });
}

if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      copyBtn.textContent = 'Copied';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1800);
    } catch {
      copyBtn.textContent = 'Failed';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1800);
    }
  });
}
