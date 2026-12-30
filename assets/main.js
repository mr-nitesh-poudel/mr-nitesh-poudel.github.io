// Zero-dependency, Trusted-Types-safe interactive controller for niteshpoudel.com.
// Strictly avoids innerHTML / outerHTML / insertAdjacentHTML.

const REDUCED_QUERY = window.matchMedia('(prefers-reduced-motion: reduce)');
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
const navLinks = Array.from(document.querySelectorAll('.chrome-nav a'));
const sections = Array.from(document.querySelectorAll('main > section[id]'));
const counterEl = document.getElementById('section-counter');
const motionToggleBtn = document.getElementById('motion-toggle');
const progressBarEl = document.querySelector('.scroll-progress');
const roleRailItems = Array.from(document.querySelectorAll('.role-rail-item[data-track]'));

const tuiCmdEl = document.getElementById('tui-cmd');
const tuiInstalledEl = document.getElementById('tui-installed');
const tuiSplitEl = document.querySelector('.tui-split');
const chessBoardEl = document.getElementById('chess-board');
const chessNotationEl = document.getElementById('chess-notation');
const replayBtn = document.getElementById('replay-tui');
const copyBtn = document.getElementById('copy-brew');

let motionPaused = REDUCED_QUERY.matches;
let activeTuiTimers = [];
let tuiHasPlayed = false;

function isMotionAllowed() {
  return !motionPaused && !REDUCED_QUERY.matches;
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

  // Type install command character-by-character
  const charDelay = 28;
  for (let i = 1; i <= INSTALL_CMD.length; i++) {
    const t = window.setTimeout(() => {
      if (tuiCmdEl) tuiCmdEl.textContent = INSTALL_CMD.slice(0, i);
    }, 120 + i * charDelay);
    activeTuiTimers.push(t);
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
    }, afterType + 360),
  );

  // Step through opening moves
  CHESS_MOVES.forEach((move, idx) => {
    const t = window.setTimeout(() => {
      const piece = board[move.from[0]][move.from[1]];
      board[move.from[0]][move.from[1]] = '';
      board[move.to[0]][move.to[1]] = piece;
      renderBoard(board, [move.from, move.to]);
      if (chessNotationEl) chessNotationEl.textContent = move.notation;
    }, afterType + 920 + idx * 780);
    activeTuiTimers.push(t);
  });
}

function setActiveSection(id) {
  const total = String(sections.length).padStart(2, '0');
  let activeIndex = 0;

  navLinks.forEach((link, idx) => {
    const match = link.getAttribute('href') === `#${id}`;
    link.setAttribute('aria-current', match ? 'true' : 'false');
    if (!supportsScrollTargetGroup) {
      link.classList.toggle('target-current', match);
    }
    if (match) activeIndex = idx;
  });

  if (counterEl) {
    counterEl.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${total}`;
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

// Pause / Play motion toggle
if (motionToggleBtn) {
  motionToggleBtn.addEventListener('click', () => {
    motionPaused = !motionPaused;
    htmlEl.dataset.motion = motionPaused ? 'paused' : 'running';
    updateMotionButton();
    if (motionPaused) {
      document.querySelectorAll('.reveal-group').forEach((el) => el.classList.add('is-visible'));
      showFinalTuiState();
    } else if (progressBarEl && !supportsScrollTimeline) {
      updateFallbackProgress();
    }
  });
}

REDUCED_QUERY.addEventListener('change', (e) => {
  motionPaused = e.matches;
  htmlEl.dataset.motion = motionPaused ? 'paused' : 'running';
  updateMotionButton();
  if (motionPaused) {
    htmlEl.classList.remove('js-motion');
    document.querySelectorAll('.reveal-group').forEach((el) => el.classList.add('is-visible'));
    showFinalTuiState();
  }
});

// Scroll progress bar fallback when CSS scroll-driven animations are unavailable
const supportsScrollTimeline =
  CSS.supports && CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)');

let progressTicking = false;
function updateFallbackProgress() {
  if (!progressBarEl) return;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  progressBarEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

if (!supportsScrollTimeline) {
  updateFallbackProgress();
  window.addEventListener(
    'scroll',
    () => {
      if (!progressTicking) {
        progressTicking = true;
        window.requestAnimationFrame(() => {
          updateFallbackProgress();
          progressTicking = false;
        });
      }
    },
    { passive: true },
  );
  window.addEventListener('resize', updateFallbackProgress, { passive: true });
}

// Native CSS Scrollspy + accessible aria-current / section counter
const supportsScrollTargetGroup = CSS.supports && CSS.supports('scroll-target-group: auto');

if (supportsScrollTargetGroup) {
  const syncFromTargetCurrent = () => {
    const current = document.querySelector('.chrome-nav a:target-current');
    if (current) {
      const id = current.getAttribute('href').slice(1);
      setActiveSection(id);
    }
  };
  syncFromTargetCurrent();
  document.addEventListener('scrollend', syncFromTargetCurrent);
}

// Reliable active section fallback (also keeps counter synced during active drag/scroll)
const sectionObserver = new IntersectionObserver(
  (entries) => {
    let best = null;
    for (const entry of entries) {
      if (entry.isIntersecting) {
        if (!best || entry.intersectionRatio > best.intersectionRatio) {
          best = entry;
        }
      }
    }
    if (best && best.target.id) {
      setActiveSection(best.target.id);
    }
  },
  { rootMargin: '-25% 0px -45% 0px', threshold: [0, 0.25, 0.5, 0.75] },
);

sections.forEach((section) => sectionObserver.observe(section));

// Experience left-rail active item tracker
if (roleRailItems.length > 0) {
  const expObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const activeId = entry.target.id;
          roleRailItems.forEach((item) => {
            item.classList.toggle('is-active', item.dataset.track === activeId);
          });
        }
      }
    },
    { rootMargin: '-25% 0px -55% 0px', threshold: 0 },
  );

  roleRailItems.forEach((item) => {
    const target = document.getElementById(item.dataset.track);
    if (target) expObserver.observe(target);
  });
}

// Scroll-triggered reveal observer for .reveal-group
const revealGroups = Array.from(document.querySelectorAll('.reveal-group'));
if (isMotionAllowed() && revealGroups.length > 0) {
  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
  );
  revealGroups.forEach((el) => revealObserver.observe(el));
} else {
  revealGroups.forEach((el) => el.classList.add('is-visible'));
}

// Trigger tui-tui sequence once when #projects enters viewport
const projectsSection = document.getElementById('projects');
if (projectsSection && isMotionAllowed()) {
  const tuiObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (entry.isIntersecting && !tuiHasPlayed) {
          tuiHasPlayed = true;
          playTuiSequence();
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.25 },
  );
  tuiObserver.observe(projectsSection);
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
