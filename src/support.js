import {backButton} from './back-button.js';
import {escapeText as esc} from './html.js';

const topics = {
  blackjack: ['Blackjack PF', 'PF stands for provably fair. In Blackjack, the order of the cards determines the deal. If you have a question about a hand, include your cards and the dealer’s upcard in your message.'],
  keno: ['Keno PF', 'PF stands for provably fair. A Keno result compares the numbers you picked with the numbers drawn. For help reviewing a round, send your picks and the drawn numbers to support.'],
  plinko: ['Plinko PF', 'PF stands for provably fair. A Plinko ball follows a path through the pegs to a slot at the bottom. For questions about a drop, include the row count, risk setting and final slot.'],
  roulette: ['Castle Roulette PF', 'PF stands for provably fair. A roulette round ends when the ball settles in a numbered pocket. Tell support your selection and the winning number if you need help reviewing a round.'],
  Wallet: ['Wallet records', 'Open Transactions from the player menu to review amounts, references and the status of each transfer.'],
  Verification: ['Verification status', 'Account & Security shows your identity verification status. Wallet transfers are paused while verification is under review.'],
  Protection: ['Account protection', 'Review your daily limit under Betting Limits. Open Responsible Gaming for public information and the Self-Exclusion portal.'],
  Membership: ['VIP membership', 'Open VIP Club from the menu to see your tier and rewards. Platinum and Diamond members can open VIP Support from their tier benefits.'],
  Transaction: ['Order review', 'A processing transfer stays in Transactions with its reference. Include that reference in your message if you need help with the transfer.'],
};
const featured = ['blackjack', 'keno', 'plinko', 'roulette'];
const tabs = [
  ['home', 'Home', 'support-home'],
  ['messages', 'Messages', 'support-messages'],
  ['help', 'Help', 'circle-help'],
];

function closeButton(ctx) {
  return `<button class="support-close" type="button" data-action="close" aria-label="Close support">${ctx.icon('x', 17)}</button>`;
}

function header(ctx, title, showBack) {
  const back = showBack ? backButton(ctx.icon) : '';
  return `<header class="support-header">${back}<h2>${title}</h2>${closeButton(ctx)}</header>`;
}

function navigation(ctx, view) {
  return `<nav class="support-nav" aria-label="Support navigation">${tabs.map(([id, label, glyph]) =>
    `<button class="support-tab" type="button" data-action="support-tab" data-value="${id}" ${id === view ? 'aria-current="page"' : ''}>
      ${ctx.icon(glyph, 21)}<span>${label}</span></button>`).join('')}</nav>`;
}

function messageButton(ctx) {
  return `<button type="button" class="support-message-cta" data-action="support-chat"><span>Send us a message</span>${ctx.icon('support-send', 16)}</button>`;
}

function articleRow(ctx, key) {
  return `<button type="button" class="support-article-row" data-action="support-article" data-value="${key}">
    <span>${esc(topics[key][0])}</span>${ctx.icon('chevron-right', 14)}</button>`;
}

function home(ctx) {
  const greeting = ctx.state.loggedIn ? 'Hi, ' + ctx.state.displayName : 'Hi there';
  return `<div class="support-scroll">
    <header class="support-topbar"><img class="support-brand" src="assets/art/best.svg" alt="S Bet">
      <img class="support-team" src="assets/art/support-team.png" alt="">${closeButton(ctx)}</header>
    <h2 class="support-greeting"><span>${esc(greeting)}</span><span>Remember, no crying in the casino.</span></h2>
    <div class="support-cards">${messageButton(ctx)}
      <div class="support-help-card">
        <button class="support-search-cta" type="button" data-action="support-search"><span>Search for help</span>${ctx.icon('search', 16)}</button>
        <div class="support-articles">${featured.map(key => articleRow(ctx, key)).join('')}</div>
      </div>
    </div>
  </div>`;
}

function orderReference(reference) {
  return reference ? `<p class="support-reference">Order reference <strong>${esc(reference)}</strong></p>` : '';
}

function searchResults(ctx, query) {
  const term = query.trim().toLowerCase();
  const keys = Object.keys(topics);
  const preferred = ctx.params.topic || (ctx.params.reference ? 'Transaction' : '');
  if (Object.hasOwn(topics, preferred)) keys.unshift(...keys.splice(keys.indexOf(preferred), 1));
  const matches = keys.filter(key => [key, ...topics[key]].some(text => text.toLowerCase().includes(term)));
  return matches.length ? matches.map(key => articleRow(ctx, key)).join('')
    : '<p class="support-empty" role="status">No articles found.</p>';
}

function help(ctx) {
  const query = ctx.params.query || '';
  return `<div class="support-scroll support-content">
    ${orderReference(ctx.params.reference)}
    <label class="support-search-field">${ctx.icon('search', 18)}<input id="support-query" type="search" aria-label="Search for help" placeholder="Search for help" autocomplete="off" value="${esc(query)}"></label>
    <div class="support-results support-articles">${searchResults(ctx, query)}</div>
  </div>`;
}

function article(ctx) {
  const key = ctx.params.article;
  const [title, body] = topics[key];
  return `<article class="support-scroll support-content support-article">
    <h3>${esc(title)}</h3><p>${esc(body)}</p>
    ${key === 'Transaction' ? orderReference(ctx.params.reference) : ''}
    ${key === 'Protection' ? '<button type="button" class="support-link" data-action="nav" data-value="responsible">Responsible Gaming</button>' : ''}
    ${messageButton(ctx)}
  </article>`;
}

function messages(ctx) {
  const latest = ctx.state.supportMessages.at(-1);
  const content = latest ? `<button class="support-conversation" type="button" data-action="support-chat">
    ${ctx.icon('support-messages', 23)}<span><strong>S Bet Support</strong><small>${esc(latest.text)}</small></span>${ctx.icon('chevron-right', 16)}</button>`
    : `<div class="support-empty-state">${ctx.icon('support-messages', 32)}<p>No messages yet</p></div>${messageButton(ctx)}`;
  return `<div class="support-scroll support-content">${content}</div>`;
}

function bubble(message) {
  return `<p class="support-bubble ${message.outgoing ? 'support-outgoing' : 'support-incoming'}"><span class="sr-only">${message.outgoing ? 'You' : 'S Bet Support'}: </span>${esc(message.text)}</p>`;
}

function chat(ctx) {
  return `<div class="support-scroll support-content support-thread" role="log" aria-label="Chat messages">
    ${ctx.params.reference ? orderReference(ctx.params.reference) : ''}
    ${bubble({text:'Hi! How can we help?'})}${ctx.state.supportMessages.map(bubble).join('')}
  </div>
  <form class="support-compose">
    <input id="support-message" aria-label="Message" placeholder="Type a message" maxlength="1000" autocomplete="off" required value="${esc(ctx.state.supportDraft)}">
    <button type="submit" aria-label="Send message" ${ctx.state.supportDraft.trim() ? '' : 'disabled'}>${ctx.icon('support-send', 18)}</button>
  </form>`;
}

export function renderSupport(ctx) {
  const {params} = ctx;
  const contextual = Boolean(params.topic || params.reference);
  const view = params.view || (contextual ? 'help' : 'home');
  let content;
  switch (view) {
    case 'messages': content = header(ctx, 'Messages', contextual) + messages(ctx); break;
    case 'help': content = header(ctx, 'Help', contextual) + help(ctx); break;
    case 'article': content = header(ctx, 'Help', true) + article(ctx); break;
    case 'chat': content = header(ctx, 'S Bet Support', true) + chat(ctx); break;
    default: content = home(ctx); break;
  }
  const nav = tabs.some(([id]) => id === view) ? navigation(ctx, view) : '';
  return `<section class="support-dialog support-${esc(view)}" role="dialog" aria-label="Live Support" aria-modal="true" tabindex="-1">${content}${nav}</section>`;
}

export function supportAction(action, value, ctx) {
  switch (action) {
    case 'support-tab':
      if (tabs.some(([id]) => id === value) && value !== ctx.params.view) {
        ctx.updateOverlay({view:value});
        const pane = document.querySelector('.support-dialog');
        pane.querySelector('.support-scroll').scrollTop = 0;
        pane.querySelector('[aria-current="page"]').focus({preventScroll:true});
      }
      break;
    case 'support-search':
      ctx.updateOverlay({view:'help'});
      document.querySelector('#support-query').focus();
      break;
    case 'support-article':
      if (Object.hasOwn(topics, value)) ctx.open('support', {...ctx.params, view:'article', article:value});
      break;
    case 'support-chat': {
      ctx.open('support', {...ctx.params, view:'chat'});
      const log = document.querySelector('.support-thread');
      if (log) log.scrollTop = log.scrollHeight;
      break;
    }
    default: return false;
  }
  return true;
}

export function supportInput(target, ctx) {
  if (target.id === 'support-query') {
    ctx.updateOverlay({query:target.value}, {render:false});
    target.closest('.support-content').querySelector('.support-results').innerHTML = searchResults(ctx, target.value);
  } else if (target.id === 'support-message') {
    ctx.state.supportDraft = target.value;
    target.form.querySelector('button').disabled = !target.value.trim();
  } else return false;
  return true;
}

export function sendSupportMessage(form, ctx) {
  const input = form.querySelector('input');
  const text = input.value.trim();
  if (!text) return;
  const messages = [{outgoing:true, text}];
  if (!ctx.state.supportMessages.length) messages.push({outgoing:false, text:'Message received in this demo chat.'});
  ctx.state.supportMessages.push(...messages);
  const log = form.closest('.support-dialog').querySelector('.support-thread');
  log.insertAdjacentHTML('beforeend', messages.map(bubble).join(''));
  input.value = ctx.state.supportDraft = '';
  form.querySelector('button').disabled = true;
  input.focus({preventScroll:true});
  log.scrollTop = log.scrollHeight;
}
