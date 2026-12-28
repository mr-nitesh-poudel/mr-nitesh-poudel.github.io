/**
 * Single source of truth for all games in /games/.
 *
 * To plug in a new game:
 *   1. Copy games/_template/ to games/<slug>/
 *   2. Implement export function mount(root, api) in games/<slug>/game.js
 *   3. Add an entry here (or flip status from 'planned' to 'ready')
 */

export const CATEGORIES = [
  { id: 'puzzle', label: 'Puzzle & Logic' },
  { id: 'arcade', label: 'Classic Arcade' },
  { id: 'toys', label: 'Dev & Interactive Toys' },
];

export const GAMES = [
  // Puzzle & Logic
  {
    slug: 'tic-tac-toe',
    title: 'Tic-Tac-Toe',
    category: 'puzzle',
    description: 'Two-player local mode or play against a Minimax AI with Easy and Unbeatable levels.',
    controls: 'Click or tap a cell to place your mark.',
    status: 'ready',
  },
  {
    slug: 'five-letters',
    title: 'Five Letters',
    category: 'puzzle',
    description: 'Guess the hidden 5-letter word in six tries. Includes Daily and Unlimited modes.',
    controls: 'Type letters on your keyboard or use the on-screen keys. Enter submits.',
    status: 'ready',
  },
  {
    slug: 'minesweeper',
    title: 'Minesweeper',
    category: 'puzzle',
    description: 'Classic mine-clearing grid with Beginner, Intermediate, and Expert boards.',
    controls: 'Click to reveal, right-click (or toggle Flag mode) to flag mines.',
    status: 'ready',
  },
  {
    slug: '2048',
    title: '2048',
    category: 'puzzle',
    description: 'Slide and merge matching tiles on a 4×4 grid to reach 2048.',
    controls: 'Use arrow keys, WASD, or swipe on touch devices.',
    status: 'ready',
  },
  {
    slug: 'lights-out',
    title: 'Lights Out',
    category: 'puzzle',
    description: 'Toggle a 5×5 grid of lights and their orthogonal neighbors until all are dark.',
    controls: 'Click or tap any tile to flip it and its neighbors.',
    status: 'ready',
  },
  {
    slug: 'memory',
    title: 'Memory Match',
    category: 'puzzle',
    description: 'Flip minimalist symbol cards to match all pairs in as few moves as possible.',
    controls: 'Click or tap cards to flip them over.',
    status: 'ready',
  },

  // Classic Arcade
  {
    slug: 'snake',
    title: 'Snake',
    category: 'arcade',
    description: 'Guide the snake across a monochrome grid, collect food, and avoid collisions.',
    controls: 'Use arrow keys, WASD, or swipe to steer. Space pauses.',
    status: 'ready',
  },
  {
    slug: 'pong',
    title: 'Pong',
    category: 'arcade',
    description: 'Retro paddle tennis against an adaptive AI opponent. First to 7 wins.',
    controls: 'Move with W/S, arrow keys, mouse, or touch drag.',
    status: 'ready',
  },
  {
    slug: 'breakout',
    title: 'Breakout',
    category: 'arcade',
    description: 'Clear rows of bricks with angled paddle rebounds and multiple stages.',
    controls: 'Move paddle with arrow keys, A/D, mouse, or touch drag. Space launches.',
    status: 'ready',
  },

  // Dev & Interactive Toys
  {
    slug: 'typing',
    title: 'Typing Test',
    category: 'toys',
    description: 'Measure your typing speed (WPM) and accuracy on plain words or code snippets.',
    controls: 'Start typing anywhere to begin the countdown.',
    status: 'ready',
  },
  {
    slug: 'reaction',
    title: 'Reaction Time',
    category: 'toys',
    description: 'Five-round millisecond reflex benchmark tracking average and personal best.',
    controls: 'Wait for the signal, then click or press Space as fast as you can.',
    status: 'ready',
  },
  {
    slug: 'life',
    title: 'Game of Life',
    category: 'toys',
    description: "Conway's cellular automaton sandbox with drawing tools, speed control, and presets.",
    controls: 'Click or drag to toggle cells. Space plays or pauses.',
    status: 'ready',
  },
];

/**
 * Look up a game entry by slug.
 * @param {string} slug
 */
export function getGame(slug) {
  return GAMES.find((game) => game.slug === slug) ?? null;
}
