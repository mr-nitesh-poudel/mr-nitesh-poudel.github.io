/**
 * Typing Test — plug-and-play game module.
 * Strict CSP & Trusted Types safe (uses api.el, textContent, replaceChildren only).
 */

const ENGLISH_WORDS = [
  'about', 'above', 'after', 'again', 'along', 'always', 'among', 'answer', 'around', 'asked',
  'before', 'begin', 'below', 'between', 'board', 'bridge', 'bright', 'build', 'carry', 'cause',
  'center', 'change', 'check', 'child', 'clear', 'close', 'cloud', 'color', 'common', 'could',
  'course', 'cover', 'create', 'daily', 'design', 'detail', 'direct', 'early', 'earth', 'effect',
  'energy', 'enough', 'enter', 'every', 'exact', 'example', 'family', 'field', 'final', 'first',
  'focus', 'follow', 'force', 'forest', 'found', 'frame', 'friend', 'front', 'future', 'garden',
  'given', 'glass', 'great', 'green', 'ground', 'group', 'guide', 'happy', 'heart', 'heavy',
  'helper', 'history', 'house', 'human', 'image', 'index', 'input', 'inside', 'island', 'items',
  'known', 'large', 'later', 'laugh', 'layer', 'learn', 'leave', 'level', 'light', 'lines',
  'listen', 'little', 'local', 'logic', 'maker', 'market', 'matter', 'measure', 'memory', 'metal',
  'middle', 'might', 'minute', 'model', 'modern', 'moment', 'money', 'month', 'morning', 'motion',
  'music', 'natural', 'nature', 'never', 'night', 'north', 'notes', 'number', 'object', 'ocean',
  'often', 'order', 'other', 'output', 'paper', 'parent', 'parts', 'pattern', 'people', 'period',
  'person', 'place', 'plain', 'planet', 'plant', 'point', 'power', 'press', 'print', 'public',
  'quick', 'quiet', 'quite', 'radio', 'range', 'reach', 'ready', 'reason', 'record', 'result',
  'return', 'right', 'river', 'round', 'scale', 'school', 'screen', 'search', 'second', 'select',
  'sense', 'series', 'serve', 'shape', 'share', 'sharp', 'sheet', 'short', 'shown', 'signal',
  'simple', 'single', 'small', 'smart', 'smile', 'smooth', 'solid', 'sound', 'source', 'south',
  'space', 'speak', 'speed', 'spend', 'stack', 'stage', 'stand', 'start', 'state', 'steady',
  'still', 'stone', 'store', 'story', 'stream', 'street', 'strong', 'study', 'style', 'sugar',
  'summer', 'supply', 'system', 'table', 'target', 'teach', 'terms', 'their', 'there', 'these',
  'thing', 'think', 'third', 'those', 'though', 'three', 'through', 'times', 'today', 'tools',
  'total', 'touch', 'track', 'trade', 'trail', 'train', 'travel', 'trees', 'trend', 'trust',
  'truth', 'under', 'union', 'unity', 'until', 'upper', 'urban', 'using', 'usual', 'value',
  'views', 'voice', 'watch', 'water', 'waves', 'where', 'which', 'while', 'white', 'whole',
  'window', 'winter', 'within', 'words', 'works', 'world', 'would', 'write', 'years', 'young',
];

const CODE_SNIPPETS = [
  'const sum = (a, b) => a + b;',
  'let items = list.filter((x) => x > 0);',
  'const map = new Map([["ok", true]]);',
  'export default function mount(root, api) {}',
  'const { id, name } = await res.json();',
  'arr.reduce((acc, n) => acc + n, 0);',
  'if (!ready) return null;',
  'const slug = title.trim().toLowerCase();',
  'for (const key of Object.keys(obj)) {}',
  'fn add(a: i32, b: i32) -> i32 { a + b }',
  'let mut count = 0; count += 1;',
  'match opt { Some(v) => v, None => 0 }',
  'let v: Vec<i32> = vec![1, 2, 3];',
  'pub struct Point { x: f64, y: f64 }',
  'if let Some(msg) = rx.recv() { log(msg); }',
  'SELECT id, name FROM users WHERE active = 1;',
  'SELECT COUNT(*) FROM orders GROUP BY status;',
  'INSERT INTO tags (name) VALUES ("web");',
  'UPDATE tasks SET done = true WHERE id = 42;',
  'DELETE FROM cache WHERE expires_at < NOW();',
  '<?php $name = trim($_POST["name"] ?? "");',
  '$items = array_map("intval", $raw);',
  'function greet(string $u): string { return $u; }',
  'foreach ($rows as $row) { echo $row["id"]; }',
  '$ok = $count >= 10 && $enabled === true;',
  'const ok = /^\\w+$/.test(input);',
];

const VALID_MODES = ['english', 'code'];
const VALID_DURATIONS = [30, 60];

function shuffle(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function buildChunk(mode, count) {
  const source = mode === 'code' ? CODE_SNIPPETS : ENGLISH_WORDS;
  const picks = [];
  while (picks.length < count) {
    picks.push(...shuffle(source));
  }
  return picks.slice(0, count).join(' ');
}

export function mount(root, api) {
  const savedMode = api.storage.get('mode', 'english');
  const savedDuration = Number(api.storage.get('duration', 30));

  let mode = VALID_MODES.includes(savedMode) ? savedMode : 'english';
  let duration = VALID_DURATIONS.includes(savedDuration) ? savedDuration : 30;

  let phase = 'idle'; // 'idle' | 'running' | 'finished'
  let targetText = '';
  let charNodes = [];
  let typedText = '';
  let startTime = 0;
  let timerId = null;

  const modeSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Text mode',
      onChange: () => {
        mode = VALID_MODES.includes(modeSelect.value) ? modeSelect.value : 'english';
        api.storage.set('mode', mode);
        reset();
      },
    },
    api.el('option', { value: 'english' }, 'English'),
    api.el('option', { value: 'code' }, 'Code'),
  );
  modeSelect.value = mode;

  const durationSelect = api.el(
    'select',
    {
      className: 'select',
      'aria-label': 'Duration',
      onChange: () => {
        const val = Number(durationSelect.value);
        duration = VALID_DURATIONS.includes(val) ? val : 30;
        api.storage.set('duration', duration);
        reset();
      },
    },
    api.el('option', { value: '30' }, '30s'),
    api.el('option', { value: '60' }, '60s'),
  );
  durationSelect.value = String(duration);

  api.addControls(modeSelect, durationSelect);

  const timeValue = api.el('span', { className: 'tt-metric__value' }, `${duration}s`);
  const wpmValue = api.el('span', { className: 'tt-metric__value' }, '0');
  const accValue = api.el('span', { className: 'tt-metric__value' }, '100%');

  const hud = api.el(
    'div',
    { className: 'tt-hud' },
    api.el(
      'div',
      { className: 'tt-metric' },
      api.el('span', { className: 'tt-metric__label' }, 'Time'),
      timeValue,
    ),
    api.el(
      'div',
      { className: 'tt-metric' },
      api.el('span', { className: 'tt-metric__label' }, 'WPM'),
      wpmValue,
    ),
    api.el(
      'div',
      { className: 'tt-metric' },
      api.el('span', { className: 'tt-metric__label' }, 'Accuracy'),
      accValue,
    ),
  );

  const hiddenInput = api.el('input', {
    type: 'text',
    className: 'sr-only',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    'aria-label': 'Typing input',
    onInput: handleInput,
    onFocus: () => {
      promptWrap.dataset.focused = 'true';
      updateHint();
    },
    onBlur: () => {
      promptWrap.dataset.focused = 'false';
      updateHint();
    },
    onKeydown: (e) => {
      if (e.key === 'Tab' && !e.shiftKey) return;
      if (e.key === 'Enter' && phase === 'finished') {
        e.preventDefault();
        reset();
      }
    },
  });

  const promptEl = api.el('div', {
    className: 'tt-prompt',
    'aria-hidden': 'true',
    dataset: { mode },
  });

  const promptWrap = api.el(
    'div',
    {
      className: 'tt-prompt-wrap',
      dataset: { focused: 'false', state: 'idle' },
      onClick: focusInput,
    },
    hiddenInput,
    promptEl,
  );

  const hintEl = api.el('p', { className: 'tt-hint' }, '');

  const resultTitle = api.el('div', { className: 'tt-result__title' }, '');
  const resultDetail = api.el('div', { className: 'tt-result__detail' }, '');
  const tryAgainBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn btn--primary',
      onClick: () => {
        reset();
        focusInput();
      },
    },
    'Try again',
  );

  const resultBox = api.el(
    'div',
    { className: 'tt-result', hidden: true },
    api.el('div', { className: 'tt-result__summary' }, resultTitle, resultDetail),
    tryAgainBtn,
  );

  root.append(api.el('div', { className: 'tt-wrap' }, hud, promptWrap, hintEl, resultBox));

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function focusInput() {
    if (phase === 'finished') return;
    hiddenInput.focus({ preventScroll: true });
  }

  function updateHint() {
    if (phase === 'finished') {
      hintEl.textContent = 'Test complete — click Try again or Restart for another round.';
    } else if (promptWrap.dataset.focused === 'true') {
      hintEl.textContent = phase === 'idle' ? 'Start typing to begin the timer.' : 'Keep going...';
    } else {
      hintEl.textContent = 'Click the text area or start typing to focus.';
    }
  }

  function appendMoreText() {
    const chunkCount = mode === 'code' ? 6 : 40;
    const extra = buildChunk(mode, chunkCount);
    const addition = targetText.length > 0 ? ` ${extra}` : extra;
    const startIdx = targetText.length;
    targetText += addition;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < addition.length; i += 1) {
      const span = api.el('span', {
        className: 'tt-char',
        dataset: { state: startIdx === 0 && i === 0 ? 'current' : 'pending' },
      }, addition[i]);
      charNodes.push(span);
      fragment.append(span);
    }
    promptEl.append(fragment);
  }

  function ensureBuffer() {
    if (targetText.length - typedText.length < 40) {
      appendMoreText();
    }
  }

  function calcStats(elapsedMs) {
    let correct = 0;
    let wrong = 0;
    const len = typedText.length;
    for (let i = 0; i < len; i += 1) {
      if (typedText[i] === targetText[i]) {
        correct += 1;
      } else {
        wrong += 1;
      }
    }
    const minutes = Math.max(elapsedMs, 1) / 60000;
    const wpm = len === 0 ? 0 : Math.round((correct / 5) / minutes);
    const accuracy = len === 0 ? 100 : Math.round((correct / len) * 100);
    return { correct, wrong, wpm, accuracy };
  }

  function renderChars() {
    const len = typedText.length;

    for (let i = 0; i < charNodes.length; i += 1) {
      const node = charNodes[i];
      if (i < len) {
        const ok = typedText[i] === targetText[i];
        node.dataset.state = ok ? 'correct' : 'wrong';
      } else if (i === len && phase !== 'finished') {
        node.dataset.state = 'current';
      } else {
        node.dataset.state = 'pending';
      }
    }

    const currentNode = charNodes[len];
    if (currentNode) {
      const wrapRect = promptWrap.getBoundingClientRect();
      const charRect = currentNode.getBoundingClientRect();
      if (charRect.bottom > wrapRect.bottom - 16) {
        promptWrap.scrollTop += charRect.bottom - wrapRect.bottom + 28;
      } else if (charRect.top < wrapRect.top + 8) {
        promptWrap.scrollTop -= wrapRect.top - charRect.top + 16;
      }
    }
  }

  function updateMetrics(elapsedMs) {
    const remainingMs = Math.max(0, duration * 1000 - elapsedMs);
    const remainingSec = Math.ceil(remainingMs / 1000);
    const { wpm, accuracy } = calcStats(elapsedMs);

    timeValue.textContent = `${remainingSec}s`;
    wpmValue.textContent = String(wpm);
    accValue.textContent = `${accuracy}%`;
    api.setScore(wpm, 'WPM');
  }

  function startTimer() {
    if (phase !== 'idle') return;
    phase = 'running';
    promptWrap.dataset.state = 'running';
    startTime = Date.now();
    api.setStatus('Typing...');
    updateHint();

    timerId = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed >= duration * 1000) {
        finishTest();
      } else {
        updateMetrics(elapsed);
      }
    }, 200);
  }

  function finishTest() {
    if (phase === 'finished') return;
    stopTimer();
    phase = 'finished';
    promptWrap.dataset.state = 'finished';
    hiddenInput.disabled = true;

    const { correct, wrong, wpm, accuracy } = calcStats(duration * 1000);
    timeValue.textContent = '0s';
    wpmValue.textContent = String(wpm);
    accValue.textContent = `${accuracy}%`;
    renderChars();

    api.setScore(wpm, 'WPM');
    const isNewBest = api.setBest(wpm, { label: 'Best WPM' });
    api.sound.play(isNewBest ? 'win' : 'move');

    const statusMsg = isNewBest
      ? `Finished — ${wpm} WPM · ${accuracy}% accuracy (New best!)`
      : `Finished — ${wpm} WPM · ${accuracy}% accuracy`;
    api.setStatus(statusMsg);

    resultTitle.textContent = isNewBest ? `${wpm} WPM — New personal best!` : `${wpm} WPM`;
    resultDetail.textContent = `${accuracy}% accuracy · ${correct} correct · ${wrong} incorrect · ${duration}s ${mode === 'code' ? 'code' : 'English'}`;
    resultBox.hidden = false;
    updateHint();
  }

  function handleInput() {
    if (phase === 'finished') return;

    const next = hiddenInput.value;
    if (phase === 'idle' && next.length > 0) {
      startTimer();
    }

    typedText = next;
    ensureBuffer();
    renderChars();

    if (phase === 'running') {
      const elapsed = Date.now() - startTime;
      if (elapsed >= duration * 1000) {
        finishTest();
      } else {
        updateMetrics(elapsed);
      }
    } else if (phase === 'idle') {
      accValue.textContent = '100%';
    }
  }

  function handleGlobalKeydown(e) {
    if (phase === 'finished') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement === hiddenInput) return;

    const active = document.activeElement;
    if (active && ['SELECT', 'BUTTON', 'INPUT', 'TEXTAREA'].includes(active.tagName)) {
      return;
    }

    if (e.key.length === 1 || e.key === 'Backspace') {
      focusInput();
    }
  }

  function reset() {
    stopTimer();
    phase = 'idle';
    targetText = '';
    charNodes = [];
    typedText = '';
    startTime = 0;

    hiddenInput.disabled = false;
    hiddenInput.value = '';

    promptEl.dataset.mode = mode;
    promptEl.replaceChildren();
    promptWrap.dataset.state = 'idle';
    promptWrap.scrollTop = 0;
    resultBox.hidden = true;

    appendMoreText();

    timeValue.textContent = `${duration}s`;
    wpmValue.textContent = '0';
    accValue.textContent = '100%';

    api.setScore(0, 'WPM');
    api.setStatus(`Ready — start typing (${duration}s ${mode === 'code' ? 'code' : 'English'}).`);
    updateHint();
  }

  window.addEventListener('keydown', handleGlobalKeydown);
  api.onCleanup(() => {
    stopTimer();
    window.removeEventListener('keydown', handleGlobalKeydown);
  });
  api.onReset(reset);

  reset();

  return { reset };
}
