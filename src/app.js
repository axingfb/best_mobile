import {affiliateProfile, syncAffiliate} from './affiliate-model.js';
import {affiliateKey} from './affiliate-store.js';
import {afPages, affiliateAction, affiliateOverlay, mountAffiliate, renderAffiliate} from './affiliate.js';
import {copyBetId, renderBetType} from './my-bets.js';
import {backButton} from './back-button.js';
import {mountTransactions} from './transactions.js';
import {wageringBalances} from './wagering-model.js';
import {mountWagering} from './wagering.js';
import {inboxKey, passwordChanged, syncInbox} from './inbox-model.js';
import {inboxCategory, mountInbox, renderInbox} from './inbox.js';
import {showToast} from './toast.js';
import {playerConfig} from './player-config.js';
import {configuredPlayer, createScenario, profileVersion} from './player-profile.js';
import {newVerification, discardDraft, releasePhotos} from './kyc-model.js';
import {mountKycPicker} from './kyc-picker.js';
import {mountAccountSettings, initWalletPassword} from './account-settings.js';
import {getAccount, maskPhone, returningPhone} from './auth-model.js';
import {mountAuth} from './auth-ui.js';
import {duelProviders} from './duel-providers.js';
import {renderPage, searchResults, pageAction} from './pages.js';
import {policySlugs} from './policies.js';
import {getFaqGuide, resolveFaq, revealFaqTopic, sameFaqPage} from './faq.js';
import {getPromotion} from './promo-data.js';
import {claimFreeSpins, mountFreeSpinClaim} from './promos.js';
import {mountSportsbook} from './sportsbook.js';
import {games, getGame, categoryNames} from './catalog.js';
import {personalCollections, initialCasino, categoryTabs, casinoScope, casinoSearchResults, casinoAction, renderCasinoFilters, revealCasinoCategory} from './casino-discovery.js';
import {jackpotBanner} from './jackpot-banner.js';
import {renderWinSamples, runWinSample} from './win-samples.js';
import {mountLatestWins, startCasinoFeed, subscribeCasinoWins, setCasinoFeedAuto, isCasinoFeedAuto} from './casino-wins.js';
import {observeCardLabels, showCardWin} from './card-wins.js';
import {mountCasinoActivity, activityAction, activityOverlay} from './casino-activity.js';
import {renderGameDetail, renderGameSession, mountGameSession, gameDetailAction} from './game-detail.js';
import {accountTitle, renderAccount, accountAction, accountInput} from './account.js';
import {renderSupport, supportAction, supportInput, sendSupportMessage} from './support.js';
import {pageNames, icon, header, dock, drawer, profile, sheet} from './frame.js';
import {floatingNav} from './navigation.js';
import {startupWait, showBrandLoading} from './loading.js';
import {mountBannerCarousel} from './banner-carousel.js';
import {checkIn, claimReward, rewardNow, rewardAccountPrefix, syncRewards, approveInviteAffiliate, restoreInviteMember} from './reward-ledger.js';
import {inviteScenarios} from './invite-config.js';
import {inviteCode, inviteMembers} from './invite-identity.js';
import {mountInviteQr} from './invite-share.js';
import {invitePages, renderInvite, inviteOverlay, inviteAction, mountInviteCalendar} from './invite.js';
import {renderRewardClaim, renderRewards, renderTasks, taskControl} from './task-reward-pages.js';
import {mountVip, renderVip} from './vip-page.js';
import {activateVipClock, vipClockPrefix, vipPreviewNow} from './vip-clock.js';
import {renderVipSamples, vipSampleAction} from './vip-samples.js';
import {vipScenarios} from './vip-config.js';

if (startupWait) await startupWait;

const main = document.querySelector('#content');
const dockEl = document.querySelector('#dock');
const overlay = document.querySelector('#overlay');
const base = document.querySelector('#app-base');
const headerEl = document.querySelector('#header');
const previewParams = new URLSearchParams(location.search);
const reviewing = previewParams.get('readmode') === '2';
const appEvents = reviewing ? document.getElementById('app') : document;
const authHash = /^#\/?(?:register|login)$/i;
const loginRequested = previewParams.has('ref') || ['login','register'].includes(previewParams.get('auth'))
  || previewParams.has('register') || authHash.test(location.hash);
const jackpots = jackpotBanner(document.querySelector('#jackpot-region'), icon);
const sampleLaunch = document.querySelector('.casino-sample-launch');
let samplesEnabled = previewParams.has('samples');
if (samplesEnabled) setCasinoFeedAuto(false);
let unmountLatest;
const scenarioKey = 'sbet:preview:account';
const version = profileVersion();
let savedIdentity, profileChanged = false;
try {
  const previous = sessionStorage.getItem(scenarioKey + ':version');
  profileChanged = previous != null && previous !== version;
  if (previous === version) savedIdentity = sessionStorage.getItem(scenarioKey);
} catch { /* Start from the file. */ }
function rememberScenario(id) {
  try {
    sessionStorage.setItem(scenarioKey + ':version', version);
    sessionStorage.setItem(scenarioKey, id);
  } catch { /* The profile remains active in this tab. */ }
}
function gameLibraryKey(player) {
  return 'sbet:game-library:' + (player.ledgerAccount || player.scenario);
}
function samplePlayer(id, account, wageringDemo) {
  const fixture = createScenario(account?.scenario || id, account?.scenario === 'new-player' ? [] : undefined);
  const afProfile = !account && affiliateProfile(id);
  if (afProfile) Object.assign(fixture,afProfile);
  const profile = account || (fixture.scenario === 'recent' ? getAccount(returningPhone) : null);
  return {
    ...fixture, demoProfile:null, kyc:newVerification(fixture.scenario, fixture.verificationStatus),
    identity:account?.phone || fixture.scenario, accountPhone:profile?.phone || '',
    wageringDemo, ledgerAccount:account?.scenario === 'new-player' ? account.memberId : afProfile?.ledgerAccount || null,
    ...(wageringDemo && {balance:wageringBalances[wageringDemo], ledgerAccount:'wagering-demo-' + wageringDemo}),
    ...(profile && {memberId:profile.memberId, displayName:profile.displayName, maskedPhone:maskPhone(profile.phone),
      passwordsSet:{...fixture.passwordsSet, login:profile.hasPassword}}),
  };
}
function playerState(id, account = null, wageringDemo = null) {
  const player = id === 'custom' && !account ? configuredPlayer(version) : samplePlayer(id, account, wageringDemo);
  if (player.loggedIn) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(gameLibraryKey(player)));
      for (const key of ['favorites','historyIds']) {
        if (Array.isArray(saved?.[key])) player[key] = [...new Set(saved[key].filter(getGame))];
      }
    } catch { /* Use the preview profile when storage is unavailable. */ }
  }
  initWalletPassword(player);
  return player;
}
// Page links still work. Old KYC query strings cannot change the player or select a tab.
const requestedSample = previewParams.get('scenario');
const previewScenario = profileChanged || ['unverified','kyc-rejected'].includes(requestedSample) ? null : requestedSample;
const wageringPreview = !profileChanged && !loginRequested && Object.hasOwn(wageringBalances, previewParams.get('wagering'))
  ? previewParams.get('wagering') : null;
const restoredAccount = !loginRequested && !previewScenario && savedIdentity?.startsWith('+') ? getAccount(savedIdentity) : null;
const initialScenario = loginRequested || savedIdentity?.startsWith('+') ? 'guest' : (savedIdentity || playerConfig.preset);
const state = {
  ...(wageringPreview ? playerState('recent', null, wageringPreview)
    : playerState(previewScenario || initialScenario, restoredAccount)),
  page: 'home', accountRevision: 0,
  categories: [...categoryNames], sportsEnabled: true, casino: initialCasino(),
};
activateVipClock(state.scenario);
const visit = crypto.randomUUID();
let serial = 0, route, pendingNavigation, traversing = false;
let rewardTimer, nextChangeAt;
let authController, authRoot;
const retainedClaims = new Map();
const rewardTabs = {tasks:['starter','daily'], rewards:['pending','claimed','expired']};
const isRewardPage = page => Object.hasOwn(rewardTabs, page);
const isPolicyPage = page => Object.hasOwn(policySlugs, page);
const personalPages = {
  account:'account', records:'transactions', 'my-bets':'my-bets',
  verification:'verification', limits:'betting-limits', wagering:'wagering',
};
const isPersonalPage = page => Object.hasOwn(personalPages, page);
const isInvitePage = page => Object.hasOwn(invitePages, page);
const isAffiliatePage = page => Object.hasOwn(afPages,page);
const isAccountPage = page => isAffiliatePage(page) || isPersonalPage(page) || isRewardPage(page) || isInvitePage(page) || page === 'vip' || page === 'inbox';
function inviteLanding() { return state.inviteView?.agentAt ? 'affiliate' : 'invite'; }
function inviteDestination(page) {
  if (page === 'invite-history' || page === 'invite-calendar') return page;
  return page === 'invite-friends' && !state.inviteView?.agentAt ? page : inviteLanding();
}
function rewardTab(page, name) {
  return rewardTabs[page].includes(name) ? name : rewardTabs[page][0];
}
let keyboardMode = false, activeControl = null;
let homeCarousel, unmountActivity, unmountSession, unmountClaim, searchTimer, searchScope;
const views = new Map(), pagePositions = new Map();
const isTextField = el => el?.matches('input:not([type=button]),textarea,[contenteditable=true]');
const nav = floatingNav(main, dockEl, () => !!route?.type || isTextField(document.activeElement) || (keyboardMode && dockEl.contains(document.activeElement)));
const isCatalog = page => page === 'casino' || page === 'casino-directory';
const homeCollections = ['Trending Games', 'Recommended for You', 'Popular Sports Events'];
const otherCollections = ['Providers', 'S Bet Picks', 'Featured Slots', ...personalCollections, ...homeCollections];
const titles = {...pageNames, 'sports-collection':'Popular Sports Events', 'casino-directory':'Game directory', game: 'Game details', 'game-session': 'Game'};
const ctx = {
  state, icon, navigate, open, back, close, refresh, browseSlots, selectScenario, updateLocal, configuredAccount:version,
  afGo, afSecurity, afFilter:patch => afterOverlayClose(() => updatePageParams(patch)),
  afSwitch(id) {
    afterOverlayClose(() => {
      selectScenario(id);
      if (route.page === 'affiliate') { updatePageParams({}); main.scrollTop = 0; }
      else afGo('affiliate');
    });
  },
  updateSettings, updateCasino, updateOverlay, toggleFavorite, openCategory, openCollection, openProvider,
  openGame, startGame, updatePageParams, openPersonalStep, getSearch, applyCasinoFilters,
  onPasswordChange(kind) {
    passwordChanged(state, kind);
    scheduleRewards();
    headerEl.innerHTML = header(state);
  },
  get params() { return route.type ? route.params : route.pageParams; },
  get pageParams() { return route.pageParams; },
  get personalStep() { return route.personalStep; },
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
function setFocus(el) {
  if (reviewing && document.activeElement?.matches('#reader, #review-switch button')) return;
  el?.focus({preventScroll:true});
}
function getSearch() {
  return {query: main.querySelector('#game-query')?.value || '', scope: searchScope};
}
function captureBase() {
  const rail = Object.fromEntries([...main.querySelectorAll('[data-scroll-key]')].map(el => [el.dataset.scrollKey, el.scrollLeft]));
  return {
    ...getSearch(), top: main.scrollTop, rail, compact: nav.compact, bannerIndex: homeCarousel?.index,
    focus: route.type ? views.get(route.stepKey ?? route.baseKey)?.focus : focusSelector(base),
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
  views.set(route.stepKey ?? route.baseKey, view);
  if (route.page === route.tab || route.page === 'home') pagePositions.set(route.page, view);
  // Keep the reading or list position on its history entry across reloads.
  if ((['promos', 'faq', 'inbox'].includes(route.page) || isAffiliatePage(route.page) || isInvitePage(route.page) || isPolicyPage(route.page)) && history.state?.visit === visit && history.state.key === route.key) {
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
    panel.innerHTML = casino ? casinoSearchResults(ctx, params) : searchResults(ctx, params);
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
  const personalView = main.querySelector('.personal-page');
  if (!baseChanged && ['account','records'].includes(route.page) && personalView?.dataset.revision === String(state.accountRevision)) {
    headerEl.innerHTML = header(state);
    if (route.page === 'records') personalView.dispatchEvent(new Event('personalrefresh'));
    return;
  }
  clearTimeout(searchTimer);
  homeCarousel?.destroy();
  unmountActivity?.();
  unmountLatest?.();
  unmountSession?.();
  unmountClaim?.();
  homeCarousel = unmountActivity = unmountSession = unmountClaim = null;
  state.page = route.page;
  if (isPersonalPage(route.page)) {
    const title = accountTitle(route.page);
    const betType = route.page === 'my-bets' && state.loggedIn ? renderBetType(icon, route.pageParams.betType) : '';
    main.innerHTML = `<article class="wrap personal-page${route.page === 'records' ? ' tx-page' : ''}">
      <header class="page-heading personal-page-head">${['verification','limits','wagering'].includes(route.page) ? backButton(icon) : ''}<h1 id="personal-title">${title}</h1>${betType}</header>
      ${renderAccount(route.page, route.pageParams, ctx)}
    </article>`;
    main.querySelector('.personal-page').dataset.revision = String(state.accountRevision);
    const settings = main.querySelector('.account-settings');
    if (settings) mountAccountSettings(settings, ctx);
    const transactions = main.querySelector('.tx-workspace');
    if (transactions) mountTransactions(transactions, ctx);
    const wagering = main.querySelector('.wagering');
    if (wagering) mountWagering(wagering, ctx);
  }
  else if (route.page === 'game') main.innerHTML = renderGameDetail(ctx, route.pageParams);
  else if (route.page === 'game-session') main.innerHTML = renderGameSession(ctx, route.pageParams);
  else if (route.page === 'tasks') main.innerHTML = renderTasks(ctx);
  else if (route.page === 'rewards') main.innerHTML = renderRewards(ctx, retainedClaims);
  else if (route.page === 'inbox') main.innerHTML = renderInbox(ctx);
  else if (isAffiliatePage(route.page)) {
    main.innerHTML = renderAffiliate(ctx,previewParams.has('preview'));
    mountAffiliate(main,ctx);
  }
  else if (isInvitePage(route.page)) {
    main.innerHTML = renderInvite(ctx);
    if (route.page === 'invite-calendar') mountInviteCalendar(main, ctx, range => {
      const filters = {...route.pageParams, range};
      if (route.fromApp) {
        pendingNavigation = () => { if (route.page === 'invite-history') updatePageParams({range}); };
        back();
      } else {
        const parent = pageRoute('invite-history', null, filters);
        history.replaceState(parent, '', routeURL(parent));
        display(parent);
      }
    });
    if (previewParams.has('preview') && route.page !== 'invite-calendar') main.firstElementChild.insertAdjacentHTML('beforeend',
      '<button class="local-preview-link" data-action="page-preview">Local preview</button>');
  }
  else if (route.page === 'vip') {
    main.innerHTML = renderVip(ctx, retainedClaims);
    if (previewParams.has('preview')) main.querySelector('.vip-page').insertAdjacentHTML('beforeend',
      '<button class="local-preview-link" data-action="page-preview">Local preview</button>');
  }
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
    || route.pageParams.provider || (route.page !== 'inbox' && route.pageParams.category) || (isPersonalPage(route.page) ? accountTitle(route.page) : titles[route.page]);
  main.setAttribute('aria-label', title);
  headerEl.innerHTML = header(state);
  document.title = 'S Bet · ' + title;
  if (route.page === 'game-session') unmountSession = mountGameSession(main, ctx, route.pageParams);
}
function authStepChanged(step, intent) {
  if (traversing || route.type !== 'login') return;
  if (intent === 'back') { back(); return; }
  if (intent === 'exit') { close(route.loginDepth); return; }
  if (intent !== 'push') return;
  save();
  if (!route.authStep) {
    route = {...route, authStep:'password-login'};
    history.replaceState(route, '', routeURL(route));
  }
  commit({...route, key:++serial, depth:route.depth + 1, authStep:step});
}
function renderOverlay() {
  const {type, depth, params} = route;
  overlay.hidden = !type;
  base.inert = !!type;
  homeCarousel?.setPaused(Boolean(type || getSearch().query.trim()));
  headerEl.querySelector('[data-value="profile"]')?.setAttribute('aria-expanded', String(type === 'profile'));
  if (type === 'login' && authController && authRoot === route.authRoot) return;
  authController?.destroy();
  authController = authRoot = null;
  if (!type) { overlay.replaceChildren(); return; }
  if (type === 'login') {
    authRoot = route.authRoot;
    authController = mountAuth(overlay, {
      referralCode: previewParams.get('ref'), now: rewardNow,
      onAuthenticated: signInAccount,
      onComplete: () => {
        if (isAffiliatePage(params.destination)) { afterOverlayClose(() => navigate('affiliate')); return; }
        if (!isInvitePage(params.destination)) { close(); return; }
        afterOverlayClose(() => {
          const destination = inviteDestination(params.destination);
          navigate(inviteLanding());
          if (destination === 'invite-calendar') navigate('invite-history');
          if (destination !== inviteLanding()) navigate(destination);
        });
      },
      onPasswordReset: account => passwordChanged(playerState(account.scenario, account), 'login'),
      onClose: () => close(route.loginDepth - 1), onStep: authStepChanged,
    });
    return;
  }
  let html;
  if (type === 'kyc-picker') {
    const canPreview = params.photo && state.kyc.submission && main.querySelector('.kyc-approved');
    if (!canPreview && (!state.kyc.draft || !main.querySelector('.kyc-form'))) { queueMicrotask(back); return; }
    mountKycPicker(overlay, ctx, (field, value) => {
      main.querySelector('.kyc-form')?.dispatchEvent(new CustomEvent('kycchoice', {detail:{field, value}}));
      back();
    });
    return;
  }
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
    if (/^af[pf]?-/.test(type)) ({title,body} = affiliateOverlay(type,params,ctx));
    else if (type.startsWith('invite-')) ({title, body} = inviteOverlay(type, params, ctx));
    else if (type === 'vip-samples') { title = 'VIP Club samples'; body = renderVipSamples(ctx); }
    else if (type === 'reward-confirm') { title = 'Claim reward'; body = renderRewardClaim(ctx, params.id); }
    else if (type === 'win-samples') { title = 'Casino win samples'; body = renderWinSamples(); }
    else if (activity) ({title, body} = activity);
    else if (type === 'casino-filters') { title = 'Filters'; body = renderCasinoFilters(ctx); }
    else {
      title = accountTitle(type);
      body = renderAccount(type, params, ctx);
    }
    html = sheet(title, body, type, depth);
  }
  overlay.innerHTML = '<div class="backdrop" aria-hidden="true" data-action="close"></div>' + html;
  if (/^af[pf]?-/.test(type)) mountAffiliate(overlay,ctx);
  if (type === 'invite-qr') mountInviteQr(overlay, ctx);
}
function display(next, options = {}) {
  const old = route;
  if (isAffiliatePage(next.page)) {
    const member = state.af?.me;
    const allowed = next.page === 'affiliate' || (next.page === 'af-apply'
      ? ['None','Rejected'].includes(member?.status) && state.kyc.review === 'approved'
      : member?.status === 'Approved');
    if (!member || !allowed || (next.afOwner && next.afOwner !== member.id)) {
      next = {...next,page:member ? 'affiliate' : 'home',pageParams:{},afOwner:member?.id,
        type:null,depth:0,params:{},listView:undefined};
      history.replaceState(next,'',routeURL(next));
      options = {...options,redraw:true,view:{}};
    }
  }
  if (isInvitePage(next.page)) {
    const target = state.loggedIn ? inviteDestination(next.page) : 'home';
    if (target !== next.page) {
      next = {...next, page:target, pageParams:{}, listView:undefined};
      if (next.type?.startsWith('invite-')) next = {...next, type:null, depth:0, params:{}};
      history.replaceState(next, '', routeURL(next));
      options = {...options, redraw:true, view:{}};
    }
  }
  if (next.page === 'inbox' && !state.loggedIn && !next.type) {
    next = pageRoute('home', null);
    history.replaceState(next, '', routeURL(next));
  }
  if (old?.pageParams.fromInbox && old.page === 'account' && old.baseKey !== next.baseKey) discardDraft(state.kyc);
  const sameAuth = next.type === 'login' && authController && authRoot === next.authRoot;
  const baseChanged = old?.baseKey !== next.baseKey;
  if (old && baseChanged && (next.page === 'inbox' || isAffiliatePage(next.page))) scheduleRewards();
  const view = options.view || views.get(next.stepKey ?? next.baseKey) || next.listView || {};
  if (baseChanged) retainedClaims.clear();
  route = next;
  // A sample may have been changed in a sheet above this history entry.
  const url = new URL(location.href);
  url.searchParams.delete('kyc');
  if (!state.wageringDemo) url.searchParams.delete('wagering');
  if (url.searchParams.has('scenario')) {
    if (state.identity === state.accountPhone || ['custom','unverified','kyc-rejected'].includes(state.identity) || !previewScenario) url.searchParams.delete('scenario');
    else url.searchParams.set('scenario', state.scenario);
  }
  if (state.loggedIn) {
    url.searchParams.delete('auth');
    url.searchParams.delete('ref');
    previewParams.delete('ref');
  }
  if (url.href !== location.href) history.replaceState(route, '', url);
  sampleLaunch.hidden = !samplesEnabled || !isCatalog(next.page);
  if (!isCatalog(next.page) || (next.type && next.type !== 'win-samples')) jackpots.clear();
  jackpots.setPaused(next.type === 'win-samples');
  activeControl = null;
  if (baseChanged || options.redraw) {
    const animateFrom = next.page === 'vip' && !baseChanged && main.dataset.vipAccount === (state.ledgerAccount || state.scenario)
      ? main.querySelector('.vip-card')?.dataset : null;
    if (isCatalog(next.page) && baseChanged) {
      state.casino = {...(view.casino || initialCasino(next.pageParams.category, next.pageParams.provider))};
    }
    renderBase(view, baseChanged);
    if (!old && !matchMedia('(prefers-reduced-motion: reduce)').matches) main.querySelector('[data-enter]')?.classList.add('first-entry');
    main.scrollTop = view.top || 0;
    main.querySelectorAll('[data-scroll-key]').forEach(el => { el.scrollLeft = view.rail?.[el.dataset.scrollKey] || 0; });
    if (next.page === 'inbox') mountInbox(main, ctx, () => { headerEl.innerHTML = header(state); });
    if (next.page === 'casino') revealCasinoCategory(main);
    if (next.page === 'faq' && !next.pageParams.guideId) revealFaqTopic(main);
    if (next.page === 'vip') {
      main.dataset.vipAccount = state.ledgerAccount || state.scenario;
      mountVip(main, {animateFrom, onTierChange:vipTier => {
        if (route.page === 'vip') updatePageParams({vipTier, vipAccount:state.ledgerAccount || state.scenario}, {render:false});
      }});
    }
  }
  dockEl.innerHTML = dock(next.tab, next.type);
  renderOverlay();
  if (reviewing) {
    // Only the prototype background is inert. Leave the reader accessible by Tab.
    overlay.querySelectorAll('[aria-modal]').forEach(dialog => dialog.removeAttribute('aria-modal'));
  }
  if (previewParams.has('readmode')) {
    // Regular taps use routeURL. Preserve the mode on native open-in-new-tab, too.
    for (const link of document.querySelectorAll('#app a[href^="?"]')) {
      const target = new URL(link.href);
      if (!target.searchParams.has('readmode')) {
        target.searchParams.set('readmode', previewParams.get('readmode'));
        link.setAttribute('href', target.search + target.hash);
      }
    }
  }
  nav.reset(baseChanged || options.redraw ? !!view.compact : nav.compact);
  if (sameAuth) {
    if (options.restoreAuthStep) authController.restoreStep(next.authStep || 'password-login');
  } else if (next.type) {
    const panel = options.panel || views.get(next.key) || {};
    overlay.classList.toggle('layer-enter', !old?.type);
    const scroller = panelScroller();
    if (scroller) scroller.scrollTop = panel.panelTop ?? (scroller.matches('.support-thread') ? scroller.scrollHeight : 0);
    setFocus((panel.focus && overlay.querySelector(panel.focus)) || overlay.querySelector('[role=dialog]'));
  } else if (old) setFocus((view.focus && base.querySelector(view.focus)) || main);
  if (!baseChanged && !next.type && old?.personalStep !== next.personalStep) {
    main.querySelector('.personal-page')?.dispatchEvent(new CustomEvent('personalstep', {detail:next.personalStep}));
    if (next.page === 'account') {
      main.scrollTop = view.top || 0;
      nav.reset(!!view.compact);
    }
  }
  if (!baseChanged && next.page === 'records' && !next.type && old?.type) {
    main.querySelector('.personal-page')?.dispatchEvent(new Event('personalrefresh'));
  }
}
function pageRoute(page, tab, pageParams = {}) {
  const key = ++serial;
  return {visit, key, ...(isAffiliatePage(page) && {afOwner:state.af?.me.id}), baseKey: key, page, tab, pageParams, type: null, depth: 0, params: {}};
}
function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function providerSlug(name) {
  return duelProviders.find(item => item.name === name)?.slug || slug(name);
}
function routeURL(next) {
  const url = new URL(location.href);
  url.searchParams.delete('register');
  if (authHash.test(url.hash)) url.hash = '';
  if (next.type === 'login' && !state.loggedIn) url.searchParams.set('auth', 'login');
  else url.searchParams.delete('auth');
  if (next.type === 'support') url.searchParams.set('support', '1');
  else url.searchParams.delete('support');
  if (url.searchParams.has('promos')) {
    url.searchParams.delete('view');
    url.searchParams.delete('game');
  }
  for (const key of ['casino', 'category', 'provider', 'sports', 'promos', 'tasks', 'rewards', 'inbox', 'vip', 'faq', 'faqPage', 'policy', 'personal', 'invite', 'affiliate', 'afId', 'afTab']) url.searchParams.delete(key);
  const {category, provider, promoId, id} = next.pageParams;
  if (isAffiliatePage(next.page)) {
    url.searchParams.set('affiliate',afPages[next.page]);
    if (id) url.searchParams.set('afId',id);
    if (next.pageParams.tab) url.searchParams.set('afTab',next.pageParams.tab);
  }
  else if (next.type === 'login' && next.params.destination === 'affiliate') url.searchParams.set('affiliate','overview');
  else if (isInvitePage(next.page)) url.searchParams.set('invite', invitePages[next.page]);
  else if (next.type === 'login' && isInvitePage(next.params.destination)) url.searchParams.set('invite', invitePages[next.params.destination]);
  else if (isPersonalPage(next.page)) {
    url.searchParams.set('personal', personalPages[next.page]);
  } else if (isPolicyPage(next.page)) url.searchParams.set('policy', policySlugs[next.page]);
  else if (next.page === 'inbox') url.searchParams.set('inbox', (category || 'All').toLowerCase());
  else if (next.page === 'vip') url.searchParams.set('vip', 'club');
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
  if ((next.pageParams.promoId || isAccountPage(next.page) || next.page === 'faq' || isPolicyPage(next.page)) && !next.type) next.fromApp = true;
  history.pushState(next, '', routeURL(next));
  display(next, options);
}
function open(type, params = {}) {
  if (traversing) return;
  if (type === 'register' || (type === 'profile' && !state.loggedIn)) type = 'login';
  if (type === 'login' && (state.loggedIn || route.type === 'login')) return;
  if (isPersonalPage(type)) {
    if (route.type === 'profile') {
      afterOverlayClose(() => open(type, params));
      return;
    }
    if (route.page === type && !route.personalStep && !route.type && !Object.keys(params).length) return;
    save();
    commit(pageRoute(type, null, params));
    return;
  }
  save();
  const next = {...route, key: ++serial, type, depth: route.depth + 1, params: {...params}};
  if (type === 'login') Object.assign(next, {authRoot:next.key, loginDepth:next.depth});
  if (type === 'support' && route.type !== 'support') next.supportOriginDepth = route.depth;
  commit(next);
}
function openPersonalStep(step) {
  const nextKycStep = route.personalStep === 'kyc-documents' && step === 'kyc-information';
  if (traversing || route.type || (route.personalStep && !nextKycStep)) return;
  save();
  // Account steps reuse one mounted page but have independent scroll positions.
  const key = ++serial;
  commit({...route, key, stepKey:key, personalStep:step});
}
function back(entries = 1) {
  if (traversing) return;
  const {promoId, id} = route.pageParams;
  if (isAffiliatePage(route.page) && route.page !== 'affiliate' && !route.type && !route.fromApp) {
    const fallback = {'af-member':'af-members','af-review':'af-agents','af-agent':'af-agents','af-statement':'af-commission'};
    const parent = pageRoute(fallback[route.page] || 'affiliate', null);
    history.replaceState(parent, '', routeURL(parent));
    display(parent);
    return;
  }
  if (isInvitePage(route.page) && route.page !== inviteLanding() && !route.type && !route.fromApp) {
    const parent = pageRoute(route.page === 'invite-calendar' ? 'invite-history' : inviteLanding(), null);
    history.replaceState(parent, '', routeURL(parent));
    display(parent);
    return;
  }
  if (route.page === 'faq' && route.pageParams.guideId && !route.type && !route.fromApp) {
    const list = pageRoute('faq', null, resolveFaq('all'));
    history.replaceState(list, '', routeURL(list));
    display(list);
    return;
  }
  if ((route.page === 'faq' || isAccountPage(route.page) || isPolicyPage(route.page)) && !route.type && !route.fromApp) {
    const fromWagering = route.page === 'wagering' && state.loggedIn;
    const home = pageRoute('home', null);
    history.replaceState(home, '', routeURL(home));
    display(home);
    if (fromWagering) open('wallet', {kind:'Withdrawal'});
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
    save(); traversing = true; history.go(-entries);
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
function afGo(page,params = {}) {
  if (traversing) return;
  if (route.type) return afterOverlayClose(() => afGo(page,params));
  if (!state.loggedIn) return open('login',{destination:'affiliate'});
  if (page === 'affiliate' && route.page === page) return;
  save();
  commit(pageRoute(page,null,params));
}
function afSecurity(step) {
  if (route.type) return afterOverlayClose(() => afSecurity(step));
  save();
  const next = pageRoute('account',null,{accountTab:'Security',fromAffiliate:true});
  if (step === 'wallet' || ['basic','rejected'].includes(state.kyc.review)) next.personalStep = step;
  commit(next);
}
function navigate(page, options = {}) {
  if (!(page in pageNames) || traversing) return;
  if (route.type) { afterOverlayClose(() => navigate(page, options)); return; }
  if (isAffiliatePage(page)) return afGo(page);
  if (isInvitePage(page)) {
    if (!state.loggedIn) { open('login', {destination:page}); return; }
    page = inviteDestination(page);
  }
  save();
  const business = ['home','casino','sports','promos'].includes(page);
  const tab = Object.hasOwn(options, 'tab') ? options.tab : (isAccountPage(page) || isPolicyPage(page)) ? null : business ? (page === 'home' ? null : page) : route.tab;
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
    if (page === 'casino' && state.casino.category === options.casino?.category) return;
    if (page === 'faq' && !route.pageParams.guideId) return;
    if (page === 'sports' || page === 'promos') return;
  }
  const params = page === 'casino' ? {category:view.casino?.category || 'Slots'} : page === 'invite-calendar' ? route.pageParams : {};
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
function openInboxAction(id) {
  if (route.page !== 'inbox' || route.type || traversing || !state.loggedIn) return;
  const action = state.inbox.find(item => item.id === id)?.action;
  if (!action) return;
  const {page, params} = action;
  if (page === 'support' || page === 'records') return open(page, params);
  if (page === 'promo-detail') return openPromoPage(page, params.promoId);
  save();
  if (page === 'account') {
    const next = pageRoute('account', null, {accountTab:'Security', fromInbox:true});
    commit({...next, personalStep:'kyc-documents'});
  } else commit(pageRoute(page, null, params));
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
  const now = rewardNow();
  syncRewards(state, now);
  syncAffiliate(state,vipPreviewNow() == null ? now : undefined);
  const localDay = new Date(now + 28800000);
  const nextSettlement = Date.UTC(localDay.getUTCFullYear(),localDay.getUTCMonth() + (localDay.getUTCDate() === 1 && localDay.getUTCHours() < 12 ? 0 : 1),1,4);
  nextChangeAt = Math.min(state.loggedIn ? nextSettlement : Infinity,state.rewardView.nextChangeAt ?? Infinity, syncInbox(state, now));
  if (state.loggedIn && Number.isFinite(nextChangeAt) && vipPreviewNow() == null) {
    rewardTimer = setTimeout(refresh, Math.max(1, nextChangeAt - rewardNow() + 1));
  }
}
function updateOverlay(patch, options = {}) {
  if (!route.type && isPersonalPage(route.page)) {
    updatePageParams(patch, options);
    return;
  }
  const panel = capturePanel();
  route = {...route, params:{...route.params, ...patch}};
  history.replaceState(route, '', location.href);
  if (options.render !== false) display(route, {panel});
}
function updatePageParams(patch, options = {}) {
  route = {...route, pageParams:{...route.pageParams, ...patch}};
  history.replaceState(route, '', (isAffiliatePage(route.page) || isRewardPage(route.page) || route.page === 'faq' || route.page === 'inbox') ? routeURL(route) : location.href);
  if (options.render !== false) refresh();
}
function updateLocal(patch) {
  Object.assign(state, patch);
  if (state.loggedIn && (patch.favorites || patch.historyIds)) {
    const {favorites, historyIds} = state;
    try { sessionStorage.setItem(gameLibraryKey(state), JSON.stringify({favorites, historyIds})); }
    catch { /* In-memory changes remain available until reload. */ }
  }
  refresh();
}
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
function changePlayer(player) {
  retainedClaims.clear();
  discardDraft(state.kyc);
  releasePhotos(state.kyc.submission?.photos);
  Object.assign(state, player);
  activateVipClock(state.scenario);
  rememberScenario(state.identity);
  state.accountRevision++;
  refresh();
}
function selectScenario(id) { changePlayer(playerState(id)); }
function signInAccount(account) {
  if (state.identity === account.phone) {
    state.passwordsSet.login = account.hasPassword;
    return;
  }
  changePlayer(playerState(account.scenario, account));
}
function toggleFavorite(id) {
  if (!getGame(id)) return;
  if (!state.loggedIn) { open('login'); return; }
  const had = state.favorites.includes(id);
  const favorites = had ? state.favorites.filter(item => item !== id) : [id, ...state.favorites];
  updateLocal({favorites});
  document.querySelector('#announce').textContent = had ? 'Removed from favorites' : 'Added to favorites';
}

function finishNavigation() {
  if (!pendingNavigation || route.type) return;
  const follow = pendingNavigation;
  pendingNavigation = null;
  follow();
}
window.addEventListener('popstate', event => {
  if (event.state?.visit !== visit) {
    traversing = false;
    const destination = entryRoute(new URLSearchParams(location.search));
    history.replaceState(destination, '', location.href);
    display(destination);
    finishNavigation();
    return;
  }
  save();
  traversing = false;
  let next = event.state;
  // A completed login can still be reached via the browser's Forward button.
  if (next.type === 'login' && state.loggedIn && next.authRoot !== authRoot) {
    next = {...next, type:null, depth:0, params:{}};
    history.replaceState(next, '', routeURL(next));
  }
  display(next, {restoreAuthStep:next.authStep !== route.authStep});
  finishNavigation();
});
function openHelpButton() {
  return overlay.querySelector('.menu-xp-help[aria-expanded="true"]');
}
function setOverlayHelp(button, expanded) {
  button.setAttribute('aria-expanded', String(expanded));
  const hint = document.getElementById(button.getAttribute('aria-controls'));
  hint.hidden = !expanded;
  if (!expanded) return;
  hint.classList.remove('opens-below');
  const anchor = button.querySelector('svg').getBoundingClientRect();
  const bounds = hint.getBoundingClientRect();
  hint.style.setProperty('--help-offset', (anchor.left + anchor.width / 2 - bounds.left) + 'px');
  if (bounds.top < button.closest('.side-content').getBoundingClientRect().top)
    hint.classList.add('opens-below');
}

appEvents.addEventListener('click', event => {
  const el = event.target.closest('[data-action]');
  const help = openHelpButton();
  if (help && el !== help && !event.target.closest('.overlay-hint')) setOverlayHelp(help, false);
  if (!el || el.disabled || (route.type && !overlay.contains(el))) return;
  if (el.matches('a[href]') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
  event.preventDefault();
  if (el.matches('button,a,select')) activeControl = el;
  const {action, value = ''} = el.dataset;
  switch (action) {
    case 'invite-scenario':
    case 'invite-upgrade':
    case 'invite-restore':
      if (route.type !== 'preview') break;
      if (action === 'invite-scenario' && inviteScenarios.some(s => s.id === value)) selectScenario(value);
      else if (action === 'invite-upgrade') approveInviteAffiliate(state);
      else if (action === 'invite-restore') restoreInviteMember(state);
      scheduleRewards();
      afterOverlayClose(() => {
        if (route.page !== inviteLanding()) navigate(inviteLanding());
        else { refresh(); main.scrollTop = 0; nav.reset(false); }
      });
      break;
    case 'vip-sample-view':
      if (route.type === 'vip-samples') afterOverlayClose(() => {
        if (route.page !== 'vip') navigate('vip');
        else {
          main.scrollTop = 0;
          nav.reset(false);
          setFocus(main);
        }
      });
      break;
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
    case 'inbox-action': openInboxAction(value); break;
    case 'menu-faq': navigate('faq', {reset:true, tab:null}); break;
    case 'faq-more': updatePageParams({listPage:Number(value)}); break;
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
      showToast(message);
      scheduleRewards();
      headerEl.innerHTML = header(state);
      break;
    }
    case 'reward-confirm':
    case 'reward-claim': {
      const confirming = action === 'reward-confirm';
      if (confirming && (route.type !== 'reward-confirm' || route.params.id !== value)) break;
      syncRewards(state);
      const pending = state.rewardView.records.find(item => item.id === value && item.status === 'pending');
      if (!pending) { refresh(); break; }
      if (!confirming && ['VIP','Referral'].includes(pending.sourceType) && pending.multiplier > 0) {
        open('reward-confirm', {id:value});
        break;
      }
      el.disabled = true;
      if (!claimReward(state, value)) { refresh(); break; }
      if (route.page === 'vip' || route.page === 'rewards') {
        retainedClaims.set(value, pending);
      }
      refresh();
      if (pending.sourceType === 'Referral' && (confirming || route.type === 'invite-detail')) close();
      else if (confirming) back();
      showToast(`${pending.sourceName} claimed. ₱${pending.amount.toLocaleString('en-PH')} added to your wallet.`);
      break;
    }
    case 'promo-detail': openPromoPage('promo-detail', value); break;
    case 'promo-games': openPromoPage('promo-games', value); break;
    case 'promo-featured': openPromoPage('game', value); break;
    case 'promo-claim':
      claimFreeSpins(new Date(), state);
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
    case 'my-bet-type':
      if (['Casino','Sports'].includes(value)) {
        updatePageParams({betType:value});
        setFocus(main.querySelector('.bet-type summary'));
      }
      break;
    case 'my-bet-status':
      if (['Active','Settled'].includes(value)) updatePageParams({betStatus:value});
      break;
    case 'my-bet-game': openGame(value); break;
    case 'my-bet-details': open('my-bet-details', {id:value}); break;
    case 'my-bet-parlay': {
      const expanded = el.getAttribute('aria-expanded') !== 'true';
      el.setAttribute('aria-expanded', String(expanded));
      document.getElementById(el.getAttribute('aria-controls')).inert = !expanded;
      break;
    }
    case 'copy-bet-id': copyBetId(value); break;
    case 'open': open(value); break;
    case 'back': back(); break;
    case 'close': close(route.type === 'support' ? route.supportOriginDepth : 0); break;
    case 'menu-xp-help':
      setOverlayHelp(el, el.getAttribute('aria-expanded') !== 'true');
      break;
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
    case 'menu-category': navigate('casino', {reset:true, casino:initialCasino(value)}); break;
    default:
      if (/^af[pf]?-/.test(action)) { affiliateAction(action,value,ctx,el); break; }
      if (action.startsWith('invite-')) { inviteAction(action, value, ctx, el); break; }
      if (route.type === 'vip-samples' && vipSampleAction(action, value, ctx)) break;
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
for (const event of ['input','change']) appEvents.addEventListener(event, e => {
  activeControl = e.target;
  if (e.target.id === 'vip-sample-account') {
    if (event === 'change' && route.type === 'vip-samples' && vipScenarios.some(item => item.id === e.target.value)) selectScenario(e.target.value);
    return;
  }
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
appEvents.addEventListener('pointerdown',()=>{keyboardMode=false;activeControl=null;},true);
appEvents.addEventListener('focusin',e=>{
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
appEvents.addEventListener('keydown',e=>{
  if(e.key==='Tab')keyboardMode=true;
  if(e.key==='Enter' && e.target.id==='game-query'){e.preventDefault();e.target.blur();return;}
  if(e.key==='Escape' && !route.type && route.page==='game-session' && route.pageParams.fullscreen && !document.fullscreenElement){e.preventDefault();back();return;}
  if(e.key==='Escape'&&route.type){
    e.preventDefault();
    if (authController) { authController.back(); return; }
    const help = openHelpButton();
    if (help) { setOverlayHelp(help, false); setFocus(help); }
    else back();
    return;
  }
  if(e.key!=='Tab'||!route.type||reviewing)return;
  const targets=[...overlay.querySelectorAll('a[href],button:not(:disabled),input,select,textarea,summary,[tabindex="0"]')].filter(el=>el.getClientRects().length);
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
  if (params.has('affiliate') && state.loggedIn) {
    const page = Object.keys(afPages).find(key => afPages[key] === params.get('affiliate')) || 'affiliate';
    const prior = history.state?.page === page && history.state.afOwner === state.af.me.id ? history.state : null;
    const next = pageRoute(page,null,prior?.pageParams || {id:params.get('afId'),tab:params.get('afTab') || undefined});
    next.listView = prior?.listView;
    next.fromApp = prior?.fromApp;
    return next;
  }
  if (params.has('invite') && state.loggedIn) {
    const page = inviteDestination(Object.keys(invitePages).find(key => invitePages[key] === params.get('invite')));
    const prior = history.state?.page === page ? history.state : null;
    const next = pageRoute(page, null, prior?.pageParams);
    next.fromApp = prior?.fromApp;
    next.listView = prior?.listView;
    return next;
  }
  if (params.has('inbox') && state.loggedIn) {
    const category = inboxCategory(params.get('inbox'));
    const next = pageRoute('inbox', null, {category});
    const prior = history.state;
    if (prior?.page === 'inbox' && (prior.pageParams.category || 'All') === category) {
      next.pageParams.expanded = prior.pageParams.expanded;
      next.fromApp = prior.fromApp;
      next.listView = prior.listView;
    }
    return next;
  }
  const personal = Object.keys(personalPages).find(page => personalPages[page] === params.get('personal'));
  if (personal) return pageRoute(personal, null);
  if (params.has('vip')) {
    const prior = history.state;
    const next = pageRoute('vip', null, prior?.page === 'vip' ? prior.pageParams : {});
    next.fromApp = prior?.page === 'vip' && prior.fromApp === true;
    return next;
  }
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
if (!wageringPreview) rememberScenario(state.identity);
scheduleRewards();
window.addEventListener('storage', event => {
  if (!event.key || event.key === affiliateKey || event.key === inboxKey(state) || event.key.startsWith(rewardAccountPrefix(state))
    || event.key.startsWith('sbet:invite:member:')
    || (event.key.includes(':event:') && state.loggedIn && inviteMembers(inviteCode(state))
      .some(member => event.key.startsWith(rewardAccountPrefix({ledgerAccount:member.memberId}))))
    || event.key === vipClockPrefix + state.scenario) refresh();
});
function resumeRewards() {
  if (document.visibilityState === 'visible' && rewardNow() >= nextChangeAt) refresh();
}
document.addEventListener('visibilitychange', resumeRewards);
window.addEventListener('pageshow', resumeRewards);
const initial = entryRoute(previewParams);
history.replaceState(initial, '', previewParams.has('support') || loginRequested ? routeURL(initial) : location.href);
base.hidden = false;
subscribeCasinoWins(bet => {
  if (document.hidden || route.type) return;
  showCardWin(main,bet);
  if (bet.bigWin && isCatalog(route.page)) jackpots.enqueue(bet);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) jackpots.clear(); });
window.addEventListener('pagehide', () => {
  jackpots.clear();
  if (!route.type && (isPolicyPage(route.page) || isAffiliatePage(route.page) || isInvitePage(route.page) || route.page === 'inbox')) save();
});
display(initial);
startCasinoFeed();
if (previewParams.has('affiliate') && !state.loggedIn) open('login',{destination:'affiliate'});
else if (previewParams.has('invite') && !state.loggedIn) {
  const destination = Object.keys(invitePages).find(page => invitePages[page] === previewParams.get('invite')) || 'invite';
  history.replaceState(initial, '', routeURL(initial));
  open('login', {destination});
}
else if (loginRequested && !state.loggedIn) open('login');
else if (previewParams.has('support')) open('support');
else if (previewParams.has('preview') && previewParams.get('preview') !== 'link') open('preview');
else if (wageringPreview && initial.page === 'home') open('wallet', {kind:'Withdrawal'});

if (startupWait) {
  const screen = document.getElementById('brand-loading');
  screen.classList.add('is-leaving');
  await Promise.allSettled(screen.getAnimations().map(animation => animation.finished));
  screen.hidden = true;
  screen.replaceChildren();
}
