import {getGame} from './catalog.js';
import {escapeText} from './html.js';

// Local preview parameters. The production operator supplies its own thresholds.
export const demoWinThresholds = Object.freeze({multiplier:100, payout:20000});

export const casinoWinSamples = Object.freeze({
  win:'Ordinary win',
  multiplier:'Multiplier only',
  payout:'Payout only',
  both:'Both thresholds',
  offscreen:'Offscreen jackpot',
  duplicate:'Repeat last jackpot'
});

// Amount pairs are [wager, payout] in PHP. Equality is intentional for boundary samples.
const sampleAmounts = {
  win:[100,1280],
  multiplier:[50,5000], payout:[1000,20000], both:[200,20000],
  offscreen:[500,125000]
};
const defaultOffscreen = 'stake-pragmatic-play-gates-of-olympus-super-scatter';
const betGames = [
  'duel-le-bandit', 'stake-evolution-crazy-time', 'stake-pragmatic-play-sweet-bonanza-1000',
  'stake-pragmatic-play-gates-of-olympus-1000', 'stake-hacksaw-wanted-dead-or-a-wild',
  'duel-fury-of-anubis', 'duel-lightning-roulette'
];
const nicknames = ['B***h','L***e','K***s','S***e','N***o','C***i','R***7','A***n','J***g','M***8','Q***i'];
const autoAmounts = [
  [100,250], [100,340], [80,160], [4000,7000], [50,75], [125,150],
  [100,1280], [250,600], [200,20000], [500,1260], [250,375], [600,1450],
];
const history = [];
const recentWins = [];
const winLimit = 16;
const seen = new Set();
const listeners = new Set();
const digits = new Intl.NumberFormat('en-PH', {maximumFractionDigits:2});
export const formatWinPayout = amount => digits.format(amount) + ' PHP';
let serial = 321601;
let autoIndex = 0;
let lastJackpot = null;
let auto = true;
let started = false;
let timer = null;

function makeRecord(gameId, [wager,payout], settledAt) {
  const sequence = serial++;
  const multiplier = payout / wager;
  const result = payout > wager ? 'win' : payout === wager ? 'push' : 'loss';
  return Object.freeze({
    id:'SB-' + sequence, gameId, player:nicknames[sequence % nicknames.length],
    wager, payout, multiplier, result, settledAt,
    bigWin:result === 'win' && (multiplier >= demoWinThresholds.multiplier || payout >= demoWinThresholds.payout)
  });
}

function receive(record) {
  if (seen.has(record.id)) return record;
  seen.add(record.id);
  history.push(record);
  if (history.length > 160) history.shift();
  if (record.result === 'win') {
    recentWins.push(record);
    if (recentWins.length > winLimit) recentWins.shift();
    if (record.bigWin) lastJackpot = record;
    for (const notify of listeners) notify(record);
  }
  return record;
}

function generate(settledAt) {
  const index = autoIndex++;
  receive(makeRecord(betGames[index % betGames.length],autoAmounts[index % autoAmounts.length],settledAt));
}

const seedTime = Date.now();
for (let i = 31; i >= 0; i--) generate(seedTime - i * 5000);

function schedule() {
  if (!auto || !started || timer !== null) return;
  timer = setTimeout(() => {
    timer = null;
    generate(Date.now());
    schedule();
  }, 2000 + Math.floor(Math.random() * 2001));
}

export function startCasinoFeed() {
  started = true;
  schedule();
}

export function setCasinoFeedAuto(enabled) {
  auto = Boolean(enabled);
  if (!auto) {
    clearTimeout(timer);
    timer = null;
  } else schedule();
}

export const isCasinoFeedAuto = () => auto;
export const getCasinoSettlements = () => history.slice();
export const getLatestWins = () => recentWins.slice();

export function subscribeCasinoWins(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function triggerCasinoSample(kind, gameId) {
  if (kind === 'duplicate') return lastJackpot && receive(lastJackpot);
  if (!Object.hasOwn(sampleAmounts,kind)) return null;
  const id = gameId || (kind === 'offscreen' ? defaultOffscreen : betGames[0]);
  if (!getGame(id)) return null;
  return receive(makeRecord(id,sampleAmounts[kind],Date.now()));
}

function winCard(record) {
  const game = getGame(record.gameId);
  return `<li class="lw-card" data-bet-id="${escapeText(record.id)}">
    <button class="lw-open" id="win-${escapeText(record.id)}" type="button" data-action="page-game" data-value="${escapeText(game.id)}" aria-label="View ${escapeText(game.name)}, ${escapeText(record.player)}, +${formatWinPayout(record.payout)}"></button>
    <span class="lw-cover"><img src="${escapeText(game.thumbnail || game.cover)}" alt="${escapeText(game.name)}" width="33" height="44" draggable="false"></span>
    <div><span>${escapeText(record.player)}</span><strong>+${formatWinPayout(record.payout)}</strong></div>
  </li>`;
}

export function renderLatestWins() {
  return `<section class="latest-wins" aria-labelledby="latest-wins-title">
    <div class="collection-heading"><h2 id="latest-wins-title">Latest Wins</h2></div>
    <div class="lw-window"><ol class="lw-track">${recentWins.map(winCard).join('')}</ol></div>
  </section>`;
}

// The track aligns its newest card with the right edge. After insertion, translating
// one card width back to the previous position makes the new card enter from the right.
export function mountLatestWins(main) {
  const track = main.querySelector('.lw-track');
  if (!track) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pending = [];
  let slide;
  function advance() {
    const record = pending.shift();
    if (!record) return;
    track.insertAdjacentHTML('beforeend',winCard(record));
    if (track.children.length > winLimit) track.firstElementChild.remove();
    const last = track.lastElementChild;
    const step = last.offsetLeft - last.previousElementSibling.offsetLeft;
    if (!step || reduced.matches) { advance(); return; }
    slide = track.animate([{transform:`translateX(${step}px)`},{transform:'translateX(0)'}],
      {duration:440, easing:'cubic-bezier(.2,.65,.25,1)'});
    slide.onfinish = () => { slide = null; advance(); };
  }
  const unsubscribe = subscribeCasinoWins(record => {
    pending.push(record);
    if (!slide) advance();
  });
  return () => {
    unsubscribe();
    slide?.cancel();
    pending.length = 0;
  };
}
