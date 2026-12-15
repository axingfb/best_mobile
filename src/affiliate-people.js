import {escapeText as esc} from './html.js';
import {showToast} from './toast.js';
import {showBrandLoading} from './loading.js';
import {heading, money, stamp, dayLabel, badge, metric, row, btn} from './affiliate-ui.js';
import {submitApplication, inviteAgent, respondInvite, reviewApplication, changeRate, allowedRange} from './affiliate-model.js';
import {monthKey, monthStart, period, stats, rateAt} from './affiliate-math.js';

const pendingAgent = 'Pending Agent Review';
const pendingPlatform = 'Pending Platform Review';
const canApply = user => ['None', 'Rejected'].includes(user.status);
const verified = state => state.kyc.review === 'approved';
const byDate = (a, b) => b.at - a.at;
const percent = n => Number(n) + '%';
const monthLabel = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Manila', month:'short', year:'numeric'}).format;
const isoDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Manila'}).format;
const nextMonth = now => monthStart(monthKey(monthStart(monthKey(now)) + 32 * 86400000));
const profit = net => `<b class="afp-profit" data-sign="${Math.sign(net)}">${money(net)}</b>`;
const status = value => badge(value, value === 'Approved' ? 'success' : [pendingAgent,pendingPlatform].includes(value) ? 'pending' : 'danger');
const errorLine = key => `<span id="afp-error-${key}" class="afp-error" role="alert"></span>`;
const empty = (ctx, text) => `<div class="reward-empty" role="status">${ctx.icon('users-round', 30)}<p>${text}</p></div>`;
const unavailable = ctx => heading(ctx, 'Affiliate') + empty(ctx, 'This record is unavailable.');
const choice = (value, label, selected) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;

function stepList(items) {
  return `<ol class="afp-steps">${items.map(text => `<li>${text}</li>`).join('')}</ol>`;
}

function intro(ctx) {
  const {db, me} = ctx.state.af;
  const partner = db.users[me.parent];
  const benefits = [
    ['megaphone', 'Track each channel', 'Create a link for each campaign and compare sign-ups and deposits.'],
    ['users-round', 'Build a team', 'Invite members to become sub-agents. Each can grow a team of their own.'],
    ['wallet', 'Earn monthly commission', 'Eligible referrals keep contributing with no time limit or minimum member count.'],
  ];
  const questions = [
    ['How does commission work?', 'Your rate applies to team net profit after payouts, promotions, VIP rewards, cashback, fees and past losses. Losses carry forward until fully covered. Your own bets never count.'],
    ['Who pays each agent?', 'S Bet pays master agents. Each agent pays their direct sub-agents. You keep the difference, which can be negative if other parts of your team lose money.'],
    ['When are statements ready?', 'Each statement covers a calendar month and is ready at noon on the first day of the next month (PHT). Commission goes straight to your cash balance with no wagering requirement.'],
    ['What happens to Invite Friends?', 'On approval, your link and all your friends move to Affiliate. Earlier referral earnings still settle on schedule and stay in Reward History.'],
    ['Do I need another account?', 'Keep using this account for games, deposits, withdrawals, VIP and promotions.'],
  ];
  return `${heading(ctx, 'Affiliate', '', false)}
    <div class="af-stack">
      <div class="afp-banner" data-enter>
        <img src="assets/banners/deposit-bonus.webp" width="1100" height="500" alt="">
        <strong>Partner<br>with S Bet</strong>
        <p>Earn a share of your team’s net profit.</p>
      </div>
      ${me.invited && partner ? `<div class="af-card af-stack">
        <p><strong>${esc(partner.name)}</strong> invited you to apply as a sub-agent.</p>
        <div class="ac-two">${btn('afp-respond','decline','Decline')}${btn('afp-respond','accept','Accept','ac-primary')}</div>
      </div>` : btn('afp-apply','','Apply Now','ac-primary')}
    </div>
    <div class="afp-benefits af-card">
      ${benefits.map(([glyph,title,text]) => `<section><span class="ac-row-icon">${ctx.icon(glyph,18)}</span>
        <div><h2>${title}</h2><p>${text}</p></div></section>`).join('')}
    </div>
    <section class="afp-section"><h2>How to join</h2>
      ${stepList(['Verify your identity and submit your application.',
        me.parent ? 'Your agent reviews your application and sets your rate before S Bet’s final review.' : 'S Bet reviews your application and sets your rate.',
        'After approval, share your links and track referrals.'])}
    </section>
    <section class="afp-section"><h2>FAQ</h2>
      ${questions.map(([q,a]) => `<details class="afp-faq"><summary>${q}${ctx.icon('chevron-down',17)}</summary><p>${a}</p></details>`).join('')}
    </section>`;
}

function applicationProgress(ctx) {
  const {me} = ctx.state.af;
  if (me.status === 'None') return intro(ctx);
  const title = heading(ctx, 'Affiliate', '', false);
  if (me.status === 'Suspended') return `${title}<div class="af-card af-stack">
    <div>${status(me.status)}</div><h2>Affiliate access paused</h2>
    <p>Contact support for help with your affiliate account.</p>
    ${btn('open','support','Contact Support','ac-primary')}</div>`;
  const app = me.application;
  const rejected = me.status === 'Rejected';
  const steps = [
    ['Application submitted', stamp(app.at)],
    ...(me.parent ? [['Agent review', app.rate != null ? 'Proposed rate ' + percent(app.rate) : '']] : []),
    ['Platform review', ''],
  ];
  const current = me.parent && app.rate == null ? 1 : steps.length - 1;
  return `${title}<div class="af-card af-stack">
    <div>${status(me.status)}</div><h2>Affiliate application</h2>
    <ol class="afp-progress">${steps.map(([label,detail], i) => {
      const active = i === current;
      const glyph = i < current ? 'check' : active ? rejected ? 'x' : 'clock' : 'circle';
      return `<li class="${i < current ? 'done' : active ? rejected ? 'rejected' : 'current' : ''}"${active ? ' aria-current="step"' : ''}>
        <span>${ctx.icon(glyph,16)}</span><div>${label}${detail ? `<small>${detail}</small>` : ''}</div></li>`;
    }).join('')}</ol>
    ${rejected ? `<div class="afp-reason"><strong>Reason for rejection</strong><p>${esc(app.reason)}</p></div>
      ${btn('afp-apply','','Reapply','ac-primary')}` : '<p class="af-muted">Check your Inbox for the review decision.</p>'}
  </div>`;
}

const contactMethods = ['Telegram','WhatsApp','Facebook'];
const channels = ['Social Media','Website','Community','Offline'];
const volumes = ['1–10','11–50','51–100','101–500','501+'];
function formSelect(name, label, options, selected) {
  const choices = selected && !options.includes(selected) ? [...options,selected] : options;
  return `<label class="afp-field">${label}
    <select class="af-input" name="${name}" required aria-describedby="afp-error-${name}">
      <option value="">Choose an option</option>${choices.map(s => choice(s,s,selected)).join('')}
    </select>${errorLine(name)}</label>`;
}

function applyPage(ctx) {
  const {me} = ctx.state.af;
  if (!canApply(me)) return applicationProgress(ctx);
  if (!verified(ctx.state)) return heading(ctx, 'Affiliate application') + kycBody(ctx);
  const app = ctx.pageParams.draft || me.application || {};
  return `${heading(ctx, 'Affiliate application')}
    <form class="afp-form" id="afp-application" novalidate>
      <label class="afp-field">Member ID<input class="af-input" name="memberId" value="${esc(me.memberId)}" readonly></label>
      ${formSelect('method','Contact Method',contactMethods,app.method)}
      <label class="afp-field">Contact Account
        <input class="af-input" name="account" required maxlength="120" autocapitalize="off" value="${esc(app.account)}" aria-describedby="afp-error-account">
        ${errorLine('account')}</label>
      <fieldset class="ac-fieldset"><legend>Promotion Channel</legend>
        <div class="ac-two">${channels.map(s => `<label class="afp-channel">
          <input type="checkbox" name="channels" aria-describedby="afp-error-channels" value="${s}" ${app.channels?.includes(s) ? 'checked' : ''}>
          ${s}</label>`).join('')}</div>${errorLine('channels')}
      </fieldset>
      ${formSelect('referrals','Estimated Monthly Referrals',volumes,app.referrals)}
      <label class="afp-field"><span>Promotion URL <small>(optional)</small></span>
        <input class="af-input" name="url" type="url" placeholder="https://" maxlength="250" value="${esc(app.url)}" aria-describedby="afp-error-url">
        ${errorLine('url')}</label>
      <label class="afp-field"><span>Additional Information <small>(optional)</small></span>
        <textarea class="af-input" name="notes" rows="3" maxlength="500">${esc(app.notes)}</textarea></label>
      <button type="submit" class="ac-primary">Submit Application</button>
    </form>`;
}

function kycBody(ctx) {
  const pending = ctx.state.kyc.review === 'review';
  const copy = pending ? 'Your identity verification is under review. You can apply after approval.' : 'Complete identity verification (KYC) before you apply.';
  return `<div class="af-stack"><p>${copy}</p>
    ${btn('afp-verify','',pending ? 'View Verification' : 'Verify Identity','ac-primary')}</div>`;
}

function readApplication(form) {
  const data = new FormData(form);
  const result = {channels:data.getAll('channels')};
  for (const key of ['method','account','referrals','url','notes']) result[key] = data.get(key).trim();
  return result;
}

function fieldError(form, key, message = '') {
  form.querySelector('#afp-error-' + key).textContent = message;
  for (const control of form.querySelectorAll(`[name="${key}"]`)) {
    if (message) control.setAttribute('aria-invalid','true');
    else control.removeAttribute('aria-invalid');
  }
}

function applicationErrors(app) {
  const errors = {};
  if (!app.method) errors.method = 'Choose a contact method.';
  if (!app.account) errors.account = 'Enter your contact account.';
  if (!app.channels.length) errors.channels = 'Choose at least one channel.';
  if (!app.referrals) errors.referrals = 'Select a referral range.';
  if (app.url) {
    try {
      if (!/^https?:\/\//i.test(app.url) || !new URL(app.url).hostname) throw new Error();
    } catch {
      errors.url = 'Enter a valid link starting with https:// or http://.';
    }
  }
  return errors;
}

async function apply(form, ctx) {
  if (form.getAttribute('aria-busy') === 'true') return;
  if (!verified(ctx.state)) return ctx.open('afp-kyc');
  const app = readApplication(form);
  const errors = applicationErrors(app);
  for (const key of ['method','account','channels','referrals','url']) fieldError(form,key,errors[key]);
  const invalid = form.querySelector('[aria-invalid="true"]');
  if (invalid) { invalid.focus(); invalid.scrollIntoView({block:'center'}); return; }
  const button = form.querySelector('[type=submit]');
  form.setAttribute('aria-busy','true');
  for (const control of form.elements) control.disabled = true;
  showBrandLoading(button, 'Submitting application');
  const me = ctx.state.af.me.id;
  await new Promise(resolve => setTimeout(resolve, 800));
  if (!form.isConnected || me !== ctx.state.af?.me.id) return;
  try {
    if (form.closest('[inert]')) throw new Error('Please submit your application again.');
    submitApplication(ctx.state, app);
    showToast('Application submitted.');
    ctx.back();
  } catch (error) {
    for (const control of form.elements) control.disabled = false;
    button.textContent = 'Submit Application';
    form.removeAttribute('aria-busy');
    showToast(error.message, {type:'error'});
  }
}

// Only resolve a selection inside the current agent's direct relationships.
function directMembers({db,me}) {
  return db.members.filter(m => m.parent === me.id && !m.endedAt);
}
function directAgents({db,me}) {
  return Object.values(db.users).filter(child => child.parent === me.id && child.approvedAt);
}
function applications(af) {
  return directMembers(af).map(m => af.db.users[m.id])
    .filter(user => user?.application && user.parent === af.me.id && !user.approvedAt)
    .sort((a,b) => Number(b.status === pendingAgent) - Number(a.status === pendingAgent) ||
      byDate(a.application,b.application));
}
function masked(name) {
  if (!name) return '•••';
  if (/[•*]/.test(name)) return esc(name);
  const letters = Array.from(name);
  return esc(letters[0] + '•••' + (letters.length > 2 ? letters.at(-1) : ''));
}
function source(af, member) {
  return esc(af.me.links.find(link => link.code === member.code)?.name || member.code);
}
function memberStats({db,me,now}, member) {
  return stats(db, me.id, period('This Month',now), {member:member.id});
}

function memberResults(ctx, query) {
  const af = ctx.state.af;
  const f = ctx.pageParams.filters || {};
  const search = query.trim().toUpperCase();
  const matches = directMembers(af).filter(member => {
    if (!member.id.toUpperCase().includes(search)) return false;
    const joined = isoDate(member.registeredAt);
    if (f.from && joined < f.from || f.to && joined > f.to) return false;
    if (f.link && member.code !== f.link) return false;
    if (f.valid && member.valid !== (f.valid === 'yes')) return false;
    if (f.deposit && member.deposit !== (f.deposit === 'yes')) return false;
    return true;
  }).map(member => ({member, metrics:memberStats(af,member)}))
    .filter(({metrics}) => !f.active || !!metrics.active === (f.active === 'yes'))
    .sort((a,b) => b.member.registeredAt - a.member.registeredAt);
  if (!matches.length) return empty(ctx, 'No matching members');
  return matches.map(({member, metrics}) => {
    const user = af.db.users[member.id];
    return `<button class="af-card afp-person" data-action="afp-member" data-value="${esc(member.id)}">
      <span class="af-line"><strong>${esc(member.id)}</strong><span class="afp-nick">${masked(member.name)}</span>${ctx.icon('chevron-right',17)}</span>
      <span class="afp-sub">${source(af,member)} · ${dayLabel(member.registeredAt)}</span>
      <span class="afp-tags">
        ${member.valid ? badge('Valid','success') : badge('Registered')}
        ${member.deposit ? badge('Deposited') : ''}
        ${metrics.active ? badge('Active','success') : ''}
        ${user?.invited ? badge('Invited','pending')
          : [pendingAgent,pendingPlatform].includes(user?.status) ? badge('Applied','pending')
          : user?.accepted ? badge('Accepted','success') : ''}
      </span>
      <span class="af-line afp-foot"><span>Monthly net profit</span>${profit(metrics.net)}</span>
    </button>`;
  }).join('');
}

function memberList(ctx) {
  const af = ctx.state.af;
  const counts = stats(af.db,af.me.id,period('This Month',af.now),{direct:true});
  const {filters, search = ''} = ctx.pageParams;
  const count = Object.values(filters || {}).filter(Boolean).length;
  const info = btn('open','afp-definitions',ctx.icon('circle-help',20),'icon-button','aria-label="Member definitions"');
  return `${heading(ctx,'Members',info)}
    <div class="af-stack">
      <dl class="af-card af-grid">
        ${metric('Registered Members',counts.registered)}
        ${metric('Depositing Members',counts.depositing)}
        ${metric('Valid Members',counts.valid)}
        ${metric('Active Members',counts.active)}
      </dl>
      <div class="afp-toolbar">
        <label>${ctx.icon('search',18)}<input id="afp-search" type="search" value="${esc(search)}" placeholder="Search Member ID" aria-label="Search Member ID" autocomplete="off"></label>
        ${btn('open','afp-member-filters',ctx.icon('sliders',17) + ' Filters' + (count ? ` (${count})` : ''),'ac-secondary')}
      </div>
      <div class="af-line afp-list-title"><h2>Direct members</h2><span class="af-muted">${monthLabel(af.now)}</span></div>
      <div class="af-stack" id="afp-list">${memberResults(ctx,search)}</div>
    </div>`;
}

function memberFilters(ctx) {
  const {me,now} = ctx.state.af;
  const f = ctx.pageParams.filters || {};
  const dateField = (key,label) => `<label class="afp-field">${label}
    <span class="afp-date"><input type="date" class="af-input" name="${key}" max="${isoDate(now)}" value="${esc(f[key])}">
    <span aria-hidden="true">${esc(f[key] || 'YYYY-MM-DD')}</span></span></label>`;
  const group = (key,title,yes='Yes',no='No') => `<fieldset><legend>${title}</legend>
    <div class="filter-options">${[['','All'],['yes',yes],['no',no]].map(([value,label]) => `
      <label class="filter-option"><input type="radio" name="${key}" value="${value}" ${value === (f[key] || '') ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset>`;
  return `<form class="discovery-filters afp-filters" id="afp-filters" novalidate>
    <fieldset><legend>Registration date</legend>
      <div class="ac-two">${dateField('from','From')}${dateField('to','To')}</div>${errorLine('range')}</fieldset>
    <label class="afp-field">Promotion Link
      <select class="af-input" name="link">
        <option value="">All links</option>${me.links.map(l => choice(l.code, l.name, f.link)).join('')}
      </select>
    </label>
    ${group('valid','Member status','Valid','Not yet valid')}
    ${group('deposit','Deposited')}
    ${group('active','Active this month')}
    <div class="filter-actions"><button type="button" data-action="afp-reset">Reset</button>
      <button type="submit" class="apply-filters">Apply</button></div>
  </form>`;
}

function definitions() {
  return `<div class="af-stack">
    ${[['Registered Members','Members who signed up with your link or code.'],
      ['Depositing Members','Members with at least one successful deposit.'],
      ['Valid Members','Members who meet the platform’s qualification criteria.'],
      ['Active Members','Members with valid wagers this month.']].map(([label,text]) =>
        `<div><strong>${label}</strong><p class="af-muted">${text}</p></div>`).join('')}
    <p>All eligible activity counts toward commission. There is no minimum valid member count.</p></div>`;
}

function memberInfo(af, member) {
  return `<section class="af-card">
    <div class="af-line"><h2>${esc(member.id)}</h2><span class="af-muted">${masked(member.name)}</span></div>
    <dl>${row('Registered', stamp(member.registeredAt))}
      ${row('Promotion Link',source(af,member))}
      ${row('Referral Code', esc(member.code))}
      ${row('Deposited',member.deposit ? 'Yes' : 'No')}
      ${row('Valid Member',member.valid ? 'Yes' : 'No')}
      ${row('Active this month',memberStats(af,member).active ? 'Yes' : 'No')}
    </dl></section>`;
}

function memberDetail(ctx) {
  const af = ctx.state.af;
  const m = directMembers(af).find(m => m.id === ctx.pageParams.id);
  if (!m) return unavailable(ctx);
  const user = af.db.users[m.id];
  const data = memberStats(af,m);
  let invite = btn('afp-invite',m.id,'Invite as Agent','ac-primary');
  if (user?.invited) invite = '<p class="afp-sent">Invitation sent</p>';
  if (user?.accepted) invite = '<p class="afp-sent">Invitation accepted</p>';
  if (user?.application) invite = `<div class="af-line af-card">${status(user.status)}
    ${btn('afp-review',m.id,'View Application','af-text')}</div>`;
  return `${heading(ctx, 'Member details')}
    <div class="af-stack">
      ${memberInfo(af,m)}
      ${invite}
      <section class="af-card">
        <div class="af-line"><h2>Performance</h2><span class="af-muted">${monthLabel(af.now)}</span></div>
        <dl>${row('Deposit Amount',money(data.deposit))}${row('Withdrawal Amount',money(data.withdrawal))}
          ${row('Total Wager',money(data.wager))}${row('Total Payout',money(data.payout))}
          ${row('Promotion Bonus',money(data.bonus))}${row('VIP Rewards',money(data.vip))}
          ${row('Cashback',money(data.cashback))}${row('Handling Fee',money(data.fee))}
          ${row('Platform Net Profit',profit(data.net))}
        </dl>
      </section>
    </div>`;
}

function scheduledRate(agent, now) {
  const pending = agent.rates?.find(item => item.at > now);
  return pending ? `<p class="afp-pending">${percent(pending.rate)} from ${dayLabel(pending.at)}</p>` : '';
}

function agentSummary(ctx, agent, detail = false) {
  const {db,now} = ctx.state.af;
  const data = stats(db, agent.id, period('This Month',now));
  return `<span class="af-line"><strong>${esc(agent.name)}</strong>
      ${agent.status === 'Approved' ? badge('Active','success') : status(agent.status)}
      ${detail ? '' : ctx.icon('chevron-right',17)}</span>
    <span class="af-line afp-sub"><span>Agent ID ${esc(agent.id)}</span>
      <b>Rate ${percent(rateAt(agent,now))}</b></span>
    ${scheduledRate(agent, now)}
    <div class="af-grid afp-summary">
      ${metric('Team Members', data.registered)}${metric('New This Month',data.newMembers)}
      ${metric('Team Net Profit',profit(data.net))}${metric('Est. Commission',money(data.amount))}
    </div>`;
}

function agentList(ctx) {
  const af = ctx.state.af;
  const requests = applications(af);
  const count = requests.filter(u => u.status === pendingAgent).length;
  const reviewing = ctx.pageParams.tab === 'applications';
  const list = reviewing ? requests.map(user => {
    const member = directMembers(af).find(member => member.id === user.id);
    return `<button class="af-card afp-person" data-action="afp-review" data-value="${esc(user.id)}">
      <span class="af-line"><strong>${esc(user.memberId)}</strong><span class="afp-nick">${masked(member.name)}</span>${ctx.icon('chevron-right',17)}</span>
      <span class="afp-sub">Applied ${stamp(user.application.at)}</span>
      <span class="afp-tags">${status(user.status)}</span>
    </button>`;
  }) : directAgents(af).map(agent => `
    <button class="af-card afp-person" data-action="afp-agent" data-value="${esc(agent.id)}">
      ${agentSummary(ctx,agent)}
    </button>`);
  return `${heading(ctx,'Sub-agents')}
    <div class="af-stack">
      <div class="af-tabs" role="group" aria-label="Sub-agents">
        ${btn('afp-tab','agents','My Sub-agents','',`aria-pressed="${!reviewing}"`)}
        ${btn('afp-tab','applications','Applications' + (count ? ` <span class="menu-count">${count}</span>` : ''),'',`aria-pressed="${reviewing}"`)}
      </div>
      ${!reviewing ? `<div class="af-line afp-list-title"><h2>Team performance</h2><span class="af-muted">${monthLabel(af.now)}</span></div>` : ''}
      ${list.length ? list.join('') : empty(ctx, reviewing ? 'No applications yet' : 'No sub-agents yet')}
    </div>`;
}

function agentDetail(ctx) {
  const af = ctx.state.af;
  const agent = directAgents(af).find(user => user.id === ctx.pageParams.id);
  if (!agent) return unavailable(ctx);
  const history = af.db.statements.filter(s => s.agent === agent.id && s.status !== 'Estimated');
  const changes = [...agent.rates, ...agent.superseded || []].sort(byDate);
  return `${heading(ctx,'Sub-agent details')}
    <div class="af-stack">
      <div class="af-card afp-person">${agentSummary(ctx,agent,true)}</div>
      ${btn('afp-rate',agent.id,'Change Rate','ac-primary')}
      <section class="af-card">
        <h2>Rate history</h2>
        <dl>${changes.map(change => row(dayLabel(change.at),
          (change.replacedAt ? badge('Replaced') + ' ' : change.at > af.now ? badge('Scheduled','pending') + ' ' : '') + percent(change.rate))).join('')}</dl>
      </section>
      <section class="af-card">
        <h2>Commission history</h2>
        ${history.length ? history.map(s => `
          <button class="af-line afp-statement" data-action="afp-statement" data-value="${esc(s.id)}">
            <span>${monthLabel(monthStart(s.month))}<small>${esc(s.status)}</small></span>
            <strong>${money(s.amount)}</strong>${ctx.icon('chevron-right',16)}
          </button>`).join('') : '<p class="af-muted">No settled months yet</p>'}
      </section>
    </div>`;
}

function reviewDetail(ctx) {
  const af = ctx.state.af;
  const user = applications(af).find(u => u.id === ctx.pageParams.id);
  if (!user) return unavailable(ctx);
  const app = user.application;
  const member = directMembers(af).find(member => member.id === user.id);
  return `${heading(ctx,'Application details')}
    <div class="af-stack">
      <section class="af-card">
        ${status(user.status)}
        <dl>${row('Applied',stamp(app.at))}
          ${row('Contact Method',esc(app.method))}
          ${row('Contact Account',esc(app.account))}
          ${row('Promotion Channel',esc(app.channels.join(', ')))}
          ${row('Est. Monthly Referrals',esc(app.referrals))}
          ${row('Promotion URL',esc(app.url || '—'))}
          ${row('Additional Information',esc(app.notes || '—'))}
          ${app.rate != null ? row('Proposed Rate',percent(app.rate)) : ''}
          ${app.reason ? row('Rejection Reason',esc(app.reason)) : ''}
        </dl>
      </section>
      ${memberInfo(af,member)}
      ${user.status === pendingAgent ? `<div class="ac-two">
        ${btn('afp-reject',user.id,'Reject')}${btn('afp-approve',user.id,'Approve','ac-primary')}
      </div>` : ''}
    </div>`;
}

function rateOverlay(ctx, id, approving) {
  const af = ctx.state.af;
  const user = (approving ? applications(af) : directAgents(af)).find(user => user.id === id);
  if (!user || (approving && user.status !== pendingAgent)) return;
  const [min,max] = allowedRange(af.db,id);
  const current = rateAt(user,af.now);
  return {
    title:approving ? 'Approve application' : 'Change rate',
    body:`<form id="afp-rate" data-approve="${approving}" class="af-stack" novalidate>
      <dl>
        ${row(approving ? 'Member ID' : 'Agent ID',esc(approving ? user.memberId : user.id))}
        ${approving ? '' : row('Current Rate',percent(current))}
        ${row('Allowed Range',percent(min) + ' – ' + percent(max))}
        ${row('Effective Date',approving ? 'On platform approval' : dayLabel(nextMonth(af.now)))}
      </dl>
      <label class="afp-field">${approving ? 'Commission Rate' : 'New Rate'}
        <span class="afp-percent"><input name="rate" class="af-input" inputmode="decimal" type="text" maxlength="12"
          data-min="${min}" data-max="${max}" required aria-describedby="afp-error-rate"><span>%</span></span>
        ${errorLine('rate')}
      </label>
      ${approving ? '<p class="af-muted">S Bet will review this application next.</p>' : scheduledRate(user, af.now)}
      <button type="submit" class="ac-primary">${approving ? 'Confirm Approval' : 'Confirm Change'}</button>
    </form>`,
  };
}

function rateError(input) {
  const {min,max} = input.dataset;
  const value = input.value.trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return 'Enter a rate with up to two decimal places.';
  if (Number(value) < Number(min) || Number(value) > Number(max)) {
    return `Enter a rate from ${percent(min)} to ${percent(max)}.`;
  }
  return '';
}

export function renderPeople(ctx) {
  const {page,af} = ctx.state;
  if (af.me.status !== 'Approved') return page === 'af-apply' ? applyPage(ctx) : applicationProgress(ctx);
  const draw = {'af-members':memberList,'af-member':memberDetail,'af-agents':agentList,'af-agent':agentDetail,'af-review':reviewDetail}[page];
  return draw?.(ctx) || unavailable(ctx);
}

export function peopleOverlay(type, params, ctx) {
  if (type === 'afp-kyc') return {title:'Verification required', body:kycBody(ctx)};
  const af = ctx.state.af;
  const unavailable = {title:'Affiliate',body:'This action is unavailable.'};
  if (af.me.status !== 'Approved') return unavailable;
  const {id} = params;
  switch (type) {
    case 'afp-definitions': return {title:'Member definitions',body:definitions()};
    case 'afp-member-filters': return {title:'Filters',body:memberFilters(ctx)};
    case 'afp-invite': {
      const member = directMembers(af).find(m => m.id === id);
      if (!member || af.db.users[id]?.invited || af.db.users[id]?.accepted || af.db.users[id]?.application) return unavailable;
      return {title:'Invite as Agent',body:`<div class="af-stack">
        <p>Send an invitation to <strong>${esc(member.id)}</strong> to apply as your sub-agent?</p>
        <div class="ac-two">${btn('close','','Cancel')}${btn('afp-send',id,'Send Invite','ac-primary')}</div>
      </div>`};
    }
    case 'afp-rate': case 'afp-approve': return rateOverlay(ctx,id,type === 'afp-approve') || unavailable;
    case 'afp-reject': {
      if (!applications(af).some(u => u.id === id && u.status === pendingAgent)) return unavailable;
      return {title:'Reject application',body:`<form class="af-stack" id="afp-reject" novalidate>
        <label class="afp-field">Reason for rejection
          <textarea class="af-input" name="reason" required rows="3" maxlength="240" aria-describedby="afp-error-reason"></textarea>
          ${errorLine('reason')}</label>
        <button class="ac-primary" type="submit">Confirm Rejection</button>
      </form>`};
    }
    default: return unavailable;
  }
}

function startApplication(ctx) {
  if (verified(ctx.state)) ctx.afGo('af-apply');
  else ctx.open('afp-kyc');
}

function refreshAfter(ctx, message) {
  ctx.afFilter({});
  showToast(message);
}

export function peopleAction(action, value, ctx, el) {
  switch (action) {
    case 'afp-apply': return startApplication(ctx);
    case 'afp-verify': return ctx.afSecurity('kyc-documents');
    case 'afp-respond': {
      const accept = value === 'accept';
      respondInvite(ctx.state,accept);
      ctx.refresh();
      if (accept) startApplication(ctx);
      else showToast('Invitation declined.');
      break;
    }
    case 'afp-send':
      inviteAgent(ctx.state,value);
      refreshAfter(ctx,'Invitation sent.');
      break;
    case 'afp-tab': ctx.updatePageParams({tab:value}); break;
    case 'afp-member': ctx.afGo('af-member',{id:value}); break;
    case 'afp-agent': ctx.afGo('af-agent',{id:value}); break;
    case 'afp-review': ctx.afGo('af-review',{id:value}); break;
    case 'afp-statement': ctx.afGo('af-statement',{id:value}); break;
    case 'afp-invite': case 'afp-rate': case 'afp-reject': case 'afp-approve':
      ctx.open(action,{id:value});
      break;
    case 'afp-reset': {
      const form = el.form;
      for (const date of form.querySelectorAll('input[type=date]')) {
        date.value = '';
        date.nextElementSibling.textContent = 'YYYY-MM-DD';
      }
      form.elements.link.value = '';
      for (const radio of form.querySelectorAll('input[type=radio][value=""]')) radio.checked = true;
      form.querySelector('.afp-error').textContent = '';
      break;
    }
  }
}

function handleDecision(form, ctx) {
  const {id} = ctx.params;
  const approving = form.dataset.approve === 'true';
  const reject = form.id === 'afp-reject';
  const name = reject ? 'reason' : 'rate';
  const input = form.elements[name];
  const value = input.value.trim();
  const message = reject ? (value ? '' : 'Enter a reason for rejection.') : rateError(input);
  fieldError(form,name,message);
  if (message) { input.focus(); return; }
  try {
    if (reject) reviewApplication(ctx.state,id,false,null,value);
    else if (approving) reviewApplication(ctx.state,id,true,Number(value));
    else changeRate(ctx.state,id,Number(value));
    form.querySelector('[type=submit]').disabled = true;
    refreshAfter(ctx,reject ? 'Application rejected.' : approving ? 'Sent for platform review.' : 'Rate change scheduled.');
  } catch (error) {
    fieldError(form,name,error.message);
    input.focus();
  }
}

export function mountPeople(root, ctx) {
  const application = root.querySelector('#afp-application');
  if (application) {
    application.oninput = event => {
      if (application.querySelector('#afp-error-' + event.target.name)) fieldError(application,event.target.name);
    };
    application.onchange = () => ctx.updatePageParams({draft:readApplication(application)},{render:false});
    application.onsubmit = event => {
      event.preventDefault();
      apply(application,ctx);
    };
  }
  const search = root.querySelector('#afp-search');
  if (search) search.oninput = () => {
    ctx.updatePageParams({search:search.value},{render:false});
    root.querySelector('#afp-list').innerHTML = memberResults(ctx,search.value);
  };
  const filter = root.querySelector('#afp-filters');
  if (filter) filter.oninput = event => {
    const field = event.target;
    if (field.type === 'date') {
      field.nextElementSibling.textContent = field.value || 'YYYY-MM-DD';
      filter.querySelector('.afp-error').textContent = '';
    }
  };
  if (filter) filter.onsubmit = event => {
    event.preventDefault();
    const filters = Object.fromEntries(new FormData(filter));
    const date = filter.querySelector('input[type=date]:invalid');
    if (date) {
      filter.querySelector('.afp-error').textContent = 'Choose a valid date up to today.';
      date.focus();
      return;
    }
    if (filters.from && filters.to && filters.to < filters.from) {
      filter.querySelector('.afp-error').textContent = 'The end date must be on or after the start date.';
      filter.elements.to.focus();
      return;
    }
    ctx.afFilter({filters});
  };
  const decision = root.querySelector('#afp-rate, #afp-reject');
  if (decision) {
    const rate = decision.elements.rate;
    decision.oninput = () => {
      if (rate) fieldError(decision,'rate',rateError(rate));
      else fieldError(decision,'reason');
    };
    decision.onsubmit = event => {
      event.preventDefault();
      handleDecision(decision,ctx);
    };
  }
}
