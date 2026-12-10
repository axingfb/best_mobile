import {getGame} from './catalog.js';
import {escapeText} from './html.js';
import {formatWinPayout} from './casino-wins.js';

export function jackpotBanner(host, icon) {
  const queue = [];
  let timer, deadline, remaining;
  let paused = false;
  function schedule(delay) {
    deadline = performance.now() + delay;
    timer = setTimeout(next, delay);
  }
  function next() {
    const bet = queue.shift();
    if (!bet) {
      host.replaceChildren();
      return;
    }
    const game = getGame(bet.gameId);
    const multiplier = bet.multiplier ? ' · ' + bet.multiplier.toLocaleString('en-PH', {maximumFractionDigits:2}) + '×' : '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'jackpot-banner';
    button.dataset.action = 'page-game';
    button.dataset.value = game.id;
    button.dataset.betId = bet.id;
    button.innerHTML = icon('trophy', 20) + '<span><strong>Big Win!</strong> ' + escapeText(bet.player) +
      ' won <b>' + formatWinPayout(bet.payout) + '</b> on ' + escapeText(game.name) + multiplier + '</span>' + icon('chevron-right', 16);
    host.replaceChildren(button);
    schedule(5000);
  }
  return {
    enqueue(bet) {
      queue.push(bet);
      if (!host.firstChild) next();
    },
    setPaused(value) {
      if (paused === value) return;
      paused = value;
      host.hidden = paused;
      if (!host.firstChild) return;
      host.firstChild.style.animationPlayState = paused ? 'paused' : 'running';
      if (paused) {
        clearTimeout(timer);
        remaining = Math.max(0, deadline - performance.now());
      } else schedule(remaining);
    },
    clear() {
      clearTimeout(timer);
      queue.length = 0;
      host.replaceChildren();
    }
  };
}
