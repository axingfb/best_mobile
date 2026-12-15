import {escapeText as esc} from './html.js';
import {backButton} from './back-button.js';

const date = {timeZone:'Asia/Manila',year:'numeric',month:'short',day:'numeric'};
export const dayLabel = new Intl.DateTimeFormat('en-GB',date).format;
export const stamp = new Intl.DateTimeFormat('en-GB',{...date,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format;
export const money = new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:2}).format;
export function heading(ctx,title,rightHTML = '',back = true) {
  return `<header class="page-heading">${back ? backButton(ctx.icon) : ''}<h1>${esc(title)}</h1>${rightHTML}</header>`;
}
export const badge = (text,tone = '') => `<span class="af-badge ${tone}" data-tone="${tone}">${esc(text)}</span>`;
export const metric = (label,value) => `<div class="af-metric"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
export const row = (label,value) => `<div class="af-row"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
export const btn = (action,value,label,cls = 'ac-secondary',attrs = '') =>
  `<button type="button" data-action="${action}" data-value="${esc(value)}" class="${cls}" ${attrs}>${label}</button>`;
