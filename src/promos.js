import {backButton} from './back-button.js';
import {getGame} from './catalog.js';
import {artwork, gameCard} from './game-rail.js';
import {escapeText as esc} from './html.js';
import {getPromotion, promotions, promoTimeZone} from './promo-data.js';

export {getPromotion, promotions};

const periodFormat = new Intl.DateTimeFormat('en-PH', {
  timeZone: promoTimeZone, year: 'numeric', month: 'short', day: 'numeric',
});
const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: promoTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const claimKey = state => 'sbet:promos:christmas-free-spins:claimed-day:' + (state?.ledgerAccount || state?.scenario || 'guest');
const sessionClaims = new Map();

export function hasClaimedFreeSpins(now = new Date(), state) {
  const key = claimKey(state);
  const today = dayFormat.format(now);
  if (state?.demoProfile?.freeSpinsClaimed && dayFormat.format(state.inboxSeedAt) === today) return true;
  try { return localStorage.getItem(key) === today || sessionClaims.get(key) === today; }
  catch { return sessionClaims.get(key) === today; }
}

export function claimFreeSpins(now = new Date(), state) {
  if (hasClaimedFreeSpins(now, state)) return false;
  const key = claimKey(state);
  const today = dayFormat.format(now);
  try { localStorage.setItem(key, today); }
  catch { sessionClaims.set(key, today); }
  return true;
}

// The app rebuilds this detail view on refresh, and calls its cleanup on navigation.
export function mountFreeSpinClaim(main, ctx) {
  const claimedOnScreen = Boolean(main.querySelector('.promotion-claimed'));
  let timer;
  function sync() {
    clearTimeout(timer);
    if (hasClaimedFreeSpins(new Date(), ctx.state) !== claimedOnScreen) {
      ctx.refresh();
      return;
    }
    const now = new Date();
    const midnight = Date.parse(dayFormat.format(now) + 'T00:00:00+08:00');
    timer = setTimeout(sync, midnight + 86400000 - now.getTime() + 1);
  }
  function onStorage(event) {
    if (event.key === claimKey(ctx.state) || event.key === null) sync();
  }
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', sync);
  timer = setTimeout(sync, 0);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', sync);
  };
}

function banner(promo, eager) {
  return artwork({cover: `assets/banners/${promo.id}.webp`, width: 1100, height: 500}, {
    className: 'promotion-banner', eager,
  });
}

function card(ctx, promo, index) {
  return `<li><a class="promotion-card" href="?promos=${promo.id}" data-action="promo-detail" data-value="${promo.id}">
    ${banner(promo, index < 2)}
    <div class="promotion-caption">
      <h2>${esc(promo.title)}</h2>
      <span class="promotion-arrow">${ctx.icon('chevron-right', 19)}</span>
      <p class="promotion-summary">${esc(promo.summary)}</p>
    </div>
  </a></li>`;
}

export function renderPromosList(ctx, footerHTML = '') {
  return `<div class="wrap lobby-page secondary-page promotions-page">
    <header class="page-heading"><h1>Promos</h1></header>
    <ul class="promos-list" role="list">${promotions.map((promo, index) => card(ctx, promo, index)).join('')}</ul>
    ${footerHTML}
  </div>`;
}

function promotionAction(promo, claimed) {
  const {name, value, label} = claimed ? promo.claimedAction : promo.action;
  if (name === 'promo-games') {
    return `<a href="?promos=${promo.id}&amp;view=games" data-action="promo-games" data-value="${promo.id}" class="gd-primary promotion-action">${esc(label)}</a>`;
  }
  return `<button type="button" class="gd-primary promotion-action" data-action="${esc(name)}" data-value="${esc(value ?? promo.id)}">${esc(label)}</button>`;
}

export function renderPromotion(ctx, id) {
  const promo = getPromotion(id);
  const start = new Date(promo.period.start + 'T00:00:00+08:00');
  const end = new Date(promo.period.end + 'T23:59:59+08:00');
  const claimed = promo.action.name === 'promo-claim' && hasClaimedFreeSpins(new Date(), ctx.state);
  return `<article class="wrap lobby-page promotion-detail" aria-labelledby="promotion-title">
    <header class="page-heading">${backButton(ctx.icon)}<h1 id="promotion-title">${esc(promo.title)}</h1></header>
    ${banner(promo, true)}
    <p class="promotion-period">${ctx.icon('calendar', 16)}<span>${periodFormat.formatRange(start, end)} · Philippine time</span></p>
    <ul class="promotion-rules" aria-label="Promotion details">${promo.rules.map(rule => `<li>${esc(rule)}</li>`).join('')}</ul>
    ${claimed ? `<p role="status" class="promotion-claimed">${ctx.icon('check', 18)} ${esc(promo.claimedMessage)}</p>` : ''}
    ${promotionAction(promo, claimed)}
  </article>`;
}

export function renderPromoGames(ctx, id) {
  const promo = getPromotion(id);
  const games = promo.gameIds.map(getGame).filter(game => game && ctx.state.categories.includes(game.category));
  return `<article class="wrap lobby-page promotion-games">
    <header class="page-heading">
      ${backButton(ctx.icon, {label:'Back to ' + promo.title})}
      <h1>Eligible Games</h1>
    </header>
    ${games.length
      ? `<div class="game-grid">${games.map((game, index) => gameCard(game, {eager: index < 6})).join('')}</div>`
      : '<p class="list-empty">No eligible games available.</p>'}
  </article>`;
}
