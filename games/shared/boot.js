/**
 * Zero-inline-JS game bootstrapper.
 * Reads data-game="<slug>" from #app, dynamically imports ../<slug>/game.js,
 * and mounts it into the shared shell.
 */

import { getGame } from '../registry.js';
import { clear, el } from './dom.js';
import { mountGame } from './shell.js';

const SLUG_RE = /^[a-z0-9_-]+$/;

function showError(container, message) {
  clear(container);
  container.append(
    el(
      'div',
      { className: 'game-page' },
      el('nav', { className: 'top-nav' }, el('a', { href: '../' }, '< All games')),
      el('main', { id: 'main', tabindex: '-1' }, el('p', { className: 'game-error' }, message)),
    ),
  );
}

async function boot() {
  const container = document.querySelector('[data-game]');
  if (!container) return;

  const slug = container.dataset.game;
  if (!slug || !SLUG_RE.test(slug)) {
    showError(container, 'Invalid game identifier.');
    return;
  }

  const meta =
    getGame(slug) ??
    (slug === '_template'
      ? {
          slug: '_template',
          title: 'Game Template',
          description: 'Starter blueprint for new plug-and-play games.',
          controls: 'Click the button or press Space to test scoring and sound.',
        }
      : { slug, title: slug, description: '' });

  try {
    const mod = await import(`../${slug}/game.js`);
    if (typeof mod.mount !== 'function') {
      throw new Error(`Module "../${slug}/game.js" must export a mount(root, api) function.`);
    }
    mountGame(meta, mod, container);
  } catch (err) {
    console.error(err);
    showError(container, `Could not load "${meta.title}".`);
  }
}

boot();
