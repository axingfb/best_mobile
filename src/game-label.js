import {escapeText} from './html.js';

export function primaryGameLabel(item) {
  return item.coverLabels?.reduce((best, next) => !best || next.priority > best.priority ? next : best, null);
}

export function gameLabel(item, group, tag = primaryGameLabel(item)) {
  return tag ? `<span class="game-tag" data-tone="${escapeText(tag.style)}" data-tag-key="${escapeText(group)}:${escapeText(item.id)}:${escapeText(tag.text)}">${escapeText(tag.text)}</span>` : '';
}

const seenTags = new Set();

let tagObserver;

export function observeCardLabels(main) {
  tagObserver ??= new IntersectionObserver(entries => {
    for (const {target, isIntersecting, intersectionRatio} of entries) {
      if (!target.isConnected || !isIntersecting || intersectionRatio <= 0) continue;
      const key = target.dataset.tagKey;
      if (!seenTags.has(key)) {
        seenTags.add(key);
        target.classList.add('game-tag-shine');
      }
      tagObserver.unobserve(target);
    }
  });
  if (main.id === 'content') tagObserver.disconnect();
  for (const tag of main.querySelectorAll('[data-tag-key]')) {
    if (!seenTags.has(tag.dataset.tagKey)) tagObserver.observe(tag);
  }
}

