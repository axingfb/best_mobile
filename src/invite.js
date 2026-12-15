import {backButton} from './back-button.js';
import {escapeText as esc, formatPesos as peso} from './html.js';
import {inviteConfig as rule} from './invite-config.js';
import {claim, tabs} from './task-reward-pages.js';
import {dateRangeLabel, dayMs, manilaOffset, mountTransactionCalendar} from './transaction-calendar.js';
import {copyInvite, shareFields, shareInvite, sharePanel} from './invite-share.js';

export const invitePages = {invite:'home', 'invite-friends':'friends', 'invite-history':'history', 'invite-calendar':'calendar'};
const friendTabs = {all:'All', pending:'Pending', qualified:'Qualified', expired:'Expired'};
const historyTabs = {all:'All', bonus:'Referral Bonus', commission:'Commission'};
const rewardLabels = {pending:'Pending', claimed:'Claimed', expired:'Expired'};
const percent = new Intl.NumberFormat('en-PH', {style:'percent', maximumFractionDigits:2}).format;
const pht = {timeZone:'Asia/Manila', day:'numeric', month:'short', hourCycle:'h23', hour:'2-digit', minute:'2-digit'};
const dateTime = new Intl.DateTimeFormat('en-GB', {...pht, year:'numeric'}).format;
const nextDate = new Intl.DateTimeFormat('en-GB', pht).format;
const remaining = (until, now) => {
  const days = Math.ceil((until - now) / dayMs);
  return days + (days === 1 ? ' day left' : ' days left');
};

function heading(ctx, name, child = false, action = '') {
  return `<header class="page-heading">${child ? backButton(ctx.icon) : ''}<h1>${name}</h1>${action}</header>`;
}

function entry(ctx, page, label, glyph) {
  return `<button class="ac-row" data-action="nav" data-value="${page}">
    <span class="ac-row-icon">${ctx.icon(glyph, 19)}</span>
    <strong class="ac-row-main">${label}</strong>${ctx.icon('chevron-right', 17)}
  </button>`;
}

function questions() {
  const time = [rule.settlementHour, rule.settlementMinute].map(n => String(n).padStart(2,'0')).join(':');
  const weekday = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][rule.settlementWeekday - 1];
  return [
    ['How do I invite friends?', 'Share your link, QR code or referral code. Friends must use it when they first join by SMS OTP. Existing accounts can’t add or change a code. You earn only from friends you invite directly.'],
    ['What is a qualified friend?', `Within ${rule.qualifyDays} days of joining, your friend must pass identity verification (KYC), deposit at least ${peso(rule.deposit)} in total and place at least ${peso(rule.wager)} in valid wagers. You earn ${peso(rule.bonus.amount)} once per qualified friend. Friends can still join the regular welcome offers.`],
    ['How do I unlock weekly commission?', `Once ${rule.unlockCount} friends qualify, commission stays unlocked. All qualified friends still within their contribution period count, starting when both conditions are met. Earlier bets don’t count.`],
    ['How is commission calculated?', `We add up all eligible friends’ wagers for the week and subtract their combined payouts. You earn ${percent(rule.commission.rate)} of any positive difference. If payouts match or exceed wagers, you earn ₱0 and nothing carries over. Bonuses, VIP rewards, rebates and fees aren’t deducted.`],
    ['How long can I earn commission from a friend?', `The contribution period ends ${rule.contributionDays} days after your friend joins. If it ends midweek, only bets before that cutoff count. Your friend stays in your qualified total.`],
    ['When will I receive my rewards?', `Referral bonuses are issued when a friend qualifies. Each week runs from Monday at 00:00 through Sunday. Commission settles the following ${weekday} at ${time} PHT. Check Rewards for automatic credits or claim manual rewards within ${rule.claimDays} days. Wagering requirements are ${rule.bonus.multiplier}× for bonuses and ${rule.commission.multiplier}× for commissions.`],
    ['Why is my referral not qualified?', `Check My Friends for missing requirements. If your friend misses the ${rule.qualifyDays}-day deadline, they can no longer qualify. Accounts that joined without your link or code won’t appear.`],
    ['What happens if I become an affiliate?', 'Your link, code and direct friends move to Affiliate on approval. Earlier earnings still settle on schedule and stay in Reward History. Only affiliate rules apply to later activity.'],
  ];
}

function faq(ctx) {
  return `<section class="invite-section"><h2>How It Works</h2><div class="invite-faq">
    ${questions().map(([q, answer], i) => {
      const open = ctx.pageParams.question === i;
      return `<div><button data-action="invite-question" data-value="${i}" aria-expanded="${open}" aria-controls="answer-${i}">
        ${q}${ctx.icon('chevron-down', 17)}</button>
        <p id="answer-${i}" ${open ? '' : 'hidden'}>${answer}</p></div>`;
    }).join('')}
  </div></section>`;
}

function mechanism(ctx, view) {
  const {icon} = ctx;
  const unlocked = view.unlockedAt != null;
  const count = view.qualifiedCount;
  const needed = rule.unlockCount - count;
  const progress = `<div class="invite-progress">
    <div role="progressbar" aria-label="Qualified friends" aria-valuemin="0" aria-valuemax="${rule.unlockCount}" aria-valuenow="${count}">
      ${Array.from({length:rule.unlockCount}, (_, i) => `<i class="${i < count ? 'filled' : ''}"></i>`).join('')}
    </div><b>${count}/${rule.unlockCount}</b></div>
    <p>Invite ${needed} more qualified ${needed === 1 ? 'friend' : 'friends'} to unlock.</p>`;
  return `<div class="invite-mechanism">
    <section class="invite-bonus">
      <h2>Referral Bonus</h2>
      <div class="invite-rate"><strong>${peso(rule.bonus.amount)}</strong>${icon('gift', 24)}</div>
      <p>Per qualified friend</p>
      <button data-action="open" data-value="invite-qualification">Requirements ${icon('chevron-right', 15)}</button>
    </section>
    <section class="invite-commission ${unlocked ? 'unlocked' : ''}">
      <h2>Weekly Commission</h2>
      <div class="invite-rate"><strong>${percent(rule.commission.rate)}</strong>
        <span>${icon(unlocked ? 'lock-keyhole-open' : 'lock', 14)} ${unlocked ? 'Unlocked' : 'Locked'}</span>
      </div>
      ${unlocked ? `<p class="invite-estimate">Est. this week <b>${peso(view.estimate)}</b></p>
        <p class="invite-next">Next settlement<br><time>${nextDate(view.nextSettlementAt)} PHT</time></p>` : progress}
    </section>
  </div>`;
}

function friendStats(view) {
  return `<dl class="invite-stats">
    <div><dt>Total Friends</dt><dd>${view.friends.length}</dd></div>
    <div><dt>Qualified Friends</dt><dd>${view.qualifiedCount}</dd></div>
    <div><dt>Commission-eligible Friends</dt><dd>${view.eligibleCount}</dd></div>
  </dl>`;
}

function earnings(view) {
  const settled = view.records.filter(r => r.status !== 'expired');
  const sum = test => settled.reduce((n, r) => n + (test(r) ? Math.round(r.amount * 100) : 0), 0) / 100;
  const bonus = sum(r => r.kind === 'bonus');
  const commission = sum(r => r.kind === 'commission');
  const pending = sum(r => r.status === 'pending');
  return `<section class="invite-section"><h2>My Earnings</h2>
    <div class="invite-earnings">
      <div class="invite-total"><span>Total Earnings</span><strong>${peso(bonus + commission)}</strong></div>
      <dl class="invite-breakdown">
        <div><dt>Referral Bonus</dt><dd>${peso(bonus)}</dd></div>
        <div><dt>Commission</dt><dd>${peso(commission)}</dd></div>
      </dl>
      <div class="invite-pending"><span>Pending Rewards <b>${peso(pending)}</b></span>
        ${pending ? '<button data-action="nav" data-value="rewards">View Rewards</button>' : ''}</div>
      ${friendStats(view)}
    </div></section>`;
}

function home(ctx, view) {
  const rules = '<button class="shelf-all" data-action="open" data-value="invite-rules">Rules</button>';
  return `${heading(ctx, 'Invite Friends', false, rules)}
    <div class="invite-banner" data-enter>
      <img width="1200" height="452" src="assets/banners/invite-friends.webp" alt=""
        srcset="assets/banners/thumb/invite-friends.webp 700w, assets/banners/invite-friends.webp 1200w"
        sizes="(max-width:600px) calc(95vw - 30px), 352px">
      <div><strong>${peso(rule.bonus.amount)}</strong><span>per qualified friend</span>
        <span><b>+ ${percent(rule.commission.rate)}</b> weekly commission</span></div>
    </div>
    ${shareFields(ctx)}
    ${mechanism(ctx, view)}
    ${earnings(view)}
    <div class="ac-pane invite-entries"><div class="ac-rows">
      ${entry(ctx, 'invite-friends', 'My Friends', 'users-round')}
      ${entry(ctx, 'invite-history', 'Reward History', 'receipt')}
    </div></div>${faq(ctx)}`;
}

function empty(ctx, glyph, text) {
  return `<div class="reward-empty" role="status">${ctx.icon(glyph, 32)}<p>${text}</p></div>`;
}

function friendRow(ctx, view, friend) {
  const {icon} = ctx;
  const {id, name, registeredAt, status, deadline, commissionEnd, qualifiedAt} = friend;
  const expanded = ctx.pageParams.friend === id;
  const qualified = status === 'qualified';
  const reward = view.records.find(r => r.id === friend.rewardId);
  const bonus = reward ? rewardLabels[reward.status] : status === 'expired' ? 'Qualification expired' : 'Awaiting qualification';
  const commission = !qualified ? 'Not eligible' : commissionEnd <= view.now ? 'Period ended'
    : (friend.eligible ? 'Active' : 'Locked') + ' · ' + remaining(commissionEnd, view.now);
  const checks = [['kyc','KYC verified'], ['deposit','Deposit requirement'], ['wager','Wager requirement']];
  return `<li class="invite-friend">
    <button data-action="invite-friend" data-value="${esc(id)}" aria-expanded="${expanded}" aria-controls="check-${esc(id)}">
      <span class="invite-line"><strong>${esc(name)}</strong><b class="invite-state ${status}">${friendTabs[status]}</b>${icon('chevron-down', 16)}</span>
      <span class="invite-joined">Joined ${dateTime(registeredAt)} PHT</span>
      <span class="invite-line">Referral Bonus <span>${bonus}</span></span>
      <span class="invite-line">Commission <span>${commission}</span></span>
    </button>
    <div class="invite-check" id="check-${esc(id)}" ${expanded ? '' : 'hidden'}>
      ${checks.map(([key, label]) => `<span class="${friend[key] ? 'met' : ''}">${icon(friend[key] ? 'check-circle' : 'circle', 16)}
        <span class="sr-only">${friend[key] ? 'Completed' : 'Incomplete'}</span>${label}</span>`).join('')}
      <p>${qualified ? 'Qualified ' + dateTime(qualifiedAt) + ' PHT' : status === 'pending' ? remaining(deadline, view.now) + ' to qualify' : 'Qualification ended ' + dateTime(deadline) + ' PHT'}</p>
    </div>
  </li>`;
}

function friends(ctx, view) {
  const filter = ctx.pageParams.filter || 'all';
  const list = view.friends.filter(friend => filter === 'all' || friend.status === filter);
  return `${heading(ctx,'My Friends',true)}
    ${friendStats(view)}${tabs(friendTabs, filter, 'invite-filter', 'Qualification status')}
    ${list.length ? `<ul class="reward-list">${list.map(f => friendRow(ctx, view, f)).join('')}</ul>`
    : empty(ctx, 'users-round', filter === 'all' ? 'No invited friends yet' : 'No ' + filter + ' friends')}`;
}

function historyRow(ctx, r) {
  const id = esc(r.id);
  const title = historyTabs[r.kind];
  return `<li class="invite-receipt">
    <button class="invite-summary" data-action="invite-detail" data-value="${id}" aria-label="View ${title} details, ${peso(r.amount)}">
      <span class="invite-line"><strong>${title}</strong><strong>${peso(r.amount)}</strong>${ctx.icon('chevron-right', 17)}</span>
      <span>${r.kind === 'commission' ? esc(r.periodLabel) : esc(r.friendName)} · ${dateTime(r.earnedAt)} PHT</span>
    </button>
    <div class="invite-receipt-foot"><b class="invite-state ${r.status}">${rewardLabels[r.status]}</b>
      <span>${r.multiplier}× wagering</span>
      ${r.status === 'pending' ? claim(r.id, title, r.amount) : ''}
    </div>
  </li>`;
}

function historyPage(ctx, view) {
  const {filter = 'all', range} = ctx.pageParams;
  const list = view.records.filter(r => (filter === 'all' || filter === r.kind) &&
    (!range || (r.earnedAt >= range[0] - manilaOffset && r.earnedAt < range[1] + dayMs - manilaOffset)))
    .sort((a,b) => b.earnedAt - a.earnedAt);
  return `${heading(ctx,'Reward History',true)}
    ${tabs(historyTabs, filter, 'invite-filter', 'Reward type')}
    <div class="invite-dates">
      <button data-action="nav" data-value="invite-calendar">${ctx.icon('calendar', 17)}${range ? dateRangeLabel(range) : 'All dates'}${ctx.icon('chevron-down', 15)}</button>
      ${range ? `<button class="icon-button" aria-label="Clear date range" data-action="invite-clear">${ctx.icon('x', 18)}</button>` : ''}
    </div>
    ${list.length ? `<ul class="reward-list">${list.map(r => historyRow(ctx, r)).join('')}</ul>`
      : empty(ctx,'gift',view.records.length ? 'No matching rewards' : 'No referral rewards yet')}`;
}

export function renderInvite(ctx) {
  const {page, inviteView} = ctx.state;
  if (page === 'invite-calendar') return `<article class="wrap personal-page tx-page invite-calendar">
    ${heading(ctx, 'Select time range', true)}<div class="tx-workspace ac-pane"></div></article>`;
  const draw = {invite:home, 'invite-friends':friends, 'invite-history':historyPage}[page];
  return `<article class="wrap lobby-page reward-page invite-page">${draw(ctx, inviteView)}</article>`;
}

export function mountInviteCalendar(main, ctx, onApply) {
  mountTransactionCalendar(main.querySelector('.tx-workspace'), {
    now:ctx.state.inviteView.now, range:ctx.pageParams.range, icon:ctx.icon, onApply,
  });
}

function rewardDetails(ctx, id) {
  const record = ctx.state.inviteView?.records.find(item => item.id === id);
  if (!record) return '<p role="status">Reward unavailable</p>';
  const {status, amount, multiplier, kind, earnedAt, claimedAt, expiresAt} = record;
  const pair = (label, value) => `<div class="ac-pair"><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
  return `<div class="ac-pane reward-confirm">
    <div class="ac-balance"><span>${record.sourceName}</span><strong>${peso(amount)}</strong></div>
    <dl class="ac-details">
      ${pair('Status', rewardLabels[status])}
      ${kind === 'bonus' ? pair('Qualified friend',record.friendName) :
        pair('Settlement period',record.periodLabel) + pair('Eligible friends',record.eligibleCount) + pair('Commission rate',percent(record.rate))}
      ${pair(kind === 'bonus' ? 'Earned' : 'Settled',dateTime(earnedAt) + ' PHT')}
      ${pair('Wagering requirement', multiplier + '× · ' + peso(record.wageringRequired))}
      ${claimedAt != null ? pair(record.mode === 'auto' ? 'Auto-credited' : 'Claimed',dateTime(claimedAt) + ' PHT') :
        pair(status === 'expired' ? 'Expired' : 'Claim by',dateTime(expiresAt) + ' PHT')}
    </dl>
    ${status === 'pending' ? `<button class="ac-primary" data-action="reward-claim" data-value="${esc(id)}">Claim</button>` : ''}
  </div>`;
}

export function inviteOverlay(type, params, ctx) {
  switch (type) {
    case 'invite-rules':
      return {title:'Invitation rules', body:`<div class="invite-rules">
        ${questions().map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}
        <div><h3>What counts toward total earnings?</h3><p>Claimed and pending rewards count. Expired rewards and this week’s estimate are excluded.</p></div>
      </div>`};
    case 'invite-qualification':
      return {title:'Qualified friends', body:`<div class="ac-pane invite-criteria">
        <p>Each friend has ${rule.qualifyDays} days from registration to meet all three requirements.</p>
        <div class="ac-rows">
          ${[['shieldcheck', 'Pass identity verification (KYC)'],['wallet', 'Deposit a total of ' + peso(rule.deposit) + ' or more'],
            ['ticket', 'Place at least ' + peso(rule.wager) + ' in valid wagers']].map(([icon, text]) =>
              `<div class="ac-row"><span class="ac-row-icon">${ctx.icon(icon,18)}</span>${text}</div>`).join('')}
        </div>
        <p>You earn ${peso(rule.bonus.amount)} once per qualified friend. The bonus has a ${rule.bonus.multiplier}× wagering requirement.</p>
      </div>`};
    case 'invite-detail': return {title:'Reward details', body:rewardDetails(ctx, params.id)};
    case 'invite-qr': return {title:'QR Code', body:'<div class="ac-pane invite-qr"></div>'};
    case 'invite-share': return {title:'Share invite', body:sharePanel(ctx)};
  }
}

export function inviteAction(action, value, ctx, el) {
  switch (action) {
    case 'invite-filter': ctx.updatePageParams({filter:value, friend:null}); break;
    case 'invite-clear': ctx.updatePageParams({range:null}); break;
    case 'invite-friend': {
      const friend = ctx.pageParams.friend === value ? null : value;
      ctx.updatePageParams({friend});
      if (friend) document.getElementById('check-' + friend)?.parentElement.scrollIntoView({block:'nearest'});
      break;
    }
    case 'invite-question': {
      const question = ctx.pageParams.question === Number(value) ? null : Number(value);
      ctx.updatePageParams({question});
      if (question != null) document.getElementById('answer-' + question)?.parentElement.scrollIntoView({block:'nearest'});
      break;
    }
    case 'invite-detail': ctx.open('invite-detail', {id:value}); break;
    case 'invite-copy': copyInvite(el, value, ctx.state, ctx.params?.code); break;
    case 'invite-share': shareInvite(ctx, el); break;
  }
}
