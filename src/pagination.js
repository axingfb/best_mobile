export function showMore(action, shown, total, next = '') {
  if (shown >= total) return '';
  return `<div class="catalog-more"><button type="button" data-action="${action}" data-value="${next}">Show More (${shown}/${total})</button></div>`;
}
