import {duelProviders} from './duel-providers.js';
import {escapeText as esc} from './html.js';
export {duelProviders};

function tile(provider) {
  return `<button type="button" class="duel-provider-tile" data-action="casino-provider" data-value="${esc(provider.name)}" aria-label="${esc(provider.label)} games">
    <img src="${provider.logo}" alt="" width="78" height="57" loading="lazy"></button>`;
}

export function providerShelf() {
  return `<section class="game-group" aria-labelledby="provider-shelf-title">
    <div class="collection-heading"><h2 id="provider-shelf-title"><button type="button" class="shelf-title" data-action="page-collection" data-value="Providers">Providers</button></h2>
    <button type="button" class="shelf-all" data-action="page-collection" data-value="Providers" aria-label="View all Providers">View All</button></div>
    <div class="duel-provider-rail" data-scroll-key="provider-rail">${duelProviders.map(tile).join('')}</div></section>`;
}

export function providerIndex(ctx, query = '') {
  const key = query.trim().toLowerCase();
  const matches = duelProviders.filter(provider => provider.label.toLowerCase().includes(key))
    .sort((a, b) => a.label.localeCompare(b.label, 'en'));
  const groups = new Map();
  for (const provider of matches) {
    const initial = provider.label.charAt(0).toUpperCase();
    if (!groups.has(initial)) groups.set(initial, []);
    groups.get(initial).push(provider);
  }
  return Array.from(groups, ([initial, providers]) =>
    `<section class="provider-letter-group"><h2>${esc(initial)}</h2>
      <div class="duel-provider-grid">${providers.map(tile).join('')}</div></section>`
  ).join('');
}
