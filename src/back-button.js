import {escapeText} from './html.js';

export function backButton(icon, {action = 'back', label = 'Back', href} = {}) {
  const attributes = `class="sbet-back" data-action="${escapeText(action)}" aria-label="${escapeText(label)}"`;
  const arrow = icon('chevron-left', 18);
  return href ? `<a href="${escapeText(href)}" ${attributes}>${arrow}</a>`
    : `<button type="button" ${attributes}>${arrow}</button>`;
}

// Account and Transactions reuse the same heading across their nested steps.
export function setStepTitle(heading, icon, title, backLabel) {
  heading.textContent = title;
  const back = heading.parentElement.querySelector('.sbet-back');
  if (!backLabel) {
    back?.remove();
    return;
  }
  if (back) {
    back.setAttribute('aria-label', backLabel);
    return back;
  }
  heading.insertAdjacentHTML('beforebegin', backButton(icon, {label: backLabel}));
  return heading.previousElementSibling;
}
