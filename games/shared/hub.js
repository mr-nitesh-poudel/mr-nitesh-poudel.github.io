/**
 * Renders the /games/ hub catalog dynamically from registry.js.
 */

import { CATEGORIES, GAMES } from '../registry.js';
import { registerWebMcpTool } from './agent.js';
import { clear, el } from './dom.js';

function renderCard(game) {
  const isReady = game.status === 'ready';
  const badge = isReady ? 'Play →' : 'Coming soon';

  const content = [
    el(
      'div',
      { className: 'hub-card__head' },
      el('span', { className: 'hub-card__title' }, game.title),
      el('span', { className: 'hub-card__badge' }, badge),
    ),
    el('p', { className: 'hub-card__desc' }, game.description),
  ];

  if (isReady) {
    return el(
      'li',
      null,
      el('a', { className: 'hub-card', href: `./${game.slug}/` }, ...content),
    );
  }

  return el(
    'li',
    null,
    el('div', { className: 'hub-card hub-card--planned', 'aria-disabled': 'true' }, ...content),
  );
}

function renderHub() {
  const root = document.getElementById('games-catalog');
  if (!root) return;

  const sections = CATEGORIES.map((category) => {
    const items = GAMES.filter((game) => game.category === category.id);
    if (items.length === 0) return null;

    const headingId = `cat-${category.id}`;
    return el(
      'section',
      { className: 'row hub-section', 'aria-labelledby': headingId },
      el('h2', { id: headingId }, category.label),
      el('ul', { className: 'hub-list' }, ...items.map(renderCard)),
    );
  }).filter(Boolean);

  clear(root);
  root.append(...sections);
}

function listGames() {
  return GAMES.filter((game) => game.status === 'ready').map((game) => ({
    slug: game.slug,
    title: game.title,
    category: game.category,
    description: game.description,
    url: new URL(`./${game.slug}/`, window.location.href).href,
  }));
}

window.__gamesHub = { listGames };

const unregisterListGames = registerWebMcpTool({
  name: 'list_games',
  description: 'List all playable browser games on this site.',
  inputSchema: { type: 'object', properties: {} },
  execute: async () => ({ games: listGames() }),
});

window.addEventListener('pagehide', unregisterListGames, { once: true });

renderHub();
