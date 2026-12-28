/**
 * Shared game shell & GameAPI factory.
 * Renders consistent page chrome and mounts any plug-and-play game module.
 */

import { attachGameAgent } from './agent.js';
import { clear, el } from './dom.js';
import { onKeys, onSwipe } from './input.js';
import { createSound } from './sound.js';
import { createStorage } from './storage.js';

/**
 * Mount a game module inside the standard dark-theme shell.
 * @param {{ slug: string, title: string, description: string, controls?: string }} meta
 * @param {{ mount: (root: HTMLElement, api: any) => ({ destroy?: () => void, reset?: () => void } | void) }} gameModule
 * @param {HTMLElement} container
 */
export function mountGame(meta, gameModule, container) {
  const storage = createStorage(meta.slug);
  const sound = createSound();
  const cleanups = [];
  let resetHandler = null;
  let cleanupAgent = null;
  let scoreVisible = false;
  let bestVisible = false;

  const scoreLabel = el('span', { className: 'game-stat__label' }, 'Score');
  const scoreValue = el('span', { className: 'game-stat__value' }, '0');
  const scoreBox = el('div', { className: 'game-stat', hidden: true }, scoreLabel, scoreValue);

  const bestLabel = el('span', { className: 'game-stat__label' }, 'Best');
  const bestValue = el('span', { className: 'game-stat__value' }, '—');
  const bestBox = el('div', { className: 'game-stat', hidden: true }, bestLabel, bestValue);

  const controlsSlot = el('div', { className: 'game-toolbar__group' });

  const soundBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn',
      'aria-pressed': String(!sound.muted),
      onClick: () => {
        sound.toggle();
        syncSoundButton();
      },
    },
    '',
  );

  function syncSoundButton() {
    soundBtn.textContent = sound.muted ? 'Sound: Off' : 'Sound: On';
    soundBtn.setAttribute('aria-pressed', String(!sound.muted));
  }
  syncSoundButton();

  const restartBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn',
      onClick: () => {
        if (resetHandler) resetHandler();
      },
    },
    'Restart',
  );

  const statusLine = el('p', {
    className: 'game-status',
    role: 'status',
    'aria-live': 'polite',
  });

  const stage = el('div', { className: 'game-stage' });

  const page = el(
    'div',
    { className: 'game-page' },
    el(
      'nav',
      { className: 'top-nav', 'aria-label': 'Breadcrumb' },
      el('a', { href: '../' }, '< All games'),
    ),
    el(
      'header',
      { className: 'game-header' },
      el(
        'div',
        null,
        el('h1', null, meta.title),
        meta.description ? el('p', { className: 'subtitle' }, meta.description) : null,
      ),
      el('div', { className: 'game-stats' }, scoreBox, bestBox),
    ),
    el(
      'main',
      { id: 'main', tabindex: '-1' },
      el(
        'div',
        { className: 'game-toolbar' },
        controlsSlot,
        el('div', { className: 'game-toolbar__group' }, soundBtn, restartBtn),
      ),
      statusLine,
      stage,
      meta.controls ? el('p', { className: 'game-help' }, meta.controls) : null,
    ),
    el('footer', { className: 'site-footer' }, el('p', null, '© 2026 Nitesh Poudel')),
  );

  clear(container);
  container.append(page);

  const showScore = () => {
    if (!scoreVisible) {
      scoreBox.hidden = false;
      scoreVisible = true;
    }
  };

  const showBest = (formatted) => {
    if (!bestVisible) {
      bestBox.hidden = false;
      bestVisible = true;
    }
    bestValue.textContent = formatted;
  };

  const savedBest = storage.get('best', null);
  if (savedBest !== null) {
    showBest(String(savedBest));
  }

  const api = {
    meta,
    el,
    clear,
    storage,
    sound,

    setStatus(text) {
      statusLine.textContent = text;
    },

    setScore(value, label = 'Score') {
      showScore();
      scoreLabel.textContent = label;
      scoreValue.textContent = String(value);
    },

    getBest() {
      return storage.get('best', null);
    },

    /**
     * Record a candidate score against the saved best.
     * @param {number} value
     * @param {{ lowerIsBetter?: boolean, label?: string, format?: (v: number) => string }} [opts]
     * @returns {boolean} true if a new best was set
     */
    setBest(value, { lowerIsBetter = false, label = 'Best', format = (v) => String(v) } = {}) {
      bestLabel.textContent = label;
      const current = storage.get('best', null);
      const isBetter =
        current === null || (lowerIsBetter ? value < current : value > current);

      if (isBetter) {
        storage.set('best', value);
        showBest(format(value));
        return true;
      }

      showBest(format(current));
      return false;
    },

    addControls(...nodes) {
      controlsSlot.append(...nodes);
    },

    onReset(fn) {
      resetHandler = fn;
    },

    onCleanup(fn) {
      cleanups.push(fn);
    },

    registerAgent(config) {
      if (cleanupAgent) {
        cleanupAgent();
      }
      cleanupAgent = attachGameAgent({
        meta,
        getReset: () => resetHandler,
        config,
      });
    },

    onSwipe(target, cb, opts) {
      const off = onSwipe(target, cb, opts);
      cleanups.push(off);
      return off;
    },

    onKeys(handlers, opts) {
      const off = onKeys(handlers, opts);
      cleanups.push(off);
      return off;
    },
  };

  const handle = gameModule.mount(stage, api) || {};
  if (typeof handle.reset === 'function' && !resetHandler) {
    resetHandler = handle.reset;
  }

  const destroy = () => {
    if (cleanupAgent) {
      cleanupAgent();
      cleanupAgent = null;
    }
    while (cleanups.length) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    }
    if (typeof handle.destroy === 'function') {
      handle.destroy();
    }
  };

  window.addEventListener('pagehide', destroy, { once: true });

  return { destroy, reset: () => resetHandler && resetHandler() };
}
