import {backButton} from './back-button.js';
import { oseaUrl } from './catalog.js';
import { gameCard, gameRail } from './game-rail.js';
import { renderPromosList, renderPromotion, renderPromoGames } from './promos.js';
import { getFaqGuide, renderFaqGuide, renderFaqList } from './faq.js';
import { casinoScope, renderCasino, renderCasinoDirectory, searchCollection } from './casino-discovery.js';
import { renderBannerCarousel } from './banner-carousel.js';
import { renderPolicy } from './policies.js';


const homeBanners = [
  { title: 'Browse Slots', file: 'double-trouble.webp', action: 'page-browse', cta: 'View games' },
  { title: 'Sports', file: 'football.webp', action: 'page-section', value: 'sports', cta: 'View sports' },
  { title: 'Promos', file: 'crown-chase.webp', action: 'page-section', value: 'promos', cta: 'View promos' },
].map(({file, ...slide}) => ({
  ...slide, image: `assets/banners/${file}`, width: 840, height: 441,
  thumbnail: `assets/banners/thumb/${file}`, thumbnailWidth: 440
}));
const sportsCategories = ['Basketball', 'Football', 'Volleyball', 'Tennis', 'Badminton', 'Boxing'].map(name => ({
  id: name.toLowerCase(), name, cover: `assets/sports/${name.toLowerCase()}.webp`, width: 360, height: 480,
  thumbnail: `assets/sports/thumb/${name.toLowerCase()}.webp`, thumbnailWidth: 144
}));

function searchTrigger(ctx, scope) {
  const isProviderIndex = ctx.state.page === 'casino-directory' && ctx.state.casino.category === 'Providers' && !ctx.state.casino.directoryProvider;
  const label = isProviderIndex ? 'Search providers' : scope === 'all' ? 'Search casino games' : `Search ${scope} games`;
  const placeholder = isProviderIndex || ctx.state.page === 'home' ? label : 'Search games';
  return `<div class="lobby-query" role="search">${ctx.icon('search', 20)}
    <input id="game-query" type="search" aria-label="${label}" placeholder="${placeholder}" autocomplete="off" enterkeyhint="search" maxlength="100">
    <button type="button" data-action="clear-query" aria-label="Clear search" hidden>${ctx.icon('x', 18)}</button>
  </div><div id="query-panel" class="detail-content" hidden></div>`;
}

function protectionLinks(ctx) {
  return `<footer class="lobby-footer" aria-label="Help and player protection">
    <div class="social-row" role="group" aria-label="Social channels">
      ${['Facebook', 'Instagram', 'Telegram', 'X', 'Viber'].map(name => `<button type="button" class="social-icon" data-action="page-social" data-value="${name}" aria-label="${name}">${ctx.icon(name === 'X' ? 'brand-x' : name.toLowerCase(), 22)}</button>`).join('')}
    </div>
    <p class="social-status" role="status"></p>
    <div class="protection-strip">
      <a href="${oseaUrl}" target="_blank" rel="noopener noreferrer" aria-label="PAGCOR self-exclusion portal">PAGCOR</a>
      <span class="age-mark">21+</span>
      <span>NPGH<small>National Problem<br>Gambling Helpline</small></span>
    </div>
    <p class="footer-notice">S Bet is a Registered Trademark, Brand and Business Name Owned by S Entertainment Inc. Regulated &amp; Licensed by the Philippine Amusement and Gaming Corporation (PAGCOR). Copyright © 2026 S Bet ALL RIGHTS RESERVED</p>
    ${typeof location !== 'undefined' && new URLSearchParams(location.search).has('preview') ? '<button type="button" data-action="page-preview" class="local-preview-link">Local preview</button>' : ''}
  </footer>`;
}

function homePage(ctx) {
  const { state } = ctx;
  const recent = searchCollection(state, 'Recently Played');
  const recentTitle = recent.length ? 'Recently Played' : 'Featured Slots';
  const featured = recent.length ? recent : searchCollection(state, 'Featured Slots');
  const recommendations = searchCollection(state, 'Recommended for You');
  return `<div class="wrap lobby-page home-page">
    ${searchTrigger(ctx, 'all')}
    <div class="browse-content">
    ${renderBannerCarousel(homeBanners, ctx.icon)}
    ${gameRail(ctx, {id: 'home-games', title: recentTitle, viewAll: recentTitle, items: featured, eager: true})}
    ${gameRail(ctx, {id: 'recommended-games', title: 'Recommended for You', viewAll: 'Recommended for You', items: recommendations})}
    ${gameRail(ctx, {id: 'popular-sports', title: 'Popular Sports Events', viewAll: 'Popular Sports Events', items: sportsCategories, previewOnly: true})}
    ${protectionLinks(ctx)}</div>
  </div>`;
}

function responsiblePage(ctx) {
  const content = `<h2>Play within your limits</h2><p>Take regular breaks and set a budget before playing. Gaming is for adults aged 21 and over.</p>
      <button type="button" class="public-action" data-action="page-limits">Betting Limits ${ctx.icon('chevron-right', 16)}</button>
      <h2>Self-exclusion</h2><p>PAGCOR handles exclusion applications through its Online Self-Exclusion Application portal.</p>
      <a class="public-action" href="${oseaUrl}" target="_blank" rel="noopener noreferrer">Open official OSEA portal ${ctx.icon('external', 16)}</a>
      <h2>Help &amp; Support</h2><button type="button" class="public-action" data-action="page-support">Open support ${ctx.icon('chevron-right', 16)}</button>`;
  return `<article class="wrap lobby-page public-page">${backButton(ctx.icon, {action:'page-back'})}
    <h1>Responsible Gaming</h1><div class="public-copy">${content}</div></article>`;
}

export function renderPage(ctx) {
  const page = ctx.state.page;
  if (page === 'casino' || page === 'casino-directory') {
    const render = page === 'casino' ? renderCasino : renderCasinoDirectory;
    return render(ctx, searchTrigger(ctx, casinoScope(ctx.state.casino)), protectionLinks(ctx));
  }
  if (page === 'sports-collection') {
    return `<article class="wrap lobby-page sports-collection">
      <header class="sports-collection-head">${backButton(ctx.icon)}<h1>Popular Sports Events</h1></header>
      <div class="game-grid">${sportsCategories.map(item => gameCard(item,{previewOnly:true,eager:true})).join('')}</div>
      ${protectionLinks(ctx)}</article>`;
  }
  if (page === 'sports') return `<div class="wrap lobby-page secondary-page"><h1>Sports</h1>
    <div class="status-strip">${ctx.icon('clock', 18)}<span>Sports is coming soon</span></div>
    ${protectionLinks(ctx)}</div>`;
  if (page === 'promos') return renderPromosList(ctx, protectionLinks(ctx));
  if (page === 'faq') {
    const guide = getFaqGuide(ctx.pageParams.guideId);
    return guide ? renderFaqGuide(ctx, guide, protectionLinks(ctx)) : renderFaqList(ctx, protectionLinks(ctx));
  }
  if (page === 'promo-detail') return renderPromotion(ctx, ctx.pageParams.promoId);
  if (page === 'promo-games') return renderPromoGames(ctx, ctx.pageParams.promoId);
  if (page === 'terms' || page === 'privacy') return renderPolicy(ctx, page);
  if (page === 'responsible') return responsiblePage(ctx);
  return homePage(ctx);
}

export function searchResults(ctx, params) {
  const list = searchCollection(ctx.state, 'all', params.query || '');
  if (!list.length) return `<div class="query-empty" role="status"><span>${ctx.icon('search', 40)}</span><strong>No results found</strong><button type="button" class="plain-action" data-action="clear-query">Clear search</button></div>`;
  return `<div class="search-count" role="status">${list.length} ${list.length === 1 ? 'game' : 'games'}</div>
    <div class="game-grid search-result-list">${list.map((game, index) => gameCard(game, {eager: index < 6, search: true})).join('')}</div>`;
}

export function pageAction(action, value, ctx, el) {
  switch (action) {
    case 'page-browse': ctx.browseSlots(); break;
    case 'page-section': ctx.navigate(value); break;
    case 'page-game': ctx.openGame(value); break;
    case 'page-public': ctx.navigate(value); break;
    case 'page-social':
      el.closest('footer').querySelector('.social-status').textContent = value + ' is not connected in this preview.';
      break;
    case 'page-support': ctx.open('support'); break;
    case 'page-limits': ctx.open(ctx.state.loggedIn ? 'limits' : 'login'); break;
    case 'page-preview': ctx.open('preview'); break;
    case 'page-back': ctx.back(); break;
    case 'page-collection': ctx.openCollection(value); break;
    default: return false;
  }
  return true;
}
