import { escapeText as esc, formatPesos as peso } from './html.js';
import { promoTimeZone } from './promo-data.js';

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: promoTimeZone, day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const taskTabs = {starter: 'Starter Tasks', daily: 'Daily Tasks'};
const rewardTabs = {pending: 'To Claim', claimed: 'Claimed', expired: 'Expired'};
const emptyLabels = {
  pending: 'No rewards to claim', claimed: 'No claimed rewards yet', expired: 'No expired rewards',
};
const taskLinks = {
  kyc: ['shieldcheck', 'Verify ID', 'ac-open', 'verification'],
  'starter-deposit': ['wallet', 'Deposit', 'ac-transfer', 'Deposit'],
  slots: ['slots', 'Browse Slots', 'page-browse'],
  sports: ['ticket', 'View Sports', 'page-section', 'sports'],
  withdrawal: ['arrow-up-right', 'Withdraw', 'ac-transfer', 'Withdrawal'],
  'check-in': ['calendar', 'Check In', 'task-check-in'],
  'daily-bet': ['dice', 'Browse Games', 'page-browse'],
  'daily-deposit': ['wallet', 'Deposit', 'ac-transfer', 'Deposit'],
};

function actionButton(action, value, label, primary = false, accessibleLabel = '') {
  const accessible = accessibleLabel ? ` aria-label="${esc(accessibleLabel)}"` : '';
  const dataValue = value ? ` data-value="${esc(value)}"` : '';
  return `<button type="button" class="reward-action ${primary ? 'gd-primary' : 'gd-secondary'}"
    data-action="${action}"${dataValue}${accessible}>${esc(label)}</button>`;
}

function pageHeading(title) {
  return `<header class="page-heading"><h1>${title}</h1></header>`;
}

export function tabs(labels, active, action, name) {
  return `<div class="category-strip reward-tabs" role="group" aria-label="${name}">
    ${Object.entries(labels).map(([value, label]) => `<button type="button" class="category-tab"
      data-action="${action}" data-value="${value}" aria-pressed="${active === value}">${label}</button>`).join('')}
  </div>`;
}

function guest(ctx, title, message) {
  return `<article class="wrap lobby-page reward-page">${pageHeading(title)}
    <div class="reward-empty">${ctx.icon('lock', 28)}<p>${message}</p>
      ${actionButton('open', 'login', 'Log in', true)}</div>
  </article>`;
}

function bonusTerms({amount, multiplier}) {
  return `<div class="task-payout"><strong>${peso(amount)} bonus</strong>${multiplier > 0 ? `<small>${multiplier}x wagering</small>` : ''}</div>`;
}

export function claim(id, name, amount) {
  return actionButton('reward-claim', id, 'Claim', true, `Claim ${peso(amount)} from ${name}`);
}

function taskAction(ctx, task) {
  if (task.status === 'pending') return claim(task.rewardId, task.title, task.amount);
  if (task.status === 'open') {
    const [, label, action, value] = taskLinks[task.id];
    if (task.id === 'check-in') return actionButton(action, value, label, true);
    return actionButton(action, value, 'Go', false, `Go · ${label}`);
  }
  if (task.status === 'review') return actionButton('ac-open', 'verification', 'Under review');
  if (task.status === 'processing') return actionButton('ac-open', 'records', 'Processing');
  return '';
}

function taskStatus(ctx, task) {
  const labels = {
    review: 'Under review', processing: 'Processing',
    claimed: task.mode === 'auto' ? 'Auto-credited' : 'Claimed', completed: 'Completed', expired: 'Expired',
  };
  if (!labels[task.status]) return '';
  const complete = task.status === 'claimed' || task.status === 'completed';
  const glyph = complete ? 'check-circle' : 'clock';
  return `<p class="reward-state reward-state-${esc(task.status)}">${ctx.icon(glyph, 16)} ${labels[task.status]}</p>`;
}

function slotsProgress(task) {
  const value = Math.min(task.target, Math.max(0, task.progress));
  const label = `${peso(value)} / ${peso(task.target)}`;
  return `<div class="task-progress">
    <progress value="${value}" max="${task.target}" aria-label="Valid Slots wagers" aria-valuetext="${label}"></progress>
    <span>${label}</span></div>`;
}

export function taskControl(ctx, task) {
  return taskAction(ctx, task) || taskStatus(ctx, task);
}

function taskCard(ctx, task) {
  return `<li class="reward-card task-card" data-task-id="${esc(task.id)}">
    <span class="task-icon">${ctx.icon(taskLinks[task.id][0], 20)}</span>
    <div class="task-copy"><h2>${esc(task.condition.replace(/\.$/, ''))}</h2>
      ${task.amount ? bonusTerms(task) : ''}
      ${task.id === 'slots' ? slotsProgress(task) : ''}
    </div>
    <div class="task-controls">${taskControl(ctx, task)}</div>
  </li>`;
}

export function renderTasks(ctx) {
  if (!ctx.state.loggedIn) return guest(ctx, 'Tasks', 'Log in to see your tasks.');
  const group = ctx.pageParams.tab === 'daily' ? 'daily' : 'starter';
  const tasks = ctx.state.rewardView.tasks.filter(task => task.group === group);
  return `<article class="wrap lobby-page reward-page">${pageHeading('Tasks')}
    ${tabs(taskTabs, group, 'task-tab', 'Task frequency')}
    <ul class="reward-list task-list" aria-label="${taskTabs[group]}">${tasks.map(task => taskCard(ctx, task)).join('')}</ul>
  </article>`;
}

function recordCard(ctx, record, retained) {
  const pending = record.status === 'pending';
  const claimed = record.status === 'claimed';
  const locked = record.status === 'locked';
  const vip = record.sourceType === 'VIP';
  const referral = record.sourceType === 'Referral';
  const stamp = new Date(locked ? record.availableAt : claimed ? record.claimedAt : record.expiresAt);
  const creditedLabel = vip ? 'Credited' : 'Auto-credited';
  const timeLabel = locked ? 'Available' : claimed ? (record.mode === 'auto' ? creditedLabel : 'Claimed') : pending ? 'Expires' : 'Expired';
  return `<li class="reward-card task-card" data-reward-status="${retained ? 'claimed' : record.status}" data-reward-id="${esc(record.id)}">
    <span class="task-icon" role="img" aria-label="${esc(record.sourceType)}">${ctx.icon(referral ? 'users-round' : vip ? 'star' : record.sourceType === 'Promotion' ? 'gift' : 'check-circle', 20)}</span>
    <div class="task-copy">
      <h2>${esc(record.sourceName)}</h2>
      ${referral ? `<div class="task-payout"><strong>${peso(record.amount)}</strong><small>${record.multiplier}× wagering</small></div>
        <p class="reward-period">${esc(record.friendName || record.periodLabel)}</p>` : bonusTerms(record)}
      ${vip && record.periodLabel ? `<p class="reward-period">${esc(record.periodLabel)}</p>` : ''}
    </div>
    ${pending || retained ? `<div class="task-controls">${retained ? '<button type="button" class="reward-action gd-secondary" disabled>Claimed</button>' : claim(record.id, record.sourceName, record.amount)}</div>` : ''}
    <p class="reward-time">${timeLabel} <time datetime="${stamp.toISOString()}">${timeFormat.format(stamp)}${claimed || vip || referral ? ' PHT' : ''}</time></p>
  </li>`;
}

export function renderRewardClaim(ctx, id) {
  const record = ctx.state.rewardView.records.find(item => item.id === id);
  if (record?.status !== 'pending') {
    const label = record?.status === 'claimed' ? 'Already claimed' : record?.status === 'expired' ? 'Reward expired' : 'Reward unavailable';
    return `<div class="ac-pane"><p role="status">${label}</p><button class="ac-secondary" data-action="back">Close</button></div>`;
  }
  const expiry = new Date(record.expiresAt);
  return `<div class="ac-pane reward-confirm">
    <div class="ac-balance"><span>${esc(record.sourceName)}</span><strong>${peso(record.amount)}</strong></div>
    <dl class="ac-details">
      <div class="ac-pair"><dt>Wagering requirement</dt><dd>${esc(record.multiplier)}× · ${peso(record.wageringRequired)}</dd></div>
      <div class="ac-pair"><dt>Claim by</dt><dd><time datetime="${expiry.toISOString()}">${timeFormat.format(expiry)} PHT</time></dd></div>
    </dl>
    <button type="button" class="ac-primary" data-action="reward-confirm" data-value="${esc(id)}">Confirm claim</button>
  </div>`;
}

export function renderRewards(ctx, retainedClaims) {
  if (!ctx.state.loggedIn) return guest(ctx, 'Rewards', 'Log in to see your rewards.');
  const tab = Object.hasOwn(rewardTabs, ctx.pageParams.tab) ? ctx.pageParams.tab : 'pending';
  const records = ctx.state.rewardView.records.filter(record => record.status === tab);
  const scheduled = tab === 'pending' ? ctx.state.rewardView.records.filter(record => record.status === 'locked') : [];
  if (tab === 'pending') {
    records.push(...ctx.state.rewardView.records.filter(record => record.status === 'claimed' && retainedClaims.has(record.id)));
    records.sort((a, b) => b.earnedAt - a.earnedAt || a.id.localeCompare(b.id));
  }
  return `<article class="wrap lobby-page reward-page">${pageHeading('Rewards')}
    ${tabs(rewardTabs, tab, 'reward-tab', 'Reward status')}
    ${records.length ? `<ul class="reward-list task-list" aria-label="${rewardTabs[tab]}">${records.map(record => recordCard(ctx, record, tab === 'pending' && retainedClaims.has(record.id))).join('')}</ul>`
      : scheduled.length ? '' : `<div class="reward-empty" role="status">${ctx.icon('gift', 32)}<p>${emptyLabels[tab]}</p></div>`}
    ${scheduled.length ? `<section class="reward-scheduled"><h2>Scheduled</h2><ul class="reward-list task-list">${scheduled.map(record => recordCard(ctx, record, false)).join('')}</ul></section>` : ''}
  </article>`;
}
