import {escapeText as esc} from './html.js';
import {markRead} from './inbox-model.js';
import {rewardNow} from './reward-ledger.js';

const glyphs = {All:'mail', Wallet:'wallet', Rewards:'gift', Promotions:'megaphone', System:'shield'};
const categories = Object.keys(glyphs);
const emptyLabels = {
  All:'No messages yet', Wallet:'No wallet messages', Rewards:'No reward messages',
  Promotions:'No promotions yet', System:'No system messages',
};
const dateFormat = options => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Manila', ...options});
const date = dateFormat({day:'numeric', month:'short'});
const time = dateFormat({hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
const stamp = dateFormat({day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
const dot = '<i class="unread-dot"><span class="sr-only">Unread</span></i>';

export function inboxCategory(name) {
  return categories.find(category => category.toLowerCase() === name) || 'All';
}

function inCategory(message, category) {
  return category === 'All' || category === message.category;
}

function messageRow(message, open, today, icon) {
  const {id, category, at, title, body, action, image, imageAlt, status, read} = message;
  const day = date.format(at);
  const sent = new Date(at).toISOString();
  const text = esc(body).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replaceAll('\n', '<br>');
  return `<li class="inbox-row${read ? '' : ' unread'}" data-category="${category}">
    <button class="inbox-toggle" data-action="inbox-toggle" data-value="${esc(id)}" aria-expanded="${open}">
      <span class="inbox-icon">${icon(glyphs[category], 20)}<span class="sr-only">${category}</span>${read ? '' : dot}</span>
      <span class="inbox-heading"><strong>${esc(title)}</strong>
        <time datetime="${sent}">${day === today ? time.format(at) : day}</time>${icon('chevron-down',16)}</span>
      <span class="inbox-body">${text}</span>
      ${image ? `<img class="inbox-image" loading="lazy" alt="${esc(imageAlt)}" src="${esc(image)}">` : ''}
    </button>
    <div class="inbox-detail"${open ? '' : ' hidden'}>
      <div class="inbox-stamp"><time datetime="${sent}">${stamp.format(at)} PHT</time>${status ? `<strong>${esc(status)}</strong>` : ''}</div>
      ${action ? `<button class="gd-secondary inbox-action" data-action="inbox-action" data-value="${esc(id)}">${esc(action.label)}</button>` : ''}
    </div>
  </li>`;
}

function messageList({state, pageParams, icon}, category) {
  const messages = state.inbox.filter(item => inCategory(item, category));
  if (!messages.length) {
    return `<div class="reward-empty" role="status">${icon(glyphs[category], 32)}<p>${emptyLabels[category]}</p></div>`;
  }
  const today = date.format(rewardNow());
  return `<ul class="inbox-list" aria-label="${category} messages">
    ${messages.map(item => messageRow(item, pageParams.expanded === item.id, today, icon)).join('')}
  </ul>`;
}

export function renderInbox(ctx) {
  const {state, pageParams, icon} = ctx;
  const category = pageParams.category || 'All';
  const pending = state.rewardView.pendingCount;
  const unread = state.inbox.filter(message => !message.read);
  return `<article class="wrap lobby-page personal-page inbox-page">
    <header class="page-heading"><h1>Inbox</h1>
      <button class="inbox-read" data-action="inbox-read"${unread.length ? '' : ' disabled'}>Mark all as read</button>
    </header>
    ${pending ? `<button class="inbox-rewards" data-action="nav" data-value="rewards">
      ${icon('gift',20)}<span>You have <b>${pending} ${pending === 1 ? 'reward' : 'rewards'}</b> to claim.</span>${icon('chevron-right',18)}
    </button>` : ''}
    <div class="category-strip inbox-tabs" data-scroll-key="inbox-tabs" role="group" aria-label="Message categories">
      ${categories.map(name => `<button class="category-tab" data-action="inbox-tab" data-value="${name}" aria-pressed="${category === name}">
        ${name}${unread.some(item => inCategory(item, name)) ? dot : ''}</button>`).join('')}
    </div>
    <div class="inbox-messages">${messageList(ctx, category)}</div>
  </article>`;
}

function revealTab(tabs) {
  const button = tabs.querySelector('[aria-pressed=true]');
  const bounds = tabs.getBoundingClientRect(), target = button.getBoundingClientRect();
  if (target.left < bounds.left || target.right > bounds.right)
    tabs.scrollLeft += target.left - bounds.left - (bounds.width - target.width) / 2;
}

export function mountInbox(main, ctx, updateHeader) {
  const tabs = main.querySelector('.inbox-tabs');
  const list = main.querySelector('.inbox-messages');
  const markAll = main.querySelector('.inbox-read');
  const {state} = ctx;
  revealTab(tabs);

  function read(id) {
    markRead(state, id);
    const unread = state.inbox.filter(message => !message.read);
    markAll.disabled = !unread.length;
    for (const tab of tabs.children) {
      if (!unread.some(item => inCategory(item, tab.dataset.value))) tab.querySelector('.unread-dot')?.remove();
    }
    for (const row of list.querySelectorAll('.unread')) {
      if (id && row.querySelector('.inbox-toggle').dataset.value !== id) continue;
      row.classList.remove('unread');
      row.querySelector('.unread-dot').remove();
    }
    updateHeader();
  }

  function select(category) {
    if (!category || category === (ctx.pageParams.category || 'All')) return;
    ctx.updatePageParams({category, expanded:null}, {render:false});
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.value === category));
    list.innerHTML = messageList(ctx, category);
    main.scrollTop = 0;
    revealTab(tabs);
  }

  function toggle(button) {
    const id = button.dataset.value;
    const current = list.querySelector('[aria-expanded=true]');
    const opening = current !== button;
    const changes = [...new Set([current, button].filter(Boolean))];
    const rows = changes.map(control => control.closest('.inbox-row'));
    const scrollFrom = main.scrollTop;
    const heights = rows.map(row => row.getBoundingClientRect().height);
    for (const row of rows) row.getAnimations().forEach(animation => animation.cancel());
    if (opening && button.closest('.unread')) read(id);
    ctx.updatePageParams({expanded:opening ? id : null}, {render:false});
    for (const control of changes) {
      const show = control === button && opening;
      control.setAttribute('aria-expanded', String(show));
      control.nextElementSibling.hidden = !show;
    }

    // Measure the actual content at this width. The image has a reserved
    // aspect ratio, so decoding it never changes the accordion height.
    const targets = rows.map(row => row.getBoundingClientRect().height);
    const row = button.closest('.inbox-row');
    let scrollTo = main.scrollTop;
    if (opening) {
      const bounds = main.getBoundingClientRect();
      const start = bounds.top + tabs.offsetHeight;
      const end = bounds.bottom - parseFloat(getComputedStyle(main).paddingBottom);
      const top = row.querySelector('.inbox-heading').getBoundingClientRect().top;
      const bottom = row.querySelector('.inbox-detail').getBoundingClientRect().bottom;
      scrollTo += Math.min(top - start - 3, Math.max(0, bottom - end));
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.scrollTop = scrollTo;
      return;
    }
    const movements = rows.map((element, i) => element.animate(
      {height:[heights[i] + 'px', targets[i] + 'px'], overflow:['clip','clip']},
      {duration:180, easing:'cubic-bezier(.2,.75,.25,1)'}));
    if (scrollFrom === scrollTo) return;

    // A long message above the tap may be collapsing. Follow the same easing
    // as its height so the new heading stays in view, yielding to user scroll.
    const movement = movements.at(-1);
    main.scrollTop = scrollFrom;
    let previous = main.scrollTop;
    function follow() {
      if (!row.isConnected || movement.playState === 'idle' || Math.abs(main.scrollTop - previous) > 2) return;
      const progress = movement.effect.getComputedTiming().progress ?? 1;
      main.scrollTop = scrollFrom + (scrollTo - scrollFrom) * progress;
      previous = main.scrollTop;
      if (progress < 1) requestAnimationFrame(follow);
    }
    requestAnimationFrame(follow);
  }

  markAll.addEventListener('click', () => read());
  tabs.addEventListener('click', event => select(event.target.closest('button')?.dataset.value));
  list.addEventListener('click', event => {
    const button = event.target.closest('.inbox-toggle');
    if (button) toggle(button);
  });
  let start;
  list.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  list.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
    if (Math.abs(dx) > 64 && Math.abs(dx) > 2 * Math.abs(dy)) {
      select(categories[categories.indexOf(ctx.pageParams.category || 'All') - Math.sign(dx)]);
    }
    start = null;
  }, {passive:true});
}
