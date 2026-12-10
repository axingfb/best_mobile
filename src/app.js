import {duelProviders} from './duel-providers.js';
import {renderPage, searchResults, pageAction} from './pages.js';
import {policySlugs} from './policies.js';
import {getFaqGuide, resolveFaq, revealFaqTopic, sameFaqPage} from './faq.js';
import {getPromotion} from './promo-data.js';
import {claimFreeSpins, mountFreeSpinClaim} from './promos.js';
import {mountSportsbook} from './sportsbook.js';
import {games, getGame, categoryNames} from './catalog.js';
import {initialCasino, categoryTabs, casinoScope, casinoSearchScopes, casinoSearchResults, casinoAction, renderCasinoFilters, revealCasinoCategory} from './casino-discovery.js';
import {jackpotBanner} from './jackpot-banner.js';
import {renderWinSamples, runWinSample} from './win-samples.js';
import {mountLatestWins, startCasinoFeed, subscribeCasinoWins, setCasinoFeedAuto, isCasinoFeedAuto} from './casino-wins.js';
import {observeCardLabels, showCardWin} from './card-wins.js';
import {mountCasinoActivity, activityAction, activityOverlay} from './casino-activity.js';
import {renderGameDetail, renderGameSession, mountGameSession, gameDetailAction} from './game-detail.js';
import {createScenario, accountTitle, renderAccount, accountAction, accountInput} from './account.js';
import {renderSupport, supportAction, supportInput, sendSupportMessage} from './support.js';
import {pageNames, icon, header, dock, drawer, profile, sheet} from './frame.js';
import {floatingNav} from './navigation.js';
import {refreshWait, showBrandLoading} from './loading.js';
import {mountBannerCarousel} from './banner-carousel.js';
import {checkIn, claimReward, rewardNow, rewardStoragePrefix, syncRewards} from './reward-ledger.js';
import {renderRewards, renderTasks, taskControl} from './task-reward-pages.js';

if (refreshWait) await refreshWait;

const main = document.querySelector('#content');
const dockEl = document.querySelector('#dock');
const overlay = document.querySelector('#overlay');
const base = document.querySelector('#app-base');
const headerEl = document.querySelector('#header');
const previewParams = new URLSearchParams(location.search);
const jackpots = jackpotBanner(document.querySelector('#jackpot-region'), icon);
const sampleLaunch = document.querySelector('.casino-sample-launch');
let samplesEnabled = previewParams.has('samples');
if (samplesEnabled) setCasinoFeedAuto(false);
let unmountLatest;
const scenarioKey = 'sbet:preview:account';
function savedScenario() {
  try { return sessionStorage.getItem(scenarioKey); } catch { return null; }
}
function rememberScenario(id) {
  try { sessionStorage.setItem(scenarioKey, id); } catch { /* The profile remains active in this tab. */ }
}
const state = {
  ...createScenario(previewParams.get('scenario') || savedScenario() || 'recent'), page: 'home', accountRevision: 0,
  categories: [...categoryNames], sportsEnabled: true, casino: initialCasino(),
};
const visit = crypto.randomUUID();
let serial = 0, route, pendingNavigation, traversing = false;
let toastTimer, rewardTimer, claimToastTimer;
const retainedClaims = new Map();
function showClaimToast(message = 'Reward claimed') {
  const toast = document.querySelector('#claim-toast');
  clearTimeout(claimToastTimer);
  toast.textContent = message;
  toast.hidden = false;
  claimToastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
}
const rewardTabs = {tasks:['starter','daily'], rewards:['pending','claimed','expired']};
const isRewardPage = page => Object.hasOwn(rewardTabs, page);
const isPolicyPage = page => Object.hasOwn(policySlugs, page);
function rewardTab(page, name) {
  return rewardTabs[page].includes(name) ? name : rewardTabs[page][0];
}
let keyboardMode = false, activeControl = null;
let homeCarousel, unmountActivity, unmountSession, unmountClaim, searchTimer, searchScope;
const views = new Map(), pagePositions = new Map();
const isTextField = el => el?.matches('input:not([type=button]),textarea,[contenteditable=true]');
const nav = floatingNav(main, dockEl, () => !!route?.type || isTextField(document.activeElement) || (keyboardMode && dockEl.contains(document.activeElement)));
const isCatalog = page => page === 'casino' || page === 'casino-directory';
const homeCollections = ['Recently Played', 'Recommended for You', 'Featured Slots', 'Popular Sports Events'];
const otherCollections = ['Providers', 'S Bet Picks', ...homeCollections];
const titles = {...pageNames, 'sports-collection':'Popular Sports Events', 'casino-directory':'Game directory', game: 'Game details', 'game-session': 'Game'};
const ctx = {
  state, icon, navigate, open, back, close, refresh, browseSlots, selectScenario, updateLocal,
  updateSettings, updateCasino, updateOverlay, toggleFavorite, openCategory, openCollection, openProvider,
  openGame, startGame, updatePageParams, getSearch, applyCasinoFilters,
  get params() { return route.type ? route.params : route.pageParams; },
  get pageParams() { return route.pageParams; },
};

function identify(el) {
  if (!el || el === document.body) return null;
  if (el.id) return '#' + CSS.escape(el.id);
  const attr = ['data-action','data-page-input','data-scroll-key','name','href'].find(key => el.hasAttribute(key));
  if (!attr) return null;
  let selector = '[' + attr + '="' + CSS.escape(el.getAttribute(attr)) + '"]';
  if (el.hasAttribute('data-value')) selector += '[data-value="' + CSS.escape(el.dataset.value) + '"]';
  return selector;
}
function focusSelector(pane) {
  const el = pane.contains(activeControl) ? activeControl : document.activeElement;
  return pane.contains(el) ? identify(el) : null;
}
function setFocus(el) { el?.focus({preventScroll:true}); }
function getSearch() {
  return {query: main.querySelector('#game-query')?.value || '', scope: searchScope};
}
function captureBase() {
  const rail = Object.fromEntries([...main.querySelectorAll('[data-scroll-key]')].map(el => [el.dataset.scrollKey, el.scrollLeft]));
  return {
    ...getSearch(), top: main.scrollTop, rail, compact: nav.compact, bannerIndex: homeCarousel?.index,
    focus: route.type ? views.get(route.baseKey)?.focus : focusSelector(base),
    directory: state.page === 'casino-directory',
    casino: isCatalog(state.page) ? {...state.casino} : undefined,
  };
}
const panelScroller = () => overlay.querySelector('.sheet-body,.side-content,.support-scroll,.support-thread');
function capturePanel() {
  return {focus: focusSelector(overlay), panelTop: panelScroller()?.scrollTop || 0};
}
function save() {
  if (route.type) {
    views.set(route.key, capturePanel());
    return;
  }
  const view = captureBase();
  views.set(route.baseKey, view);
  if (route.page === route.tab || route.page === 'home') pagePositions.set(route.page, view);
  // Keep the reading or list position on its history entry across reloads.
  if ((['promos', 'faq'].includes(route.page) || isPolicyPage(route.page)) && history.state?.visit === visit && history.state.key === route.key) {
    history.replaceState({...route, listView:{top:view.top, focus:view.focus, compact:view.compact, rail:view.rail}}, '');
  }
}
function updateQuery(loading = true) {
  clearTimeout(searchTimer);
  const input = main.querySelector('#game-query');
  if (!input) return;
  const query = input.value.trim(), panel = main.querySelector('#query-panel');
  const browse = main.querySelector('.browse-content'), casino = isCatalog(route.page);
  main.querySelector('.lobby-query [data-action="clear-query"]').hidden = !input.value;
  function showResults(active) {
    browse.inert = active;
    panel.hidden = !active;
    homeCarousel?.setPaused(Boolean(active || route.type));
  }
  if (!query) {
    showResults(false);
    panel.replaceChildren();
    searchScope = casino ? casinoScope(state.casino) : 'all';
    return;
  }
  const render = () => {
    showResults(true);
    const params = {query, scope: searchScope};
    panel.innerHTML = casino ? casinoSearchScopes(ctx, searchScope) + casinoSearchResults(ctx, params) : searchResults(ctx, params);
    observeCardLabels(main);
  };
  if (casino || !loading) { render(); return; }
  // Home retains its branded search transition. Each edit cancels the pending result.
  searchTimer = setTimeout(() => {
    showResults(true);
    panel.innerHTML = '<div class="query-loading" role="status"></div>';
    showBrandLoading(panel.firstElementChild, 'Searching games');
    searchTimer = setTimeout(render, 720);
  }, 500);
}
function renderBase(view, baseChanged) {
  clearTimeout(searchTimer);
  homeCarousel?.destroy();
  unmountActivity?.();
  unmountLatest?.();
  unmountSession?.();
  unmountClaim?.();
  homeCarousel = unmountActivity = unmountSession = unmountClaim = null;
  state.page = route.page;
  if (route.page === 'game') main.innerHTML = renderGameDetail(ctx, route.pageParams);
  else if (route.page === 'game-session') main.innerHTML = renderGameSession(ctx, route.pageParams);
  else if (route.page === 'tasks') main.innerHTML = renderTasks(ctx);
  else if (route.page === 'rewards') main.innerHTML = renderRewards(ctx, retainedClaims);
  else if (route.page === 'sports' && state.sportsEnabled) mountSportsbook(main, baseChanged);
  else main.innerHTML = renderPage(ctx);
  if (route.page === 'home') homeCarousel = mountBannerCarousel(main, view.bannerIndex);
  const promo = getPromotion(route.pageParams.promoId);
  if (route.page === 'promo-detail' && promo.action.name === 'promo-claim') unmountClaim = mountFreeSpinClaim(main, ctx);
  if (isCatalog(route.page)) unmountActivity = mountCasinoActivity(main, ctx);
  const input = main.querySelector('#game-query');
  if (input) {
    input.value = view.query || '';
    searchScope = route.page === 'home' ? 'all' : view.scope || casinoScope(state.casino);
    updateQuery(false);
  }
  observeCardLabels(main);
  unmountLatest = mountLatestWins(main);
  const promoTitle = route.page === 'promo-games' ? 'Eligible Games · ' + promo.title : promo?.title;
  const title = getFaqGuide(route.pageParams.guideId)?.title || getGame(route.pageParams.id)?.name || promoTitle
    || route.pageParams.provider || route.pageParams.category || titles[route.page];
  main.setAttribute('aria-label', title);
  headerEl.innerHTML = header(state);
  document.title = 'S Bet · ' + title;
  if (route.page === 'game-session') unmountSession = mountGameSession(main, ctx, route.pageParams);
}
function renderOverlay() {
  const {type, depth, params} = route;
  overlay.hidden = !type;
  base.inert = !!type;
  homeCarousel?.setPaused(Boolean(type || getSearch().query.trim()));
  headerEl.querySelector('[data-value="profile"]')?.setAttribute('aria-expanded', String(type === 'profile'));
  if (!type) { overlay.replaceChildren(); return; }
  let html;
  if (type === 'menu') html = drawer(ctx);
  else if (type === 'support') html = renderSupport(ctx);
  else if (type === 'game-tools') {
    const trigger = main.querySelector('.gs-tools-trigger')?.getBoundingClientRect();
    const rect = overlay.getBoundingClientRect();
    const top = trigger ? trigger.top - rect.top : 64;
    const side = trigger && trigger.left - rect.left < rect.width / 2 ? 'left' : 'right';
    const inset = trigger ? (side === 'left' ? trigger.left - rect.left : rect.right - trigger.right) : 6;
    html = `<section class="gs-tools-panel" role="dialog" aria-modal="true" aria-label="Game tools" tabindex="-1" style="top:${top}px;${side}:${inset}px;flex-direction:${side === 'left' ? 'row' : 'row-reverse'}">
      <button aria-label="Close game tools" data-action="back">${icon('x',20)}</button>
      <button aria-label="Deposit" title="Deposit" data-action="${state.loggedIn ? 'ac-transfer' : 'open'}" data-value="${state.loggedIn ? 'Deposit' : 'login'}">${icon('wallet',20)}</button>
      <button aria-label="Reload game" title="Reload game" data-action="gd-reload">↻</button>
      <button aria-label="Exit game" title="Exit game" data-action="exit-session">${icon('sign-out',20)}</button></section>`;
  }
  else if (type === 'profile' && state.loggedIn) html = profile();
  else {
    let body, title;
    const activity = activityOverlay(type, params, ctx);
    if (type === 'win-samples') { title = 'Casino win samples'; body = renderWinSamples(); }
    else if (activity) ({title, body} = activity);
    else if (type === 'casino-filters') { title = 'Filters'; body = renderCasinoFilters(ctx); }
    else {
      const form = type === 'profile' ? 'login' : type;
      title = accountTitle(form);
      body = renderAccount(form, params, ctx);
    }
    html = sheet(title, body, type, depth);
  }
  overlay.innerHTML = '<div class="backdrop" aria-hidden="true" data-action="close"></div>' + html;
}
function display(next, options = {}) {
  const old = route;
  const baseChanged = old?.baseKey !== next.baseKey;
  const view = options.view || views.get(next.baseKey) || next.listView || {};
  if (baseChanged) retainedClaims.clear();
  route = next;
  sampleLaunch.hidden = !samplesEnabled || !isCatalog(next.page);
  if (!isCatalog(next.page) || (next.type && next.type !== 'win-samples')) jackpots.clear();
  jackpots.setPaused(next.type === 'win-samples');
  activeControl = null;
  if (baseChanged || options.redraw) {
    if (isCatalog(next.page) && baseChanged) {
      state.casino = {...(view.casino || initialCasino(next.pageParams.category, next.pageParams.provider))};
    }
    renderBase(view, baseChanged);
    if (!old && !matchMedia('(prefers-reduced-motion: reduce)').matches) main.querySelector('[data-enter]')?.classList.add('first-entry');
    main.scrollTop = view.top || 0;
    main.querySelectorAll('[data-scroll-key]').forEach(el => { el.scrollLeft = view.rail?.[el.dataset.scrollKey] || 0; });
    if (next.page === 'casino') revealCasinoCategory(main);
    if (next.page === 'faq' && !next.pageParams.guideId) revealFaqTopic(main);
  }
  dockEl.innerHTML = dock(next.tab, next.type);
  renderOverlay();
  nav.reset(baseChanged || options.redraw ? !!view.compact : nav.compact);
  if (next.type) {
    const panel = options.panel || views.get(next.key) || {};
    overlay.classList.toggle('layer-enter', !old?.type);
    const scroller = panelScroller();
    if (scroller) scroller.scrollTop = panel.panelTop ?? (scroller.matches('.support-thread') ? scroller.scrollHeight : 0);
    setFocus((panel.focus && overlay.querySelector(panel.focus)) || overlay.querySelector('[role=dialog]'));
  } else if (old) setFocus((view.focus && base.querySelector(view.focus)) || main);
}
function pageRoute(page, tab, pageParams = {}) {
  const key = ++serial;
  return {visit, key, baseKey: key, page, tab, pageParams, type: null, depth: 0, params: {}};
}
function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function providerSlug(name) {
  return duelProviders.find(item => item.name === name)?.slug || slug(name);
}
function routeURL(next) {
  const url = new URL(location.href);
  if (next.type === 'support') url.searchParams.set('support', '1');
  else url.searchParams.delete('support');
  if (url.searchParams.has('promos')) {
    url.searchParams.delete('view');
    url.searchParams.delete('game');
  }
  for (const key of ['casino', 'category', 'provider', 'sports', 'promos', 'tasks', 'rewards', 'faq', 'faqPage', 'policy']) url.searchParams.delete(key);
  const {category, provider, promoId, id} = next.pageParams;
  if (isPolicyPage(next.page)) url.searchParams.set('policy', policySlugs[next.page]);
  else if (next.page === 'faq') {
    const {guideId, topic, listPage} = next.pageParams;
    url.searchParams.set('faq', guideId || topic || 'all');
    if (listPage > 1) url.searchParams.set('faqPage', listPage);
  } else if (isRewardPage(next.page)) url.searchParams.set(next.page, rewardTab(next.page, next.pageParams.tab));
  else if (next.page === 'promos') url.searchParams.set('promos', 'all');
  else if (promoId) {
    url.searchParams.set('promos', promoId);
    if (next.page === 'promo-games') url.searchParams.set('view', 'games');
    if (next.page === 'game') url.searchParams.set('game', id);
  } else if (next.page === 'casino') url.searchParams.set('casino', slug(category || 'Slots'));
  else if (next.page === 'sports') url.searchParams.set('sports', 'tile');
  else if (next.page === 'casino-directory' || next.page === 'sports-collection') {
    if (provider) url.searchParams.set('provider', providerSlug(provider));
    else url.searchParams.set('category', slug(category));
  }
  return url;
}
function commit(next, options) {
  if ((next.pageParams.promoId || isRewardPage(next.page) || next.page === 'faq' || isPolicyPage(next.page)) && !next.type) next.fromApp = true;
  history.pushState(next, '', routeURL(next));
  display(next, options);
}
function open(type, params = {}) {
  if (traversing) return;
  save();
  const next = {...route, key: ++serial, type, depth: route.depth + 1, params: {...params}};
  if (type === 'support' && route.type !== 'support') next.supportOriginDepth = route.depth;
  commit(next);
}
function back() {
  if (traversing) return;
  const {promoId, id} = route.pageParams;
  if (route.page === 'faq' && route.pageParams.guideId && !route.type && !route.fromApp) {
    const list = pageRoute('faq', null, resolveFaq('all'));
    history.replaceState(list, '', routeURL(list));
    display(list);
    return;
  }
  if ((isRewardPage(route.page) || isPolicyPage(route.page)) && !route.type && !route.fromApp) {
    const home = pageRoute('home', null);
    history.replaceState(home, '', routeURL(home));
    display(home);
    return;
  }
  if (promoId && !route.type && !route.fromApp) {
    const promo = getPromotion(promoId);
    const parent = route.page === 'promo-detail' ? pageRoute('promos', 'promos')
      : pageRoute(promo.gameIds?.includes(id) ? 'promo-games' : 'promo-detail', 'promos', {promoId});
    history.replaceState(parent, '', routeURL(parent));
    display(parent);
    return;
  }
  if (route.key === 1 && !route.type && ['casino-directory','sports-collection'].includes(route.page)) {
    const parent = route.tab === 'casino' ? pageRoute('casino', 'casino', {category:'Lobby'}) : pageRoute('home', null);
    history.replaceState(parent, '', routeURL(parent));
    display(parent);
    return;
  }
  if (route.key !== 1 || route.fromApp) {
    save(); traversing = true; history.back();
  }
}
function close(toDepth = 0) {
  if (route.depth > toDepth && !traversing) {
    save(); traversing = true; history.go(toDepth - route.depth);
  }
}
function afterOverlayClose(action) {
  pendingNavigation = action;
  close();
}
function navigate(page, options = {}) {
  if (!(page in pageNames) || traversing) return;
  if (route.type) { afterOverlayClose(() => navigate(page, options)); return; }
  save();
  const business = ['home','casino','sports','promos'].includes(page);
  const tab = Object.hasOwn(options, 'tab') ? options.tab : (isRewardPage(page) || isPolicyPage(page)) ? null : business ? (page === 'home' ? null : page) : route.tab;
  const remembered = options.reset || page === 'home' ? {} : pagePositions.get(page) || {};
  const view = {...remembered, compact:false, focus:null};
  if (options.casino) view.casino = options.casino;
  if (page === route.page && tab === route.tab) {
    if (isRewardPage(page)) {
      retainedClaims.clear();
      updatePageParams({tab:rewardTabs[page][0]});
      main.scrollTop = 0;
      return;
    }
    if (page === 'home') { display(route, {redraw:true, view}); return; }
    if (!options.reset) return;
  }
  const params = page === 'casino' ? {category:view.casino?.category || 'Slots'} : {};
  commit(pageRoute(page, tab, params), {view});
}
function browseSlots() { navigate('casino', {reset:true, casino:initialCasino()}); }
function openCategory(category) {
  if (route.page === 'casino' && state.casino.category === category && !state.casino.directoryProvider) return;
  navigate('casino', {reset:true, casino:initialCasino(category), tab:route.page === 'casino' ? route.tab : 'casino'});
}
function openCollection(category, provider = null) {
  if (traversing) return;
  save();
  const page = category === 'Popular Sports Events' ? 'sports-collection' : 'casino-directory';
  if (route.page === page && route.pageParams.category === category && route.pageParams.provider === provider) {
    main.scrollTop = 0;
    nav.reset(false);
    setFocus(main);
    return;
  }
  commit(pageRoute(page, route.tab, {category, provider}));
}
function openProvider(name) {
  openCollection('Providers', name);
}
function openGame(id) {
  if (!getGame(id) || traversing) return;
  save();
  const params = {id};
  if (route.page === 'promo-games') params.promoId = route.pageParams.promoId;
  commit(pageRoute('game', route.tab, params));
}
function openPromoPage(page, promoId) {
  const promo = getPromotion(promoId);
  if (!promo || traversing) return;
  if (route.type) { afterOverlayClose(() => openPromoPage(page, promoId)); return; }
  const params = {promoId};
  if (page === 'game') params.id = promo.featuredGameId;
  save();
  commit(pageRoute(page, 'promos', params));
}
function startGame(params) {
  if (route.page !== 'game' || route.type || traversing) return;
  save();
  commit(pageRoute('game-session', route.tab, params));
}
function refresh() {
  scheduleRewards();
  display(route, {redraw:true, view:captureBase(), panel:route.type ? capturePanel() : null});
}
function scheduleRewards() {
  clearTimeout(rewardTimer);
  syncRewards(state);
  const next = state.rewardView.nextChangeAt;
  if (state.loggedIn && Number.isFinite(next)) {
    rewardTimer = setTimeout(refresh, Math.max(1, next - rewardNow() + 1));
  }
}
function updateOverlay(patch, options = {}) {
  const panel = capturePanel();
  route = {...route, params:{...route.params, ...patch}};
  history.replaceState(route, '', location.href);
  if (options.render !== false) display(route, {panel});
}
function updatePageParams(patch) {
  route = {...route, pageParams:{...route.pageParams, ...patch}};
  history.replaceState(route, '', isRewardPage(route.page) ? routeURL(route) : location.href);
  refresh();
}
function updateLocal(patch) { Object.assign(state, patch); refresh(); }
function updateCasino(patch) { Object.assign(state.casino, patch); refresh(); }
function applyCasinoFilters(patch) {
  Object.assign(state.casino, patch, {limit:28, searchLimit:28});
  refresh();
  back();
}
function updateSettings(patch) {
  Object.assign(state, patch);
  if (patch.categories) {
    const supported = [...categoryTabs(state), ...otherCollections];
    for (const view of [...views.values(), ...pagePositions.values()]) {
      if (!view.directory && view.casino && !supported.includes(view.casino.category)) Object.assign(view, {casino:initialCasino(), top:0, query:'', scope:'Slots'});
    }
    if (state.page !== 'casino-directory' && !supported.includes(state.casino.category)) state.casino = initialCasino();
  }
  refresh();
}
function selectScenario(id) {
  retainedClaims.clear();
  Object.assign(state, createScenario(id));
  rememberScenario(state.scenario);
  const url = new URL(location.href);
  if (url.searchParams.has('scenario')) {
    url.searchParams.set('scenario', state.scenario);
    history.replaceState(route, '', url);
  }
  state.accountRevision++;
  state.casino.favoritesOnly = false;
  for (const view of views.values()) if (view.casino) view.casino.favoritesOnly = false;
  refresh();
}
function toggleFavorite(id) {
  if (!getGame(id)) return;
  if (!state.loggedIn) { open('login'); return; }
  const had = state.favorites.includes(id);
  state.favorites = had ? state.favorites.filter(item => item !== id) : [...state.favorites, id];
  refresh();
  document.querySelector('#announce').textContent = had ? 'Removed from favorites' : 'Added to favorites';
}

window.addEventListener('popstate', event => {
  if (event.state?.visit !== visit) {
    traversing = false;
    const destination = entryRoute(new URLSearchParams(location.search));
    history.replaceState(destination, '', location.href);
    display(destination);
    return;
  }
  save();
  traversing = false;
  display(event.state);
  if (pendingNavigation && !route.type) {
    const follow = pendingNavigation;
    pendingNavigation = null;
    follow();
  }
});
document.addEventListener('click', event => {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled || (route.type && !overlay.contains(el))) return;
  if (el.matches('a[href]') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
  event.preventDefault();
  if (el.matches('button,a,select')) activeControl = el;
  const {action, value = ''} = el.dataset;
  switch (action) {
    case 'sample-picker': {
      if (!samplesEnabled) setCasinoFeedAuto(false);
      samplesEnabled = true;
      const showPicker = () => {
        if (!isCatalog(route.page)) navigate('casino', {reset:true, casino:initialCasino('Lobby')});
        open('win-samples');
      };
      if (route.type) afterOverlayClose(showPicker);
      else showPicker();
      break;
    }
    case 'sample-auto':
      setCasinoFeedAuto(!isCasinoFeedAuto());
      el.setAttribute('aria-checked', String(isCasinoFeedAuto()));
      break;
    case 'sample-run': {
      const kind = overlay.querySelector('#win-sample').value;
      afterOverlayClose(() => runWinSample(kind,main));
      break;
    }
    case 'clear-query': {
      const input = main.querySelector('#game-query');
      input.value = '';
      if (isCatalog(route.page)) state.casino.searchLimit = 28;
      updateQuery(); input.focus(); break;
    }
    case 'page-scope': searchScope = value; state.casino.searchLimit = 28; updateQuery(); break;
    case 'logo': navigate('home', {reset:true}); break;
    case 'nav': navigate(value); break;
    case 'menu-faq': navigate('faq', {reset:true, tab:null}); break;
    case 'faq-link': {
      if (traversing) break;
      const query = new URL(el.href).searchParams;
      const params = resolveFaq(query.get('faq'), query.get('faqPage'));
      if (sameFaqPage(route.pageParams, params)) break;
      save();
      commit(pageRoute('faq', null, params), {view:{focus:el.closest('.faq-topics') ? identify(el) : null}});
      break;
    }
    case 'task-tab':
    case 'reward-tab':
      if (isRewardPage(route.page)) {
        if (value !== rewardTab(route.page, route.pageParams.tab)) retainedClaims.clear();
        updatePageParams({tab:rewardTab(route.page, value)});
        main.scrollTop = 0;
      }
      break;
    case 'task-check-in': {
      const checkedIn = checkIn(state);
      if (!checkedIn) { refresh(); break; }
      const task = state.rewardView.tasks.find(item => item.id === 'check-in');
      el.parentElement.innerHTML = taskControl(ctx, task);
      const message = task.status === 'claimed'
        ? `Checked in. ₱${task.amount.toLocaleString('en-PH')} added to your wallet.` : 'Checked in.';
      showClaimToast(message);
      document.querySelector('#announce').textContent = message;
      scheduleRewards();
      headerEl.innerHTML = header(state);
      break;
    }
    case 'reward-claim': {
      const pending = state.rewardView.records.find(item => item.id === value && item.status === 'pending');
      const claimed = claimReward(state, value);
      if (!claimed) { refresh(); break; }
      if (pending && route.page === 'rewards') {
        retainedClaims.set(value, pending);
        el.disabled = true;
        el.classList.replace('gd-primary', 'gd-secondary');
        el.textContent = 'Claimed';
        el.setAttribute('aria-label', 'Claimed');
      } else {
        const task = state.rewardView.tasks.find(item => item.rewardId === value);
        if (task) el.parentElement.innerHTML = taskControl(ctx, task);
      }
      showClaimToast();
      scheduleRewards();
      headerEl.innerHTML = header(state);
      const record = state.rewardView.records.find(item => item.id === value);
      if (claimed && record) document.querySelector('#announce').textContent =
        `${record.sourceName} claimed. ₱${record.amount.toLocaleString('en-PH')} added to your wallet.`;
      break;
    }
    case 'promo-detail': openPromoPage('promo-detail', value); break;
    case 'promo-games': openPromoPage('promo-games', value); break;
    case 'promo-featured': openPromoPage('game', value); break;
    case 'promo-claim':
      claimFreeSpins();
      refresh();
      setFocus(main.querySelector('[data-action="promo-games"]'));
      break;
    case 'exit-session':
      if (route.type === 'game-tools' && !traversing) {
        save();
        traversing = true;
        history.go(-(route.depth + 1));
      }
      break;
    case 'open': open(value); break;
    case 'back': back(); break;
    case 'close': close(route.type === 'support' ? route.supportOriginDepth : 0); break;
    case 'menu-toggle': {
      const expanded = !ctx.params[value];
      updateOverlay({[value]:expanded}, {render:false});
      document.getElementById(el.getAttribute('aria-controls')).hidden = !expanded;
      el.setAttribute('aria-expanded', String(expanded));
      break;
    }
    case 'menu-sport': navigate('sports', {reset:true}); break;
    case 'menu-promos': navigate('promos', {reset:true}); break;
    case 'menu-chat': {
      const support = {...route, type:'support', params:{}};
      history.replaceState(support, '', routeURL(support));
      display(support);
      break;
    }
    case 'menu-placeholder': {
      const toast = overlay.querySelector('.menu-toast');
      clearTimeout(toastTimer);
      toast.textContent = 'Coming soon';
      toastTimer = setTimeout(() => { toast.textContent = ''; }, 1800);
      break;
    }
    case 'menu-category': navigate('casino', {reset:true, casino:initialCasino(value)}); break;
    default:
      if (route.type === 'support' && supportAction(action, value, ctx)) break;
      if (casinoAction(action,value,ctx,el) || gameDetailAction(action,value,ctx,el) || activityAction(action,value,ctx,el) || pageAction(action,value,ctx,el)) break;
      accountAction(action,value,ctx,el);
  }
});
overlay.addEventListener('submit', event => {
  if (event.target.matches('.support-compose')) {
    event.preventDefault();
    sendSupportMessage(event.target, ctx);
  }
});
for (const event of ['input','change']) document.addEventListener(event, e => {
  activeControl = e.target;
  if (event === 'input' && route.type === 'support' && supportInput(e.target, ctx)) return;
  if (e.target.id === 'game-query') {
    if (event === 'input') {
      if (isCatalog(route.page)) state.casino.searchLimit = 28;
      updateQuery();
    }
    return;
  }
  accountInput(e.target, ctx);
});
document.addEventListener('pointerdown',()=>{keyboardMode=false;activeControl=null;},true);
document.addEventListener('focusin',e=>{
  if(e.target.matches('button,a,input,select,textarea'))activeControl=e.target;
  if(keyboardMode&&dockEl.contains(e.target))nav.reset(false);
  if(keyboardMode&&!route.type&&main.contains(e.target)&&e.target!==main){
    const el=e.target;
    requestAnimationFrame(()=>{
      if(document.activeElement!==el)return;
      const target=el.getBoundingClientRect(),dockTop=dockEl.getBoundingClientRect().top;
      if(target.bottom+6>dockTop){
        const current=nav.compact;
        main.scrollTop+=target.bottom+6-dockTop;
        nav.reset(current);
      }
    });
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Tab')keyboardMode=true;
  if(e.key==='Enter' && e.target.id==='game-query'){e.preventDefault();e.target.blur();return;}
  if(e.key==='Escape' && !route.type && route.page==='game-session' && route.pageParams.fullscreen && !document.fullscreenElement){e.preventDefault();back();return;}
  if(e.key==='Escape'&&route.type){e.preventDefault();back();return;}
  if(e.key!=='Tab'||!route.type)return;
  const targets=[...overlay.querySelectorAll('a[href],button:not(:disabled),input,select,textarea,[tabindex="0"]')].filter(el=>el.getClientRects().length);
  if(!targets.length)return;
  const first=targets[0],last=targets.at(-1),active=document.activeElement;
  if(e.shiftKey&&(active===first||active.matches('[role=dialog]'))){e.preventDefault();setFocus(last);}
  else if(!e.shiftKey&&active===last){e.preventDefault();setFocus(first);}
});
function syncViewport(){
  const vv=window.visualViewport;
  if(!vv||vv.scale!==1)return;
  document.documentElement.style.setProperty('--visible-height',vv.height+'px');
  document.documentElement.style.setProperty('--visible-top',vv.offsetTop+'px');
}
window.visualViewport?.addEventListener('resize',syncViewport);
window.visualViewport?.addEventListener('scroll',syncViewport);
syncViewport();
history.scrollRestoration = 'manual';
function entryRoute(params) {
  const policy = Object.keys(policySlugs).find(page => policySlugs[page] === params.get('policy'));
  if (policy) {
    const next = pageRoute(policy, null);
    if (history.state?.page === policy) {
      next.fromApp = history.state.fromApp;
      next.listView = history.state.listView;
    }
    return next;
  }
  if (params.has('faq')) {
    const selected = resolveFaq(params.get('faq'), params.get('faqPage'));
    const next = pageRoute('faq', null, selected);
    const prior = history.state;
    if (prior?.page === 'faq' && sameFaqPage(prior.pageParams, selected)) {
      next.fromApp = prior.fromApp;
      next.listView = prior.listView;
    }
    return next;
  }
  for (const page of Object.keys(rewardTabs)) {
    if (!params.has(page)) continue;
    const next = pageRoute(page, null, {tab:rewardTab(page, params.get(page))});
    next.fromApp = history.state?.page === page && history.state.fromApp === true;
    return next;
  }
  if (params.has('promos')) {
    const promo = getPromotion(params.get('promos'));
    const prior = history.state;
    if (!promo) {
      const list = pageRoute('promos', 'promos');
      if (prior?.page === 'promos') list.listView = prior.listView;
      return list;
    }
    const promoId = promo.id, id = params.get('game');
    const isPromoGame = id && (promo.featuredGameId === id || promo.gameIds?.includes(id)) && getGame(id);
    const page = isPromoGame ? 'game' : params.get('view') === 'games' && promo.gameIds ? 'promo-games' : 'promo-detail';
    const next = pageRoute(page, 'promos', isPromoGame ? {promoId, id} : {promoId});
    next.fromApp = prior?.page === page && prior.pageParams?.promoId === promoId && prior.fromApp === true;
    return next;
  }
  if (params.has('sports')) return pageRoute('sports', 'sports');
  const categories = categoryTabs(state);
  const providerKey = params.get('provider');
  const provider = duelProviders.find(item => item.slug === providerKey)?.name ||
    games.find(game => slug(game.provider) === providerKey)?.provider;
  const category = provider ? 'Providers' : [...categories, ...otherCollections].find(name => slug(name) === params.get('category'));
  if (category && category !== 'Lobby') {
    const page = category === 'Popular Sports Events' ? 'sports-collection' : 'casino-directory';
    const prior = history.state;
    const tab = prior?.page === page && prior.pageParams?.category === category ? prior.tab : homeCollections.includes(category) ? null : 'casino';
    return pageRoute(page, tab, {category, provider});
  }
  const primary = categories.find(name => slug(name) === params.get('casino'));
  return primary ? pageRoute('casino', 'casino', {category:primary}) : pageRoute('home', null);
}
rememberScenario(state.scenario);
scheduleRewards();
window.addEventListener('storage', event => {
  if (!event.key || event.key.startsWith(rewardStoragePrefix + state.scenario + ':')) refresh();
});
function resumeRewards() {
  const next = state.rewardView.nextChangeAt;
  if (document.visibilityState === 'visible' && Number.isFinite(next) && rewardNow() >= next) refresh();
}
document.addEventListener('visibilitychange', resumeRewards);
window.addEventListener('pageshow', resumeRewards);
const initial = entryRoute(previewParams);
history.replaceState(initial, '', previewParams.has('support') ? routeURL(initial) : location.href);
if (refreshWait) {
  const loadingScreen = document.getElementById('brand-loading');
  loadingScreen.hidden = true;
  loadingScreen.replaceChildren();
}
base.hidden = false;
subscribeCasinoWins(bet => {
  if (document.hidden || route.type) return;
  showCardWin(main,bet);
  if (bet.bigWin && isCatalog(route.page)) jackpots.enqueue(bet);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) jackpots.clear(); });
window.addEventListener('pagehide', () => {
  jackpots.clear();
  if (!route.type && isPolicyPage(route.page)) save();
});
display(initial);
startCasinoFeed();
if (previewParams.has('support')) open('support');
else if (previewParams.has('preview')) open('preview');
