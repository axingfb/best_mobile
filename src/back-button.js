import {escapeText} from './html.js';

export function backButton(icon, {action = 'back', label = 'Back', href} = {}) {
  const attributes = `class="sbet-back" data-action="${escapeText(action)}" aria-label="${escapeText(label)}"`;
  const arrow = icon('chevron-left', 18);
  return href ? `<a href="${escapeText(href)}" ${attributes}>${arrow}</a>`
    : `<button type="button" ${attributes}>${arrow}</button>`;
}
