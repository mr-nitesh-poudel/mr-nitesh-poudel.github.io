/**
 * Plug-and-play game template.
 *
 * Contract:
 *   export function mount(root, api) -> { reset?: () => void, destroy?: () => void }
 *
 * Guidelines:
 *   - Use api.el(...) / textContent / replaceChildren (never innerHTML) so Trusted Types stay clean.
 *   - Register keyboard/swipe listeners via api.onKeys / api.onSwipe and timers via api.onCleanup.
 */

export function mount(root, api) {
  let score = 0;

  const readout = api.el('div', { className: 'tpl-count' }, '0');
  const tapBtn = api.el(
    'button',
    {
      type: 'button',
      className: 'btn btn--primary',
      onClick: increment,
    },
    'Score +1',
  );

  function increment() {
    score += 1;
    readout.textContent = String(score);
    api.setScore(score);
    const isNewBest = api.setBest(score);
    api.sound.play(isNewBest ? 'win' : 'move');
    api.setStatus(isNewBest ? `New personal best: ${score}!` : `Current score: ${score}`);
  }

  function reset() {
    score = 0;
    readout.textContent = '0';
    api.setScore(0);
    api.setStatus('Ready — click the button or press Space.');
  }

  api.onKeys({ ' ': increment });
  api.onReset(reset);

  root.append(api.el('div', { className: 'tpl-box' }, readout, tapBtn));
  reset();

  return { reset };
}
