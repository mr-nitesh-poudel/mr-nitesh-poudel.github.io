/**
 * Reaction Time — 5-round reflex test.
 */

const TOTAL_ROUNDS = 5;
const MIN_DELAY_MS = 1500;
const MAX_DELAY_MS = 4200;

export function mount(root, api) {
  let phase = 'idle';
  let times = [];
  let readyAt = 0;
  let timerId = null;

  const progressEl = api.el('span', { className: 'rx-progress' });
  const hintEl = api.el('span', null, 'Click pad or press Space');

  const metricEl = api.el('span', { className: 'rx-pad__metric' });
  const titleEl = api.el('span', { className: 'rx-pad__title' });
  const subEl = api.el('span', { className: 'rx-pad__sub' });

  const pad = api.el(
    'button',
    {
      type: 'button',
      className: 'rx-pad',
      dataset: { phase: 'idle' },
      'aria-label': 'Reaction test pad',
      onPointerDown: (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        handleTrigger();
      },
      onClick: (e) => {
        // Ignore pointer-initiated clicks since pointerdown already triggered.
        if (e.detail !== 0) return;
        handleTrigger();
      },
    },
    metricEl,
    titleEl,
    subEl,
  );

  const roundsList = api.el('ol', {
    className: 'rx-rounds',
    'aria-label': 'Recorded round times',
  });

  const summaryAvg = api.el('span', { className: 'rx-summary__value' }, '—');
  const summaryBest = api.el('span', { className: 'rx-summary__value' }, '—');
  const summaryEl = api.el(
    'div',
    { className: 'rx-summary', hidden: true },
    api.el(
      'div',
      null,
      api.el('span', { className: 'rx-summary__label' }, '5-round average: '),
      summaryAvg,
    ),
    api.el(
      'div',
      null,
      api.el('span', { className: 'rx-summary__label' }, 'Fastest round: '),
      summaryBest,
    ),
  );

  function formatMs(ms) {
    return `${ms}ms`;
  }

  function computeAverage(values) {
    if (!values.length) return 0;
    const total = values.reduce((sum, n) => sum + n, 0);
    return Math.round(total / values.length);
  }

  function clearTimer() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  }

  function renderRounds() {
    const items = [];
    for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
      const hasTime = i < times.length;
      const isActive =
        !hasTime &&
        i === times.length &&
        (phase === 'waiting' || phase === 'ready' || phase === 'early');

      items.push(
        api.el(
          'li',
          {
            className: 'rx-round',
            dataset: { state: hasTime ? 'recorded' : isActive ? 'active' : 'pending' },
          },
          api.el('span', { className: 'rx-round__label' }, `R${i + 1}`),
          api.el('span', { className: 'rx-round__value' }, hasTime ? formatMs(times[i]) : '—'),
        ),
      );
    }
    roundsList.replaceChildren(...items);
  }

  function renderProgress() {
    if (phase === 'done') {
      progressEl.textContent = `Completed ${TOTAL_ROUNDS} of ${TOTAL_ROUNDS}`;
      return;
    }
    const currentRound =
      phase === 'result' ? times.length : Math.min(times.length + 1, TOTAL_ROUNDS);
    progressEl.textContent = `Round ${currentRound} of ${TOTAL_ROUNDS}`;
  }

  function setPhase(nextPhase, { metric = '', title = '', sub = '', ariaLabel = '' } = {}) {
    phase = nextPhase;
    pad.dataset.phase = nextPhase;
    metricEl.textContent = metric;
    titleEl.textContent = title;
    subEl.textContent = sub;
    pad.setAttribute('aria-label', ariaLabel || title || 'Reaction test pad');
    renderProgress();
    renderRounds();
  }

  function startWaiting() {
    clearTimer();
    const roundNum = times.length + 1;
    setPhase('waiting', {
      title: 'Wait for green…',
      sub: 'Do not click yet.',
      ariaLabel: `Round ${roundNum} of ${TOTAL_ROUNDS}. Wait for green.`,
    });
    api.setStatus(`Round ${roundNum} of ${TOTAL_ROUNDS} — wait for green.`);

    const delay =
      MIN_DELAY_MS + Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1));

    timerId = window.setTimeout(() => {
      timerId = null;
      readyAt = performance.now();
      setPhase('ready', {
        title: 'Click!',
        sub: 'Tap or press Space now.',
        ariaLabel: 'Go! Click or press Space now.',
      });
      api.setStatus('Go! Click or press Space now.');
    }, delay);
  }

  function handleTrigger() {
    if (phase === 'idle' || phase === 'early' || phase === 'result') {
      startWaiting();
      return;
    }

    if (phase === 'waiting') {
      clearTimer();
      api.sound.play('lose');
      const roundNum = times.length + 1;
      setPhase('early', {
        title: 'Too early!',
        sub: 'Click to retry round.',
        ariaLabel: `Too early on round ${roundNum}. Click or press Space to retry.`,
      });
      api.setStatus('Too early! Click to retry round.');
      return;
    }

    if (phase === 'ready') {
      const elapsed = Math.max(1, Math.round(performance.now() - readyAt));
      times.push(elapsed);
      const avg = computeAverage(times);
      api.setScore(avg, 'Avg ms');

      if (times.length < TOTAL_ROUNDS) {
        api.sound.play('tick');
        setPhase('result', {
          metric: formatMs(elapsed),
          title: `Round ${times.length} recorded`,
          sub: 'Click or press Space for the next round.',
          ariaLabel: `Round ${times.length}: ${elapsed} milliseconds. Click for next round.`,
        });
        api.setStatus(
          `Round ${times.length} of ${TOTAL_ROUNDS}: ${elapsed}ms. Click for next round.`,
        );
        return;
      }

      const fastest = Math.min(...times);
      summaryAvg.textContent = formatMs(avg);
      summaryBest.textContent = formatMs(fastest);
      summaryEl.hidden = false;

      const isNewBest = api.setBest(avg, {
        lowerIsBetter: true,
        label: 'Best',
        format: (ms) => `${ms}ms`,
      });
      api.sound.play(isNewBest ? 'win' : 'match');

      setPhase('done', {
        metric: formatMs(avg),
        title: isNewBest ? 'New best average!' : '5-round complete',
        sub: `Last round ${formatMs(elapsed)}. Click or press Space to play again.`,
        ariaLabel: `Finished. 5-round average ${avg} milliseconds. Click to play again.`,
      });
      api.setStatus(
        isNewBest
          ? `Finished! New best average: ${avg}ms.`
          : `Finished! 5-round average: ${avg}ms.`,
      );
      return;
    }

    if (phase === 'done') {
      reset();
    }
  }

  function reset() {
    clearTimer();
    times = [];
    readyAt = 0;
    summaryEl.hidden = true;
    api.setScore('—', 'Avg ms');
    setPhase('idle', {
      title: 'Reaction Time',
      sub: 'Click or press Space to start a 5-round test.',
      ariaLabel: 'Start reaction time test',
    });
    api.setStatus('Click the pad or press Space to start Round 1 of 5.');
  }

  const savedBest = api.getBest();
  if (savedBest !== null) {
    api.setBest(savedBest, {
      lowerIsBetter: true,
      label: 'Best',
      format: (ms) => `${ms}ms`,
    });
  }

  api.onKeys({
    ' ': (e) => {
      if (e.repeat) return;
      handleTrigger();
    },
  });
  api.onReset(reset);
  api.onCleanup(clearTimer);

  root.append(
    api.el(
      'div',
      { className: 'rx-wrap' },
      api.el('div', { className: 'rx-header' }, progressEl, hintEl),
      pad,
      roundsList,
      summaryEl,
    ),
  );

  reset();

  return { reset };
}
