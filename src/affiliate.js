import {clearWalletPassword} from './auth-model.js';
import {renderFinance, financeAction, financeOverlay, mountFinance} from './affiliate-finance.js';
import {renderPeople, peopleAction, peopleOverlay, mountPeople} from './affiliate-people.js';
import {btn, heading, stamp, dayLabel, metric, money, row, badge} from './affiliate-ui.js';
import {payCommission, platformDecision, suspendAffiliate, saveLink, toggleLink} from './affiliate-model.js';
import {stats, period, monthKey, monthStart} from './affiliate-math.js';
import {escapeText as esc} from './html.js';
import {copyValue, copyInvite, shareInvite, inviteLink} from './invite-share.js';
import {showToast} from './toast.js';
import {setVerification} from './reward-ledger.js';
import {newVerification} from './kyc-model.js';

export const afPages = {affiliate:'overview','af-apply':'apply','af-links':'links','af-members':'members',
  'af-member':'member','af-agents':'agents','af-agent':'agent','af-review':'review','af-reports':'reports',
  'af-commission':'commission','af-statement':'statement'};
const financePages = ['af-commission','af-reports','af-statement'];
const day = 86400000;
const currentLink = (ctx,code) => ctx.state.af.me.links.find(item => item.code === code);
const textBtn = (action,value,label) => btn(action,value,label,'af-text');
const primary = (action,value,label) => btn(action,value,label,'ac-primary');

export function renderAffiliate(ctx,preview) {
  const {page,af} = ctx.state;
  const body = financePages.includes(page) ? renderFinance(ctx)
    : page === 'affiliate' && af.me.status === 'Approved' ? overview(ctx)
    : page === 'af-links' ? links(ctx) : renderPeople(ctx);
  return `<article class="wrap af-page">${body}
    ${preview ? btn('open','af-demo','Affiliate samples','local-preview-link') : ''}
  </article>`;
}
export function mountAffiliate(root,ctx) {
  root.querySelector('.af-select')?.addEventListener('change',event => ctx.updatePageParams({trend:event.target.value}));
  mountFinance(root,ctx);
  mountPeople(root,ctx);
  const form = root.querySelector('#af-link-form');
  if (form) form.addEventListener('submit',event => {
    event.preventDefault();
    const input = form.elements.linkName;
    try {
      const code = saveLink(ctx.state,input.value,ctx.params.code);
      showToast(ctx.params.code ? 'Link name updated.' : 'Link created.');
      ctx.afFilter({expandedLink:code});
    } catch (error) {
      form.querySelector('[role=alert]').textContent = error.message;
      input.setAttribute('aria-invalid','true');
      input.focus();
    }
  });
}
export function affiliateOverlay(type,params,ctx) {
  const panel = type.startsWith('afp-') ? peopleOverlay(type,params,ctx)
    : type.startsWith('aff-') ? financeOverlay(type,params,ctx) : localOverlay(type,params,ctx);
  const {title,body} = panel || {title:'Affiliate',body:'This item is unavailable.'};
  return {title,body:`<div class="af-page af-modal">${body}</div>`};
}
export async function affiliateAction(action,value,ctx,el) {
  try {
    if (action.startsWith('afp-')) return await peopleAction(action,value,ctx,el);
    if (action.startsWith('aff-')) return await financeAction(action,value,ctx,el);
    await localAction(action,value,ctx,el);
  } catch (error) { showToast(error.message,{type:'error'}); }
}
function demo(ctx) {
  if (!ctx.state.af) return {title:'Affiliate samples',body:btn('af-switch','affiliate-a','Master Agent A')};
  const {db,me} = ctx.state.af;
  const pending = me.status === 'Pending Platform Review';
  const platformBills = db.statements.filter(b => b.status === 'Pending Review' && b.agent === me.id);
  const users = Object.values(db.users).filter(u => u.key.startsWith('demo-') ? u.key === ctx.configuredAccount :
    u.scenario.startsWith('affiliate-') || u === me ||
    (u.scenario !== 'new-player' && (u.approvedAt || u.application)));
  const displayId = u => u.key === ctx.configuredAccount ? u.memberId : u.id;
  const label = u => u.status === 'None' ? (u.scenario === 'affiliate-basic' && !u.kycApproved ? 'KYC required' : u.invited ? 'Invited' : 'Member') :
    u.status === 'Approved' ? (u.parent ? 'Sub-agent' : 'Master Agent') + ' · ' + u.rate + '%' : u.status;
  const controls = `
    ${ctx.state.kyc.review !== 'approved' ? btn('af-kyc','','Approve identity check') : ''}
    ${pending ? `<div class="af-card af-stack">
      <h3>Platform Review</h3>
      <label>Initial rate (%)<input class="af-input" id="af-initial" type="number" step=".01" min="0" max="100" value="${me.parent ? me.application.rate : 40}" ${me.parent ? 'readonly' : ''}></label>
      ${primary('af-platform','approve','Approve Application')}
      <label>Rejection reason<input class="af-input" id="af-reason" value="We couldn’t verify the promotion channel." maxlength="240"></label>
      ${btn('af-platform','reject','Reject Application')}
    </div>` : ''}
    ${platformBills.map(b => primary('af-release',b.id,'Pay ' + esc(me.name) + ' · ' + b.month + ' · ' + money(b.amount))).join('')}`;
  return {title:'Affiliate samples',body:`<div class="af-stack af-demo">
    <div class="af-line"><strong>${esc(me.name)} · ${esc(displayId(me))}</strong>${badge(label(me))}</div>
    ${controls}
    <h3>Switch account</h3>
    <div class="ac-rows">${users.map(u => btn('af-switch',u.key === ctx.configuredAccount ? 'custom' : u.scenario,
      `<span class="ac-row-main"><strong>${esc(displayId(u))} · ${esc(u.name)}${u.parent ? ' ← ' + esc(u.parent) : ''}</strong><small>${esc(label(u))}</small></span>${u.id === me.id ? ctx.icon('check') : ctx.icon('chevron-right',16)}`,
      'ac-row','aria-pressed="' + (me.id === u.id) + '"')).join('')}</div>
    ${['affiliate-a','affiliate-b'].includes(me.scenario) && ctx.state.passwordsSet.wallet ? btn('af-unset','','Unset Sample Wallet Password') : ''}
    ${me.approvedAt ? btn('af-suspend','',me.status === 'Suspended' ? 'Restore Affiliate' : 'Suspend Affiliate') : ''}
    ${btn('open','preview','More Preview Settings')}
  </div>`};
}
async function demoAction(action,value,ctx,el) {
  const {state} = ctx;
  if (!el.closest('.af-demo') && action !== 'af-switch') return;
  if (action === 'af-switch') return ctx.afSwitch(value);
  if (action === 'af-platform') platformDecision(state,value === 'approve',document.querySelector('#af-initial').value,document.querySelector('#af-reason').value);
  if (action === 'af-release') {
    el.disabled = true;
    try { await payCommission(state,value,true); } finally { el.disabled = false; }
  }
  if (action === 'af-unset' && !clearWalletPassword(state)) throw new Error('This wallet already has a custom password.');
  if (action === 'af-suspend') suspendAffiliate(state);
  if (action === 'af-kyc') {
    setVerification(state,'approved');
    state.kyc = newVerification(state.scenario,'approved');
    state.accountRevision++;
  }
  ctx.refresh();
  ctx.close();
}
function localAction(action,value,ctx,el) {
  const {state} = ctx;
  const link = currentLink(ctx,value);
  switch (action) {
    case 'af-go': return ctx.afGo(value);
    case 'af-paid': return ctx.afGo('af-commission',{tab:'payments',status:'Pending Payment'});
    case 'af-agent-id': return copyValue(el,state.af.me.id,'Agent ID copied.');
    case 'af-copy-contact': return copyValue(el,value,'Contact copied.');
    case 'af-period': return ctx.updatePageParams({period:value});
    case 'af-point': return ctx.updatePageParams({point:Number(value)});
    case 'af-link-editor': return ctx.open('af-link-editor',{code:value});
    case 'af-toggle':
      if (!link) return;
      if (link.enabled) return ctx.open('af-disable',{code:value});
      toggleLink(state,value,true);
      showToast('Link enabled.');
      return ctx.refresh();
    case 'af-disable':
      toggleLink(state,value,false);
      showToast('Link disabled.');
      return ctx.afFilter({});
    case 'af-stats': return ctx.afGo('af-reports',{tab:'links',code:value});
    case 'af-expand': return ctx.updatePageParams({expandedLink:ctx.pageParams.expandedLink === value ? '' : value});
    case 'af-copy-code': case 'af-copy-link':
      if (link) return copyInvite(el,action.slice(8),state,value);
      break;
    case 'af-qr': if (link?.enabled) ctx.open('invite-qr',{code:value}); break;
    case 'af-share': if (link?.enabled) return shareInvite(ctx,el,value); break;
    case 'af-chart': {
      const chart = document.getElementById('af-trend');
      chart.scrollIntoView({block:'center'});
      chart.focus({preventScroll:true});
      break;
    }
    default: return demoAction(action,value,ctx,el);
  }
}

function localOverlay(type,{code},ctx) {
  if (type === 'af-demo') return demo(ctx);
  const {me,db} = ctx.state.af;
  if (me.status !== 'Approved') return;
  if (type === 'af-contact') {
    const parent = db.users[me.parent];
    if (!parent) return;
    const {method,account} = parent.application || {};
    return {title:'My Agent',body:`<div class="af-stack">
      <dl>${row('Agent',esc(parent.name))}${row('Agent ID',esc(parent.id))}
        ${account ? row(method,esc(account)) : ''}</dl>
      ${account ? btn('af-copy-contact',account,'Copy Contact') : btn('open','support','Contact Support')}
    </div>`};
  }
  if (type === 'af-rules') return {title:'Affiliate Rules',body:`<div class="af-stack af-rules">
    <h3>Team performance</h3>
    <p>Direct members and sub-agent teams count once each. Your own play is excluded. There’s no minimum number of valid members or time limit on contributions.</p>
    <h3>Monthly earnings</h3>
    <p>Team net profit is total wagers less payouts, promotion bonuses, VIP rewards, cashback and handling fees. Losses carry forward until fully offset.</p>
    <p>Your rate applies to positive profit left after prior losses. Your net commission is that amount less all payments due to direct sub-agents. It can be negative.</p>
    <h3>Settlement</h3>
    <p>Statements are issued at noon on the first of each month (PHT). S Bet reviews and pays master agents. Each agent pays their direct sub-agents in full from available cash. Commission has no wagering requirement.</p>
    <h3>Team changes</h3>
    <p>All links use your rate. New referrals start as members. On approval, an agent keeps their referral code, past earnings and all invited friends. Only activity from approval onward counts for the new team.</p>
    <p>Rate changes take effect next month. Contact support to discuss a transfer with the agents involved. Only the platform can change the team structure.</p>
    ${btn('open','support','Contact Support')}
  </div>`};
  const link = currentLink(ctx,code);
  if (code && !link) return;
  if (type === 'af-link-editor') {
    const title = link ? 'Edit Link Name' : 'Create Link';
    return {title,body:`<form class="af-stack" id="af-link-form">
      <label>Link Name<input class="af-input" name="linkName" maxlength="40" placeholder="e.g. Facebook group" value="${esc(link?.name)}" autocomplete="off"></label>
      <p role="alert"></p>
      <button class="ac-primary" type="submit">${link ? 'Save Changes' : title}</button>
    </form>`};
  }
  if (type === 'af-disable') return {title:'Disable Link?',body:`<div class="af-stack">
    <p><b>${esc(link.name)}</b> will stop accepting new referrals. Existing members, statistics and commission stay unchanged.</p>
    <div class="ac-two">${btn('close','','Cancel')}${primary('af-disable',code,'Disable Link')}</div></div>`};
}
const sum = bills => bills.reduce((value,b) => value + Math.round(b.amount * 100),0) / 100;
const trendLabels = {net:'Team Net Profit',newMembers:'New Members',amount:'Estimated Commission'};
const shortDate = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Manila'}).format;
function daily({db,me,now}) {
  const [from] = period('Last 7 Days',now);
  return Array.from({length:7},(_,i) => {
    const at = from + i * day;
    return {at,...stats(db,me.id,[at,Math.min(now + 1,at + day)])};
  });
}
function sparkline(series) {
  const values = series.map(s => s.amount);
  const min = Math.min(...values), span = Math.max(...values) - min;
  const points = values.map((v,i) => [4 + i * 18,span ? 42 - (v-min) / span * 34 : 26]);
  const line = points.map(pair => pair.join(',')).join(' ');
  return `<svg viewBox="0 0 116 54" aria-hidden="true">
    <defs><linearGradient id="af-line-fill" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".27"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <polygon points="4,54 ${line} 112,54" fill="url(#af-line-fill)"/>
    <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="112" cy="${points[6][1]}" r="3.5" fill="currentColor"/>
  </svg>`;
}
function trend(ctx,series) {
  const field = ctx.pageParams.trend || 'amount';
  const focus = ctx.pageParams.point ?? 6;
  const label = value => field === 'newMembers' ? value : money(value);
  const values = series.map(d => d[field]);
  const max = Math.max(0,...values), min = Math.min(0,...values);
  const scale = v => v / (max - min || 1) * 82;
  return `<section id="af-trend" tabindex="-1" class="af-card">
    <div class="af-line"><h2><label for="af-measure">Last 7 Days</label></h2>
      <select id="af-measure" class="af-select" aria-label="Trend metric">${Object.entries(trendLabels).map(([key,name]) =>
        `<option value="${key}" ${key === field ? 'selected' : ''}>${name}</option>`).join('')}</select>
    </div>
    <div class="af-line af-spot" aria-live="polite"><span>${dayLabel(series[focus].at)}</span><strong>${label(values[focus])}</strong></div>
    <div class="af-bars" style="--base:${scale(-min) + 5}px">${series.map((s,i) => btn('af-point',i,
      `<span><i style="height:${Math.max(2,Math.abs(scale(s[field])))}px" class="${s[field] < 0 ? 'negative' : ''}"></i></span>${shortDate(s.at).split(' ')[0]}`,
      '',`aria-label="${shortDate(s.at)} · ${label(s[field])}" aria-pressed="${focus === i}"`)).join('')}</div>
  </section>`;
}
function overview(ctx) {
  const {state,icon,pageParams} = ctx;
  const {db,me,now} = state.af;
  const children = Object.values(db.users).filter(u => u.parent === me.id);
  const applications = children.filter(u => u.status === 'Pending Agent Review').length;
  const bills = db.statements.filter(b => b.agent === me.id);
  const estimate = bills.find(b => b.month === monthKey(now));
  const payments = db.statements.filter(b => db.users[b.agent].parent === me.id && b.status === 'Pending Payment');
  const active = pageParams.period || 'This Month';
  const range = period(active,now);
  const team = stats(db,me.id,range);
  const series = daily(state.af);
  const pendingRate = me.rates.find(r => r.at > now);
  const start = monthStart(monthKey(now));
  const settlement = (now < start + day / 2 ? start : monthStart(monthKey(start + 32 * day))) + day / 2;
  const shortcuts = [
    ['links','link-2','Links',0,'Promotion Links'],['members','users-round','Members'],
    ['agents','network','Sub-agents',applications],['reports','chart-combined','Reports'],
    ['commission','coins','Commission',payments.length],
  ];
  return `${heading(ctx,'Affiliate',textBtn('open','af-rules','Rules'),false)}
    <div class="af-id af-line">
      <button class="af-user" data-action="af-agent-id" aria-label="Copy Agent ID" aria-description="${esc(me.name)} · ${esc(me.id)}">
        <strong>${esc(me.name)}</strong>${badge(me.parent ? 'Sub-agent' : 'Master Agent')}
        <span class="af-copy-id">Agent ID ${esc(me.id)}${icon('copy',14)}</span>
      </button>
      <div class="af-rate"><span>Commission Rate</span><strong>${me.rate}%</strong></div>
    </div>
    ${pendingRate || me.parent ? `<div class="af-line af-future"><span>${pendingRate ? pendingRate.rate + '% from ' + shortDate(pendingRate.at) : ''}</span>
      ${me.parent ? textBtn('open','af-contact','My Agent ' + icon('chevron-right',14)) : ''}</div>` : ''}
    <section class="af-card af-income" data-enter>
      <div class="af-line">
        <div class="af-hero-number"><span>Estimated Commission</span><strong>${money(estimate?.amount || 0)}</strong>
          <small>${new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'long',year:'numeric'}).format(now)}</small>
        </div>
        ${btn('af-chart','',sparkline(series),'af-spark','aria-label="View seven-day trend"')}
      </div>
      <dl class="af-grid">
        ${metric('My Net Commission',`<span class="${estimate?.netAmount < 0 ? 'af-negative' : ''}">${money(estimate?.netAmount || 0)}</span>`)}
        ${metric('Total Commission',money(sum(bills.filter(b => b.status === 'Paid'))))}
      </dl>
      <div class="af-settlement">
        ${btn('af-paid','',`<span>Pending Payment</span><strong>${money(sum(payments))}${icon('chevron-right',15)}</strong>`,'af-line')}
        <div class="af-line"><span>Next Settlement</span><b>${shortDate(settlement)} · 12:00 PHT</b></div>
      </div>
    </section>
    <nav class="af-actions" aria-label="Affiliate management">${shortcuts.map(([page,glyph,label,count,full]) =>
      btn('af-go','af-' + page,`<span>${icon(glyph,22)}${count ? '<b>' + count + '</b>' : ''}</span>${label}`,
        '',`aria-label="${full || label}${count ? ', ' + count + ' pending' : ''}"`)).join('')}</nav>
    <div class="af-stack">
      <section class="af-card af-team">
        <div class="af-line"><h2>Team Overview</h2>${textBtn('af-go','af-reports','Reports ' + icon('chevron-right',14))}</div>
        <div class="af-tabs" role="group" aria-label="Team period">${['Today','Yesterday','This Week','This Month'].map(label =>
          btn('af-period',label,label,'',`aria-pressed="${label === active}"`)).join('')}</div>
        <dl class="af-grid">
          ${metric('Total Members',team.registered)}${metric('New Members',team.newMembers)}
          ${metric('Valid Members',team.valid)}${metric('Active Members',team.active)}
          ${metric('Direct Sub-agents',children.filter(u => u.approvedAt && u.approvedAt < range[1]).length)}
          ${metric('Team Net Profit',`<span class="${team.net < 0 ? 'af-negative' : 'af-positive'}">${money(team.net)}</span>`)}
        </dl>
      </section>
      <section class="af-card af-quick">
        <div class="af-line"><h2>Default Link</h2>${textBtn('af-go','af-links','Manage Links')}</div>
        ${linkFields(ctx,me.links[0])}
      </section>
      ${trend(ctx,series)}
      ${state.inviteView?.records.length || state.inviteView?.friends.length ?
        btn('nav','invite-history','Referral Reward History' + icon('chevron-right',18),'af-card af-line af-history') : ''}
    </div>`;
}

function linkFields(ctx,link) {
  const {code,enabled} = link;
  const field = (type,label,text) => btn('af-copy-' + type,code,`<span><small>${label}</small><strong>${esc(text)}</strong></span>
    <span class="invite-copy-icon">${ctx.icon('copy',18)}${ctx.icon('check',18)}</span>`,'invite-field',`aria-label="Copy ${label}"`);
  return `<div class="ac-pane af-fields">
    ${field('link','Link',inviteLink(ctx.state,code))}
    ${field('code','Code',code)}
    ${enabled ? `<div class="invite-actions">${btn('af-qr',code,ctx.icon('qr-code',18) + ' QR Code')}${primary('af-share',code,'Share')}</div>`
      : `<div class="af-line">${badge('Disabled')}${textBtn('af-toggle',code,'Enable Link')}</div>`}
  </div>`;
}
function links(ctx) {
  const {db,me,now} = ctx.state.af;
  const openCode = ctx.pageParams.expandedLink ?? me.links[0].code;
  const order = [me.links[0],...me.links.slice(1).reverse()];
  return `${heading(ctx,'Promotion Links',textBtn('af-link-editor','','Create Link'))}
    <div class="af-stack">
    ${order.map(link => {
      const {name,code,createdAt,enabled} = link;
      const data = stats(db,me.id,[me.approvedAt,now+1],{code});
      const expanded = code === openCode;
      return `<section class="af-card af-link">
        ${btn('af-expand',code,`<strong>${esc(name)}</strong>${badge(enabled ? 'Enabled' : 'Disabled',enabled ? 'success' : '')}
          ${ctx.icon(expanded ? 'chevron-up' : 'chevron-down',18)}`,'af-line af-link-head',`aria-expanded="${expanded}"`)}
        ${expanded ? linkFields(ctx,link) : `<span class="af-muted">${esc(code)}</span>`}
        <dl class="af-counts">${metric('Registered',data.registered)}${metric('Depositing',data.depositing)}${metric('Valid',data.valid)}</dl>
        ${expanded ? `<div class="af-line af-created"><span>Created</span><time>${stamp(createdAt)} PHT</time></div>
          <div class="af-edit">${textBtn('af-link-editor',code,'Edit Name')}${enabled ? textBtn('af-toggle',code,'Disable') : ''}
          ${textBtn('af-stats',code,'View Statistics')}</div>` : ''}
      </section>`;
    }).join('')}</div>`;
}
