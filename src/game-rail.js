import {gameLabel, primaryGameLabel} from './game-label.js';
import { gameRailLimit } from './catalog.js';
import { escapeText } from './html.js';

const gridSizes = '(max-width: 600px) calc((100vw - 48px) / 3), 118px';
const railSizes = '(max-width: 600px) calc((100vw - 56px) * 0.3), 104px';

export function artwork(item, {className, eager = false, sizes, alt = ''}) {
  const cover = escapeText(item.cover);
  const responsive = sizes && item.thumbnail && item.thumbnailWidth < item.width
    ? ` srcset="${escapeText(item.thumbnail)} ${item.thumbnailWidth}w, ${cover} ${item.width}w" sizes="${sizes}"`
    : '';
  return `<img class="${className}" src="${cover}"${responsive} alt="${escapeText(alt)}" width="${item.width}" height="${item.height}" decoding="async" loading="${eager ? 'eager' : 'lazy'}">`;
}

export function gameCard(item, {eager = false, search = false, group = '', previewOnly = false} = {}) {
  const picture = artwork(item, {className: 'game-cover', sizes: group ? railSizes : gridSizes, eager});
  const tag = primaryGameLabel(item);
  const tagMarkup = gameLabel(item, group, tag);
  const frame = `<span class="cover-frame">${picture}${tagMarkup}${previewOnly ? `<span class="cover-label">${escapeText(item.name)}</span>` : ''}</span>`;
  if (previewOnly) return `<div class="game-card">${frame}</div>`;
  const label = item.provider ? `${item.name}, ${item.provider}` : item.name;
  const id = group ? ` id="${escapeText(group)}-card-${escapeText(item.id)}"` : '';
  return `<button${id} type="button" data-action="page-game" data-value="${escapeText(item.id)}" class="game-card${search ? ' search-result' : ''}" title="${escapeText(label)}" aria-label="${escapeText(tag ? label + ', ' + tag.text : label)}">${frame}</button>`;
}

export function gameRail(ctx, {id, title, items, previewOnly = false, eager = false, viewAll = '', linkTitle = true}) {
  const cards = items.slice(0, gameRailLimit);
  if (!cards.length) return '';
  const railId = escapeText(id);
  const heading = escapeText(title);
  const target = `type="button" data-action="page-collection" data-value="${escapeText(viewAll)}"`;
  const headingText = viewAll && linkTitle ? `<button id="${railId}-open" ${target} class="shelf-title">${heading}</button>` : heading;
  const actions = viewAll ? `<button id="${railId}-all" ${target} class="shelf-all" aria-label="View all ${heading}">View All</button>` : '';
  return `<section class="game-group" aria-labelledby="${railId}-title">
    <div class="collection-heading"><h2 id="${railId}-title">${headingText}</h2>${actions}</div>
    <div class="game-rail" id="${railId}" data-scroll-key="${railId}">${cards.map((item, index) => gameCard(item, {group: id, previewOnly, eager: eager && index < 4})).join('')}</div>
  </section>`;
}
