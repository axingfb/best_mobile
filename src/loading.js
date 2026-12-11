const minWaitMs = 1000;
const maxWaitMs = 2000;

export function showBrandLoading(screen, label) {
  screen.innerHTML = '<picture class="loading-mark"><source media="(prefers-reduced-motion: reduce)"><img width="132" height="132" alt=""></picture><span class="sr-only"></span>';
  screen.querySelector('.sr-only').textContent = label;
  const staticSource = screen.querySelector('source');
  const image = screen.querySelector('img');
  image.addEventListener('error', () => {
    image.src = 'assets/art/best.svg';
    staticSource.removeAttribute('srcset');
  }, {once: true});
  staticSource.srcset = 'assets/art/s-bet-still.png';
  image.src = 'assets/art/s-bet-writing.svg';
}

// Keep the startup SVG in its own style scope so its live strokes can finish
// on their actual animation timeline, even when rendering starts late.
async function prepareStartupMark(screen) {
  const response = await fetch('assets/art/s-bet-writing.svg');
  if (!response.ok) throw new Error('Brand animation unavailable');
  const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
  if (svg.localName !== 'svg') throw new Error('Invalid brand animation');
  const host = document.createElement('span');
  host.className = 'loading-mark';
  host.setAttribute('aria-hidden', 'true');
  const root = host.attachShadow({mode: 'open'});
  svg.style.cssText = 'display:block;width:100%;height:auto';
  root.append(document.importNode(svg, true));
  screen.querySelector('.loading-mark').replaceWith(host);
  return root;
}

async function finishStartupMark(mark) {
  const root = await mark;
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const strokes = [...root.querySelectorAll('.trace')].flatMap(path => path.getAnimations());
  if (!strokes.length) return;
  // The last crossbar finishes at 86% of the shared drawing cycle.
  const timing = strokes[0].effect.getComputedTiming();
  const end = timing.currentIteration + 0.86;
  for (const animation of root.querySelector('.signature').getAnimations()) animation.cancel();
  for (const stroke of strokes) stroke.effect.updateTiming({iterations: end, fill: 'forwards'});
  await Promise.allSettled(strokes.map(stroke => stroke.finished));
  await new Promise(resolve => setTimeout(resolve, 180));
}

function simulateStartup() {
  const [navigation] = performance.getEntriesByType('navigation');
  if (navigation?.type === 'back_forward') return null;

  const screen = document.getElementById('brand-loading');
  showBrandLoading(screen, "Loading S Bet");
  screen.hidden = false;
  const mark = matchMedia('(prefers-reduced-motion: reduce)').matches
    ? null : prepareStartupMark(screen).catch(() => null);

  const waitMs = minWaitMs + Math.floor(Math.random() * (maxWaitMs - minWaitMs + 1));
  return new Promise(resolve => window.setTimeout(resolve, waitMs)).then(() => finishStartupMark(mark));
}

// The shell and router share one wait per document startup.
export const startupWait = simulateStartup();
