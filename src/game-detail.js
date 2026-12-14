import {backButton} from './back-button.js';
import {gameLabel} from './game-label.js';
import {enabledGames, getGame, getProvider, providerMark} from './catalog.js';
import {availableBalance} from './account.js';
import {artwork, gameRail} from './game-rail.js';
import {escapeText as esc} from './html.js';
import {showBrandLoading} from './loading.js';
import {getPromotion} from './promo-data.js';

const wager = 10;
const sessions = new Map();

// Stable local fixtures make provider errors and availability states reproducible.
const availability = {
  'duel-super-sic-bo': ['clock', 'Under maintenance', 'The provider has paused this game for maintenance.'],
  'duel-mines': ['lock', 'Unavailable in your region', 'This game is unavailable for the current region.'],
  'duel-crash': ['info', 'Game removed', 'The provider has removed this game from play.'],
};
const retryGameId = 'duel-duel-at-dawn';
const hasFunPlay = game => game.category !== 'Live Casino' && game.category !== 'Game Shows';

function otherGames(ctx, game) {
  const items = enabledGames(ctx.state).filter(item => item.provider === game.provider && item.id !== game.id);
  if (!items.length) return '';
  const title = 'Other Games by ' + game.provider;
  return `<div class="gd-other">${gameRail(ctx, {id:'provider-games', title, items, eager:true})}</div>`;
}

function gameInfo(ctx, game, params) {
  const provider = getProvider(game.provider);
  const providerName = esc(provider.name);
  return `<div class="gd-info">
    <button type="button" class="gd-provider" data-action="gd-provider" data-value="${esc(game.provider)}" aria-label="View ${providerName} games">
      ${providerMark(provider)}<span><small>Provider</small><strong>${providerName}</strong></span>${ctx.icon('chevron-right',20)}
      <span class="gd-provider-intro">${esc(provider.description)}</span>
    </button>
  </div>`;
}

function note(ctx, info) {
  return `<div role="status" class="gd-notice">${ctx.icon(info[0],20)}<div><strong>${esc(info[1])}</strong><p>${esc(info[2])}</p></div></div>`;
}

function featuredJackpot(game, promoId) {
  const promo = getPromotion(promoId);
  if (promo?.featuredGameId !== game.id) return '';
  const {amount, trigger} = promo.jackpot;
  return `<section class="gd-jackpot" aria-labelledby="jackpot-heading">
    <h2 id="jackpot-heading">Demo jackpot</h2><strong>₱${amount.toLocaleString('en-PH')}</strong>
    <p>${esc(trigger)}</p></section>`;
}

export function renderGameDetail(ctx, params = ctx.pageParams) {
  const game = getGame(params.id);
  if (!game) return `${backButton(ctx.icon)}<p class="gd-empty">Game unavailable.</p>`;
  const favorited = ctx.state.loggedIn && ctx.state.favorites.includes(game.id);
  const status = availability[game.id];
  return `<article class="gd-page" data-game-id="${esc(game.id)}">
    <header class="page-heading">${backButton(ctx.icon)}
      <h1 id="gd-name">${esc(game.name)}</h1><button class="gd-favorite" data-action="gd-save" data-value="${esc(game.id)}" aria-label="Favorite" aria-pressed="${favorited}">${ctx.icon('heart',20)}</button></header>
    <section class="gd-launch" aria-labelledby="gd-name"><div class="gd-identity">
      <span class="gd-cover-frame">${artwork(game,{className:'gd-cover', eager:true, alt:game.name})}${gameLabel(game,'detail')}</span>
      <div class="gd-metrics"><dl><div><dt>RTP</dt><dd>${game.demoRtp}%</dd></div><div><dt>Volatility</dt><dd>${game.demoVolatility}</dd></div></dl>
      ${status ? '' : `<button type="button" class="gd-toggle" data-action="gd-fullscreen" role="switch" aria-checked="${Boolean(params.fullscreen)}">Fullscreen <i aria-hidden="true"></i></button>`}</div></div>
      ${status ? note(ctx,status) : `
      <div class="gd-buttons">
        ${hasFunPlay(game) ? '<button type="button" class="gd-secondary" data-action="gd-launch" data-value="fun">Fun Play</button>' : ''}
        <button type="button" class="gd-primary" data-action="gd-launch" data-value="real">
          ${ctx.state.loggedIn ? 'Real Play' : 'Log in to play'}</button>
      </div>`}
    </section>
    ${featuredJackpot(game,params.promoId)}${gameInfo(ctx,game,params)}${otherGames(ctx,game)}
  </article>`;
}

function realPlayGate(state) {
  if (!state.loggedIn) return 'login';
  if (state.restricted) return 'wallet';
  if (state.pendingVerification) return 'verification';
  if (availableBalance(state) < wager) return 'wallet';
  return null;
}


function startSession(ctx, mode) {
  const {id, fullscreen} = ctx.pageParams;
  const game = getGame(id);
  if (ctx.state.page !== 'game' || !game || availability[id] || !['fun','real'].includes(mode)) return;
  if (mode === 'fun' && !hasFunPlay(game)) return;
  const gate = mode === 'real' && realPlayGate(ctx.state);
  if (gate) { ctx.open(gate, {gameId:id, requiredWager:wager}); return; }
  const sessionId = crypto.randomUUID();
  sessions.set(sessionId, {
    id, mode, stage:'loading', retried:false, side:"right", heightRatio:0.2,
    accountRevision:ctx.state.accountRevision
  });
  ctx.startGame({id, mode, sessionId, fullscreen:Boolean(fullscreen)});
}

function matchesAccount(session, state) {
  return session.mode === 'fun' || (state.loggedIn && session.accountRevision === state.accountRevision);
}

export function renderGameSession(ctx, params = ctx.pageParams) {
  const session = sessions.get(params.sessionId);
  const game = getGame(params.id);
  let content;
  if (!game || !session || !matchesAccount(session, ctx.state)) {
    content = note(ctx,['lock','Session ended','Return to the game details to start another session.']);
  } else if (session.stage === 'failed') {
    content = `<div class="gs-state">${note(ctx,['info','Game could not load','The connection to the provider was interrupted.'])}
      <button type="button" class="gd-primary" data-action="gd-retry">Retry</button></div>`;
  } else if (session.stage === 'loading') {
    content = '<div class="gs-loading" role="status"></div>';
  } else {
    const placeBet = session.mode === 'real'
      ? '<button type="button" class="gs-place-bet gd-primary" data-action="gd-bet">Place bet</button>' : '';
    content = `<div class="gs-board" style="background-image:url('${esc(game.cover)}')">
      ${placeBet}<div class="gs-tools-area"><button type="button" class="gs-tools-trigger" data-action="open" data-value="game-tools" aria-label="Game tools" aria-haspopup="dialog"></button></div></div>`;
  }
  return `<section class="game-session" data-fullscreen="${Boolean(params.fullscreen)}" data-session="${esc(params.sessionId)}">
    ${content}</section>`;
}

export function mountGameSession(main, ctx, params) {
  const session = sessions.get(params.sessionId);
  const loading = main.querySelector('.gs-loading');
  let timer;
  if (loading && session) {
    showBrandLoading(loading, 'Loading ' + getGame(params.id).name);
    timer = setTimeout(() => {
      if (!loading.isConnected || !matchesAccount(session, ctx.state)) return;
      if (session.id === retryGameId && !session.retried) {
        session.stage = 'failed';
        ctx.refresh();
        return;
      }
      session.stage = 'ready';
      if (ctx.state.loggedIn && session.accountRevision === ctx.state.accountRevision) {
        const ids = ctx.state.historyIds.filter(id => id !== session.id);
        ctx.updateLocal({historyIds:[session.id, ...ids]});
      } else ctx.refresh();
    }, 820);
  }
  const button = main.querySelector('.gs-tools-trigger');
  const observer = button && mountFloatingButton(button, session);
  return () => { clearTimeout(timer); observer?.disconnect(); };
}

function mountFloatingButton(button, session) {
  const area = button.parentElement;
  let gesture, dragged = false;
  function bounds() {
    return {x:area.clientWidth - button.offsetWidth, y:area.clientHeight - button.offsetHeight};
  }
  function snap() {
    const {x,y} = bounds();
    button.style.left = (session.side === 'right' ? x : 0) + 'px';
    button.style.top = Math.round(y * session.heightRatio) + 'px';
  }
  button.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    dragged = false;
    gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, left:button.offsetLeft, top:button.offsetTop};
    button.setPointerCapture(event.pointerId);
  };
  button.onpointermove = event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (!dragged && Math.hypot(dx,dy) < 5) return;
    dragged = true;
    const {x,y} = bounds();
    button.style.left = Math.max(0, Math.min(x,gesture.left + dx)) + 'px';
    button.style.top = Math.max(0, Math.min(y,gesture.top + dy)) + 'px';
  };
  button.onpointerup = button.onpointercancel = event => {
    if (gesture?.id !== event.pointerId) return;
    if (dragged && event.type === 'pointerup') {
      const {x,y} = bounds();
      session.side = button.offsetLeft < x / 2 ? 'left' : 'right';
      session.heightRatio = button.offsetTop / Math.max(1,y);
    }
    gesture = null;
    snap();
  };
  button.onclick = event => {
    if (dragged && event.detail) event.stopPropagation();
    dragged = false;
  };
  snap();
  const observer = new ResizeObserver(snap);
  observer.observe(area);
  return observer;
}

export function gameDetailAction(action, value, ctx) {
  const params = ctx.pageParams;
  switch (action) {
    case 'gd-save': ctx.toggleFavorite(value); break;
    case 'gd-provider': ctx.openProvider(value); break;
    case 'gd-fullscreen': ctx.updatePageParams({fullscreen:!params.fullscreen}); break;
    case 'gd-launch': startSession(ctx,value); break;
    case 'gd-bet': {
      const session = sessions.get(params.sessionId);
      if (ctx.state.page === 'game-session' && session?.mode === 'real' && session.stage === 'ready' && matchesAccount(session, ctx.state)) {
        const gate = realPlayGate(ctx.state);
        if (gate) ctx.open(gate, {requiredWager:wager});
        else ctx.open('bet-slip', {gameId:session.id});
      }
      break;
    }
    case 'gd-reload': {
      const session = sessions.get(params.sessionId);
      if (session && matchesAccount(session, ctx.state)) {
        session.retried = true;
        session.stage = 'loading';
        ctx.refresh();
        ctx.back();
      }
      break;
    }
    case 'gd-retry': {
      const session = sessions.get(params.sessionId);
      if (session?.stage === 'failed') { session.retried = true; session.stage = 'loading'; ctx.refresh(); }
      break;
    }
    default: return false;
  }
  return true;
}
