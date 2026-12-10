import {formatWinPayout} from './casino-wins.js';

export {observeCardLabels} from './game-label.js';
const lastCardWin = new Map();

// Both the vertical pane and its horizontal shelves clip covers. Measure at
// settlement time so scrolling later never replays a win on a formerly hidden card.
export function visibleWinCard(main, gameId) {
  const pane = main.getBoundingClientRect();
  const dock = document.getElementById('dock').getBoundingClientRect();
  const selector = gameId ? '.game-card[data-value="' + CSS.escape(gameId) + '"]' : '.game-card[data-action="page-game"]';
  let best = null;
  let bestScore = 0;
  for (const card of main.querySelectorAll(selector)) {
    if (card.closest('[hidden], .browse-content[inert], .directory-list[inert]')) continue;
    const rect = card.getBoundingClientRect();
    const rail = card.closest('.game-rail')?.getBoundingClientRect() || pane;
    const left = Math.max(0, pane.left, rail.left, rect.left);
    const top = Math.max(0, pane.top, rail.top, rect.top);
    const right = Math.min(window.innerWidth, pane.right, rail.right, rect.right);
    const bottom = Math.min(window.innerHeight, pane.bottom, rail.bottom, rect.bottom);
    if (right <= left || bottom <= top) continue;
    const dockOverlap = Math.max(0, Math.min(right,dock.right) - Math.max(left,dock.left))
      * Math.max(0, Math.min(bottom,dock.bottom) - Math.max(top,dock.top));
    const visibleArea = (right - left) * (bottom - top) - dockOverlap;
    if (visibleArea <= 0) continue;
    const fraction = visibleArea / (rect.width * rect.height);
    // Prefer a full cover. For preview samples, a labeled cover wins a tie.
    const score = fraction + (!gameId && card.querySelector('.game-tag') ? 0.01 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = card;
    }
  }
  return best;
}

export function showCardWin(main, record) {
  const now = performance.now();
  if (now - (lastCardWin.get(record.gameId) ?? -Infinity) < 5000) return;
  const card = visibleWinCard(main, record.gameId);
  if (!card) return;
  const amount = document.createElement('span');
  amount.className = 'game-card-payout';
  amount.dataset.betId = record.id;
  amount.textContent = '+' + formatWinPayout(record.payout);
  card.querySelector('.cover-frame').append(amount);
  lastCardWin.set(record.gameId, now);
  setTimeout(() => amount.remove(), 1650);
}
