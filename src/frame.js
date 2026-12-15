import {backButton} from './back-button.js';
import {openPromotions} from './promo-data.js';
import {categoryTabs} from './casino-discovery.js';
import {escapeText} from './html.js';
import {vipProgress, vipProgressBar} from './vip-page.js';

export const pageNames = {home:'Home',casino:'Casino',sports:'Sports',promos:'Promos',tasks:'Tasks',rewards:'Rewards',inbox:'Inbox',vip:'VIP Club',faq:'FAQ',terms:'Terms of Use',privacy:'Privacy Policy',responsible:'Responsible Gaming',
  invite:'Invite Friends', 'invite-friends':'My Friends', 'invite-history':'Reward History', 'invite-calendar':'Select time range', affiliate:'Affiliate',
  'af-apply':'Affiliate Application', 'af-links':'Promotion Links', 'af-members':'Members', 'af-member':'Member Details',
  'af-agents':'Sub-agents', 'af-agent':'Sub-agent Details', 'af-review':'Application', 'af-reports':'Reports',
  'af-commission':'Commission', 'af-statement':'Statement'};
export function icon(name, size=20) {
  return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="assets/icons/lucide.svg#${name}"></use></svg>`;
}
const brand = '<img class="brand-logo" width="58" height="42" src="assets/art/best.svg" alt="BeSt">';
export function header(s) {
  const balance = s.balance.toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
  const wallet = s.loggedIn
    ? `<button class="wallet-trigger" aria-label="Wallet, PHP ${balance}" data-action="open" data-value="wallet"><span class="wallet-chip"><b>PHP ${balance}</b><span class="wallet-action">${icon('wallet-clasp',20)}</span></span></button>`
    : '';
  const unread = s.inbox?.some(message => !message.read);
  const account = s.loggedIn
    ? `<button class="header-inbox" data-action="nav" data-value="inbox" aria-label="Inbox${unread ? ', unread messages' : ''}" title="Inbox" ${s.page === 'inbox' ? 'aria-current="page"' : ''}>${icon('mail',22)}${unread ? '<i class="unread-dot" aria-hidden="true"></i>' : ''}</button>
       <button class="avatar-trigger" aria-label="Player menu" aria-expanded="false" data-action="open" data-value="profile">${icon('profile-solid',26)}</button>`
    : '<button class="login-trigger" data-action="open" data-value="login">Log in</button>';
  return `<button class="logo-button" aria-label="BeSt, Home" data-action="logo">${brand}</button>${wallet}<div class="header-account">${account}</div>`;
}
export function dock(tab,type) {
  return ['menu','casino','sports','promos'].map(id=>{
    const label = id[0].toUpperCase()+id.slice(1);
    const attrs = id==='menu' ? `aria-haspopup="dialog" aria-expanded="${type==='menu'}"` : (id===tab?'aria-current="page"':'');
    return `<button class="dock-button" data-action="${id==='menu'?'open':'nav'}" data-value="${id}" aria-label="${label}" ${attrs}>${icon(id==='menu' ? id : 'dock-'+id,22)}<span class="dock-label">${label}</span></button>`;
  }).join('');
}
function row(glyph,text,action,value,options={}) {
  const count = options.count > 0 ? `<span class="menu-count" aria-hidden="true">${options.count}</span>` : '';
  const tail = options.tail ? '<span class="row-tail">'+icon(options.tail,16)+'</span>' : '';
  return `<button class="menu-row ${options.active?'current':''} ${options.sub?'menu-sub':''}" data-action="${action}" data-value="${value}" ${options.attrs||''}>${glyph?icon(glyph,20):''}<span>${text}</span>${count}${tail}</button>`;
}
const closeButton = '<button class="icon-button" data-action="close" aria-label="Close">'+icon('x',21)+'</button>';
const menuSports = ['Basketball', 'Soccer', 'Volleyball', 'Tennis', 'Badminton', 'Boxing', 'Baseball'];

function membership(state) {
  if (!state.loggedIn) return row('user', 'Log in', 'open', 'login');
  const progress = vipProgress(state.vipView);
  return `<div class="menu-member">
    <div class="menu-member-heading"><strong>${escapeText(state.displayName)}</strong>
      <span class="menu-member-tier vip-tier-tag vip-tone-${state.vipView.tier}">${progress.level}</span></div>
    ${vipProgressBar(progress)}
    <div class="menu-member-caption">
      <div class="menu-member-progress">
        <strong>${progress.total.toLocaleString('en-PH')} / ${progress.target.toLocaleString('en-PH')}</strong>
        <button type="button" class="menu-xp-help" data-action="menu-xp-help" aria-label="How wagers count toward VIP progress" aria-expanded="false" aria-controls="menu-xp-rules">${icon('circle-help', 17)}</button>
      </div>
      <p class="menu-xp-rules overlay-hint" id="menu-xp-rules" hidden>Sports bets contribute 3x to VIP progress, other casino bets 1x. Voided bets excluded.</p>
    </div>
  </div>`;
}

export function drawer(ctx) {
  const {state, pageParams, params} = ctx;
  const page = state.page;
  const sub = (label, action, value, active = false) => row(null, label, action, value, {sub:true, active});
  function section(glyph, label, key, children, active) {
    const expanded = !!params[key];
    return row(glyph, label, 'menu-toggle', key, {
      active, attrs:`aria-expanded="${expanded}" aria-controls="menu-${key}"`,
      tail: 'chevron-down',
    }) + `<div id="menu-${key}" ${expanded ? '' : 'hidden'}>${children}</div>`;
  }

  const casino = categoryTabs(state).map(name =>
    sub(name, 'menu-category', name, page === 'casino' && name === state.casino.category)).join('');
  const sports = menuSports.map(name => sub(name, 'menu-sport', name)).join('');
  const promos = openPromotions().slice(0, 4).map(promo =>
    sub(promo.title, 'promo-detail', promo.id, page === 'promo-detail' && pageParams.promoId === promo.id)).join('')
    + sub('View All', 'menu-promos', 'promos', page === 'promos');
  const policies = ['terms', 'privacy'].map(key => sub(pageNames[key], 'nav', key, page === key)).join('');

  const pending = state.loggedIn ? state.rewardView?.pendingCount || 0 : 0;
  return `<aside class="drawer" role="dialog" aria-modal="true" aria-label="Menu" tabindex="-1">
    <div class="side-head"><button class="logo-button" aria-label="BeSt, Home" data-action="logo">${brand}</button>${closeButton}</div>
    <div class="side-content">
      <div class="menu-membership">${membership(state)}</div>
      <div class="menu-group">
        ${row('house','Home','nav','home',{active:page === 'home'})}
        ${section('dock-casino', 'Casino', 'casino', casino, page === 'casino' || page === 'casino-directory')}
        ${section('dock-sports', 'Sports', 'sports', sports, page === 'sports')}
      </div>
      <div class="menu-group">
        ${row('trophy', 'VIP Club', 'nav', 'vip', {active:page === 'vip'})}
        ${section('dock-promos', 'Promos', 'promos', promos, page === 'promos' || !!pageParams.promoId)}
        ${row('check-circle','Tasks','nav','tasks',{active:page === 'tasks'})}
        ${row('gift','Rewards','nav','rewards',{
          active:page === 'rewards', count:pending,
          attrs:pending ? `aria-label="Rewards, ${pending} to claim"` : '',
        })}
      </div>
      <div class="menu-group">${state.inviteView?.agentAt ? '' : row('users-round', 'Invite Friends', 'nav', 'invite', {active:page.startsWith('invite')})}
        ${row('layers', 'Affiliate', 'nav', 'affiliate', {active:page === 'affiliate' || page.startsWith('af-') || (!!state.inviteView?.agentAt && page.startsWith('invite'))})}</div>
      <div class="menu-group">
        ${row('headset', 'Live Support', 'menu-chat', '')}
        ${row('circle-help', 'FAQ', 'menu-faq', 'faq', {active:page === 'faq'})}
        ${section('info', 'About Us', 'about', policies, page === 'terms' || page === 'privacy')}
      </div>
    </div>
  </aside>`;
}
export function profile() {
  const entries = [
    ['user', 'Account', 'account'],
    ['wallet', 'Wallet', 'wallet'],
    ['receipt', 'Transactions', 'records'],
    ['ticket', 'My Bets', 'my-bets'],
    ['logout', 'Log Out', 'logout'],
  ];
  return `<section class="profile" role="dialog" aria-modal="true" aria-label="Player menu" tabindex="-1">${entries.map(([glyph, label, target]) => row(glyph, label, 'open', target)).join('')}</section>`;
}
export function sheet(title,body,type,depth) {
  const full = ['preview','vip-samples','af-demo','search'].includes(type);
  const returnButton = depth>1 && !['wallet','deposit','withdraw','my-bet-details','logout'].includes(type) ? backButton(icon):'';
  const bottom = type.endsWith('-filters') || ['af-link-editor','kyc-options','invite-share'].includes(type);
  return `<section class="sheet ${full?'full':bottom?'bottom':'centered'}${type === 'logout' ? ' logout-sheet' : ''}" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1"><div class="sheet-head ${returnButton?'has-back':''}">${returnButton}<h2 id="sheet-title">${title}</h2>${type === 'logout' ? '' : closeButton}</div><div class="sheet-body">${body}</div></section>`;
}
