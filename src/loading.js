const minWaitMs = 1000;
const maxWaitMs = 3000;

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

function simulateRefresh() {
  const [navigation] = performance.getEntriesByType('navigation');
  if (navigation?.type !== 'reload') return null;

  const screen = document.getElementById('brand-loading');
  showBrandLoading(screen, "Loading S Bet");
  screen.hidden = false;

  const waitMs = minWaitMs + Math.floor(Math.random() * (maxWaitMs - minWaitMs + 1));
  return new Promise(resolve => window.setTimeout(resolve, waitMs));
}

// The shell and router share one wait per document refresh.
export const refreshWait = simulateRefresh();
