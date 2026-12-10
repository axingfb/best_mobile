import {renderCasinoActivity} from './casino-activity.js';
import {backButton} from './back-button.js';
import {enabledGames, getProvider, recommendedIds} from './catalog.js';
import {providerShelf, providerIndex} from './provider-tiles.js';
import {gameCard, gameRail} from './game-rail.js';
import {renderLatestWins} from './casino-wins.js';
import {duelDirectoryOrder} from './duel-directory-games.js';
import {escapeText as esc} from './html.js';

const batch = 28;
const sorts = ['Most Popular', 'Newest', 'Recommended'];
const shelves = ['Slots', 'Live Casino', 'Game Shows', 'Popular', 'Providers', 'S Bet Picks', 'New Releases'];
const editorialRanks = new Map(recommendedIds.map((id, index) => [id, index]));
const directoryRanks = new Map([...duelDirectoryOrder].map(([scope, ids]) => [
  scope, new Map(ids.map((id, index) => [id, index]))
]));
const directoryCategories = ['Providers', 'S Bet Picks'];

function defaultFilters(category) {
  const defaults = {'New Releases':'Newest', 'Recently Played':'Most Recent', 'Recommended for You':'Recommended', 'S Bet Picks':'Recommended'};
  return {sort: defaults[category] || 'Most Popular', provider: 'all', favoritesOnly: false};
}
export function initialCasino(category = 'Slots', directoryProvider = null) {
  return {category, directoryProvider, ...defaultFilters(category), limit: batch, searchLimit: batch};
}
export function casinoScope({category, directoryProvider}) {
  if (directoryProvider) return directoryProvider;
  return category === 'Lobby' || category === 'Providers' ? 'all' : category;
}
export function categoryTabs(state) {
  const enabled = state.categories;
  return [
    'Lobby', ...['Slots', 'Live Casino'].filter(category => enabled.includes(category)),
    ...(enabled.includes('Live Casino') ? ['Game Shows'] : []),
    'Popular', 'New Releases',
    ...['Table Games', 'Fishing', 'Originals'].filter(category => enabled.includes(category)),
  ];
}
function sorted(list, sort, scope) {
  if (sort === 'Most Recent') return list;
  const ordered = [...list];
  if (sort === 'A-Z') return ordered.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (sort === 'Newest') return ordered.sort((a, b) => b.releaseOrder - a.releaseOrder);
  if (sort === 'Recommended') return ordered.sort((a, b) =>
    (editorialRanks.get(a.id) ?? recommendedIds.length) - (editorialRanks.get(b.id) ?? recommendedIds.length) ||
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const ranks = directoryRanks.get(scope);
  if (!ranks) return ordered.sort((a, b) => a.popularRank - b.popularRank);
  return ordered.sort((a, b) => (ranks.get(a.id) ?? ranks.size) - (ranks.get(b.id) ?? ranks.size) ||
    a.popularRank - b.popularRank);
}
function collection(state, scope) {
  const games = enabledGames(state);
  switch (scope) {
    case 'all': case 'Lobby': case 'Providers': return games;
    case 'Game Shows': return games.filter(game => game.gameShow);
    case 'Featured Slots': return games.filter(game => game.category === 'Slots');
    case 'Recommended for You':
    case 'S Bet Picks': return sorted(games.filter(game => editorialRanks.has(game.id)), 'Recommended');
    case 'Recently Played': {
      if (!state.loggedIn) return [];
      const byId = new Map(games.map(game => [game.id, game]));
      return [...new Set(state.historyIds)].map(id => byId.get(id)).filter(Boolean);
    }
    case 'New Releases': return sorted(games, 'Newest').slice(0, 24);
    case 'Popular': return sorted(games, 'Most Popular').slice(0, 24);
    default: return games.filter(game => game.category === scope || game.provider === scope);
  }
}
function matches(game, query) {
  const key = query.trim().toLowerCase();
  const provider = game.provider === 'Evolution' ? 'Evolution Gaming' : game.provider;
  return game.name.toLowerCase().includes(key) || provider.toLowerCase().includes(key);
}
export function searchCollection(state, scope, query = '') {
  return collection(state, scope).filter(game => matches(game, query));
}
function casinoList(state, scope, query = '') {
  const {provider, favoritesOnly, sort} = state.casino;
  const eligible = searchCollection(state, scope, query).filter(game =>
    (provider === 'all' || provider === game.provider) &&
    (!favoritesOnly || !state.loggedIn || state.favorites.includes(game.id)));
  return sorted(eligible, sort, scope);
}
function providersFor(games) {
  return [...new Set(games.map(game => game.provider))];
}
function selectedFilters({sort, provider, favoritesOnly}) {
  return {sort, provider, favoritesOnly};
}
function changed(a, b) {
  return a.provider !== b.provider || a.sort !== b.sort || a.favoritesOnly !== b.favoritesOnly;
}
function categoryStrip(state) {
  const current = state.casino.category;
  const tabs = categoryTabs(state);
  if (!tabs.includes(current) && directoryCategories.includes(current)) tabs.push(current);
  return `<nav class="category-strip discovery-tabs" aria-label="Casino categories" data-scroll-key="categories">${tabs.map(name =>
    `<button type="button" data-action="casino-category" data-value="${esc(name)}" class="category-tab" aria-pressed="${name === current}">${esc(name)}</button>`
  ).join('')}</nav>`;
}
export function revealCasinoCategory(main) {
  const strip = main.querySelector('.discovery-tabs');
  const selected = strip?.querySelector('[aria-pressed=true]');
  if (!selected) return;
  const outer = strip.getBoundingClientRect();
  const inner = selected.getBoundingClientRect();
  if (inner.left < outer.left || inner.right > outer.right) {
    strip.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
  }
}
function lobby(ctx) {
  const state = ctx.state;
  const groups = shelves.map(category => {
    if (category === 'Providers') return providerShelf(ctx);
    const items = collection(state, category);
    if (!items.length) return '';
    const order = category === 'S Bet Picks' ? 'Recommended' : defaultFilters(category).sort;
    return gameRail(ctx, {
      id: 'shelf-' + category.toLowerCase().replaceAll(' ', '-'), title: category,
      items: sorted(items, order, category), eager: category === 'Slots', viewAll: category,
    });
  }).filter(Boolean);
  if (groups.length >= 3) groups.splice(3, 0, renderLatestWins());
  return groups.join('');
}
function filterButton(ctx, iconOnly = false) {
  const casino = ctx.state.casino;
  const active = changed(casino, defaultFilters(casino.category));
  return `<button type="button" data-action="casino-filters" class="filter-trigger" aria-haspopup="dialog" aria-label="Filters${active ? ', applied' : ''}" data-applied="${active}">
    ${ctx.icon('sliders', 19)}${iconOnly ? '' : '<span>Filters</span>'}</button>`;
}
function dirHeading(ctx, title, {count = '', filters = true, back = false, search = false} = {}) {
  return `<div class="discovery-heading"><div class="discovery-heading-main">
    ${back ? backButton(ctx.icon) : ''}
    <div><h1>${esc(title)}</h1>${count ? `<span class="directory-count" ${search ? 'role="status"' : ''}>${count}</span>` : ''}</div>
  </div>${filters ? filterButton(ctx) : ''}</div>`;
}
const gameCount = count => count + (count === 1 ? ' game' : ' games');
function cardList(ctx, list, limit, search) {
  const visible = list.slice(0, limit);
  return `<div class="game-grid${search ? ' search-result-list' : ''}">${visible.map((item, index) =>
    gameCard(item, {eager: index < 6, search})).join('')}</div>
    ${visible.length < list.length ? `<div class="catalog-more"><button type="button" data-action="casino-more">Show More (${visible.length}/${list.length})</button></div>` : ''}`;
}
function empty(ctx, search, scope) {
  const widen = search && scope !== 'all';
  return `<div class="query-empty discovery-empty" role="status">
    <span>${ctx.icon(search ? 'search' : 'sliders', 32)}</span><strong>${search ? 'No results found' : 'No matching games'}</strong>
    <div class="empty-actions">${widen ? '<button type="button" data-action="page-scope" data-value="all">Search all casino games</button>' : ''}
    <button type="button" data-action="${search ? 'clear-query' : 'casino-clear-filters'}">${search ? 'Clear search' : 'Clear filters'}</button></div></div>`;
}
function directory(ctx) {
  const {category, directoryProvider, limit} = ctx.state.casino;
  if (category === 'Providers' && !directoryProvider) {
    return dirHeading(ctx, 'Providers', {filters:false, back:true}) + providerIndex(ctx);
  }
  const scope = casinoScope(ctx.state.casino);
  const list = casinoList(ctx.state, scope);
  const back = Boolean(directoryProvider) || directoryCategories.includes(category);
  return `<section class="directory" aria-label="${esc(directoryProvider || category)} games">
    ${dirHeading(ctx, directoryProvider || category, {back})}
    ${list.length ? cardList(ctx, list, limit, false) : empty(ctx, false, scope)}</section>`;
}
export function renderCasino(ctx, searchMarkup, trailingMarkup = '') {
  return `<div class="wrap lobby-page casino-page">${categoryStrip(ctx.state)}${searchMarkup}
    <div class="browse-content casino-browse">${ctx.state.casino.category === 'Lobby' ? lobby(ctx) + renderCasinoActivity(ctx) : directory(ctx)}</div>
    ${trailingMarkup}</div>`;
}
function directoryGames(ctx, query = '') {
  const {category, directoryProvider, limit, searchLimit} = ctx.state.casino;
  if (category === 'Providers' && !directoryProvider) {
    return providerIndex(ctx, query) || empty(ctx, true, 'all');
  }
  const scope = casinoScope(ctx.state.casino);
  const list = casinoList(ctx.state, scope, query);
  if (list.length) return cardList(ctx, list, query ? searchLimit : limit, Boolean(query));
  if (!query && !collection(ctx.state, scope).length) {
    const message = category === 'Recently Played' ? 'No recently played games' : 'No games available';
    return `<div class="discovery-empty query-empty" role="status"><strong>${message}</strong></div>`;
  }
  return empty(ctx, Boolean(query), 'all');
}
export function renderCasinoDirectory(ctx, searchMarkup, trailingMarkup = '') {
  const {category, directoryProvider} = ctx.state.casino;
  const index = category === 'Providers' && !directoryProvider;
  const title = getProvider(directoryProvider)?.label || directoryProvider || category;
  return `<div class="wrap lobby-page casino-page casino-directory-page">
    <header class="directory-masthead">${backButton(ctx.icon)}
      <h1>${esc(title)}</h1></header>
    <section class="directory-layout${index ? ' provider-index-layout' : ''}" aria-label="${esc(title)} directory">
      ${searchMarkup}${index ? '' : filterButton(ctx, true)}
      <div class="browse-content directory-list">${directoryGames(ctx)}</div>
    </section>
    ${index ? '' : providerShelf(ctx)}${trailingMarkup}
  </div>`;
}
export function casinoSearchScopes(ctx, selected) {
  if (ctx.state.page !== 'casino') return '';
  const local = casinoScope(ctx.state.casino);
  if (local === 'all') return '';
  return `<div class="scope-switch casino-search-scope" role="group" aria-label="Search scope">${[local, 'all'].map(scope =>
    `<button type="button" data-action="page-scope" data-value="${esc(scope)}" aria-pressed="${selected === scope}">${scope === 'all' ? 'All Casino Games' : esc(scope)}</button>`).join('')}</div>`;
}
export function casinoSearchResults(ctx, {query, scope}) {
  if (ctx.state.page === 'casino-directory') return directoryGames(ctx, query);
  const isCasino = ctx.state.page === 'casino';
  const list = isCasino ? casinoList(ctx.state, scope, query) : searchCollection(ctx.state, 'all', query);
  return `<section class="casino-results" aria-label="Search results">
    ${dirHeading(ctx, 'Search results', {count:gameCount(list.length), filters:isCasino, search:true})}
    ${list.length ? cardList(ctx, list, isCasino ? ctx.state.casino.searchLimit : list.length, true) : empty(ctx, true, scope)}</section>`;
}
function chips(options, selection, action) {
  return options.map(([value, label]) =>
    `<button type="button" class="filter-option" data-action="${action}" data-value="${esc(value)}" aria-pressed="${value === selection}">${esc(label)}</button>`
  ).join('');
}
export function renderCasinoFilters(ctx) {
  const {params, state} = ctx;
  const applied = selectedFilters(state.casino);
  const draft = params.draft || applied;
  const names = providersFor(searchCollection(state, params.scope || casinoScope(state.casino), params.query || '')).sort();
  const providerDirectory = state.page === 'casino-directory' && state.casino.directoryProvider;
  const sortOptions = providerDirectory ? ['Most Popular', 'Newest', 'A-Z'] :
    state.casino.category === 'Recently Played' ? ['Most Recent', ...sorts] : sorts;
  const providerOptions = [['all', 'All'], ...names.map(name => [name, name])];
  if (applied.provider !== 'all' && !names.includes(applied.provider)) providerOptions.push([applied.provider, applied.provider + ' (0)']);
  return `<div class="discovery-filters">
    <fieldset><legend>Sort by</legend><div class="filter-options">${chips(sortOptions.map(name => [name, name]), draft.sort, 'casino-sort')}</div></fieldset>
    ${providerDirectory ? '' : `<fieldset><legend>Provider</legend><div class="filter-options">${chips(providerOptions, draft.provider, 'casino-filter-provider')}</div></fieldset>`}
    ${state.loggedIn ? `<button type="button" class="filter-favorite" data-action="casino-filter-favorite" aria-pressed="${draft.favoritesOnly}">
      ${ctx.icon('heart', 18)} Favorites <span class="filter-checkbox">${draft.favoritesOnly ? ctx.icon('check', 14) : ''}</span></button>` : ''}
    <div class="filter-actions"><button type="button" data-action="casino-reset">Reset</button>
    <button type="button" class="apply-filters" data-action="casino-apply"${changed(draft, applied) ? '' : ' disabled'}>Apply</button></div></div>`;
}
export function casinoAction(action, value, ctx) {
  const {casino} = ctx.state;
  switch (action) {
    case 'casino-category': ctx.openCategory(value); break;
    case 'casino-provider': ctx.openProvider(value); break;
    case 'casino-more': {
      const key = ctx.getSearch().query.trim() ? 'searchLimit' : 'limit';
      ctx.updateCasino({[key]: casino[key] + batch});
      break;
    }
    case 'casino-filters':
      ctx.open('casino-filters', {...ctx.getSearch(), draft: selectedFilters(casino)}); break;
    case 'casino-sort': ctx.updateOverlay({draft: {...ctx.params.draft, sort: value}}); break;
    case 'casino-filter-provider': ctx.updateOverlay({draft: {...ctx.params.draft, provider: value}}); break;
    case 'casino-filter-favorite':
      ctx.updateOverlay({draft: {...ctx.params.draft, favoritesOnly: !ctx.params.draft.favoritesOnly}}); break;
    case 'casino-reset': ctx.updateOverlay({draft: defaultFilters(casino.category)}); break;
    case 'casino-apply': ctx.applyCasinoFilters({...ctx.params.draft, limit: batch, searchLimit: batch}); break;
    case 'casino-clear-filters': ctx.updateCasino({...defaultFilters(casino.category), limit: batch, searchLimit: batch}); break;
    default: return false;
  }
  return true;
}
