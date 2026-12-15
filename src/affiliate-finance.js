import {escapeText as esc} from './html.js';
import {walletPasswordField} from './account-settings.js';
import {hasWalletPassword, verifyWalletPassword} from './auth-model.js';
import {showBrandLoading} from './loading.js';
import {showToast} from './toast.js';
import {transactionParams} from './transactions.js';
import {manilaOffset} from './transaction-calendar.js';
import {heading, money, stamp, badge, metric, row, btn} from './affiliate-ui.js';
import {availableCash, payCommission} from './affiliate-model.js';
import {monthStart, period, stats} from './affiliate-math.js';

const scopes = {overview:'Overview', direct:'Direct Members', subs:'Sub-agents', links:'Promotion Links'};
const ranges = ['Today','Yesterday','Last 7 Days','This Month','Last Month','Custom'];
const statuses = ['Estimated','Pending Review','Pending Payment','Paid','No Commission'];
const monthName = new Intl.DateTimeFormat('en-PH', {month:'long', year:'numeric', timeZone:'Asia/Manila'});
const monthLabel = month => monthName.format(monthStart(month));
const reportDate = new Intl.DateTimeFormat('en-GB',{year:'numeric', month:'short', day:'numeric',timeZone:'Asia/Manila'});
const dayKey = at => new Date(at + manilaOffset).toISOString().slice(0,10);
const profit = amount => `<span class="aff-profit" data-sign="${Math.sign(amount)}">${money(amount)}</span>`;
const amountLine = (label, amount) => row(label, money(amount));
const primary = (action, value, label) => btn(action, value, label, 'ac-primary');
const contact = () => btn('open', 'af-contact', 'Contact Agent', 'af-text');
const empty = (ctx, text) => `<div class="aff-empty" role="status">${ctx.icon('receipt', 28)}<p>${text}</p></div>`;
const lineItems = [
  ['Total Wager','wager'], ['Total Payout','payout'], ['Promotion Bonus','bonus'],
  ['VIP Rewards','vip'], ['Cashback','cashback'], ['Handling Fee','fee'],
];
const memberItems = [
  ['Registered Members','registered'], ['New Members','newMembers'], ['Depositing Members','depositing'],
  ['Valid Members','valid'], ['Active Members','active'],
];

function children({db,me}) {
  return Object.values(db.users).filter(user => user.parent === me.id && user.approvedAt);
}

function paymentStatus(status) {
  const tone = status === 'Paid' ? 'success' : status.startsWith('Pending') ? 'pending' : '';
  return badge(status,tone);
}

function profitLines(data) {
  return `<div class="aff-numbers">
    ${lineItems.map(([title, key]) => amountLine(title, key === 'wager' ? data[key] : -Math.abs(data[key]) || 0)).join('')}
    <div class="aff-subtotal">${row('Net Profit', profit(data.net))}</div>
  </div>`;
}

function reportBody(data, {member = false, compact = false} = {}) {
  const members = member ? '' : memberItems.filter(([, key]) => compact || key !== 'newMembers')
    .map(([label, key]) => row(label, data[key])).join('');
  return `<div class="aff-numbers">
      ${members}${amountLine('Deposit Amount', data.deposit)}${amountLine('Withdrawal Amount', data.withdrawal)}
    </div>`;
}

function reportSummary(data, title, label = 'Estimated Commission') {
  return `<section class="af-card aff-overview">
    <div class="af-line"><h2>${title}</h2><span class="af-muted">Platform view</span></div>
    <strong class="aff-total">${profit(data.net)}</strong>
    <div class="af-grid">${metric(label,money(data.amount))}${metric('New Members',data.newMembers)}</div>
  </section>`;
}

function disclosure(ctx, key, label, content) {
  const open = ctx.pageParams.expanded?.includes(key);
  return `<details class="aff-fold" data-aff-fold="${esc(key)}"${open ? ' open' : ''}>
      <summary>${label}${ctx.icon('chevron-down',16)}</summary>
      ${content}
    </details>`;
}

function breakdown(ctx, {key, title, secondary, data, member}) {
  return disclosure(ctx, key,
    `<span class="aff-label"><strong>${esc(title)}</strong><small>${esc(secondary)}</small></span>${profit(data.net)}`,
    `${reportBody(data, {member, compact:true})}${profitLines(data)}${amountLine('Estimated Commission', data.amount)}`);
}

function groupReports(ctx, tab, range) {
  const {db, me} = ctx.state.af;
  if (tab === 'links') return me.links.map(link => ({
    key:link.code, title:link.name, secondary:link.code + (link.enabled ? '' : ' · Disabled'),
    data:stats(db, me.id, range, {code:link.code}),
  }));
  if (tab === 'subs') return children(ctx.state.af).filter(agent => agent.approvedAt < range[1]).map(agent => ({
    key:agent.id, title:agent.name, secondary:'Agent ID ' + agent.id,
    data:stats(db, agent.id, range),
  }));
  if (tab === 'direct') return db.members
    .filter(m => m.parent === me.id && m.joinedAt < range[1] && (m.endedAt ?? Infinity) > range[0])
    .map(m => ({
      key:m.id, title:m.id, secondary:me.links.find(link => link.code === m.code)?.name ?? m.code, member:true,
      data:stats(db, me.id, range, {member:m.id}),
    }));
  return [];
}

function reports(ctx) {
  const {db, me, now} = ctx.state.af;
  const params = ctx.pageParams;
  const tab = Object.hasOwn(scopes,params.tab) ? params.tab : 'overview';
  const scope = ranges.includes(params.period) ? params.period : 'This Month';
  const range = period(scope, now, params.from, params.to);
  const [start,end] = range;
  const dates = reportDate.formatRange(start,end - 1);
  const selectedLink = tab === 'links' && me.links.find(link => link.code === params.code);
  const filters = `<div class="af-tabs aff-scopes" role="group" aria-label="Report type">
      ${Object.entries(scopes).map(([key,name]) => btn('aff-scope',key,name,'',`aria-pressed="${key === tab}"`)).join('')}
    </div>
    ${btn('open','aff-report-filters',
      `${ctx.icon('calendar',17)}<b>${scope}</b><span>${dates}</span>${ctx.icon('chevron-down',16)}`, 'aff-range')}
    ${selectedLink ? `<div class="af-line aff-selected"><strong>${esc(selectedLink.name)}</strong>
      ${btn('aff-scope','links','All Links','af-text')}</div>` : ''}`;
  const groups = selectedLink ? [] : groupReports(ctx, tab, range);
  const report = tab === 'subs'
    ? Object.fromEntries([...memberItems, ...lineItems, ['', 'deposit'], ['', 'withdrawal'], ['', 'net'], ['', 'amount']]
      .map(([, key]) => [key, groups.reduce((sum, item) => sum + Math.round(item.data[key] * 100), 0) / 100]))
    : stats(db, me.id, range, {direct:tab !== 'overview', code:selectedLink?.code});
  const label = tab === 'subs' ? 'Estimated Payable' : 'Estimated Commission';
  return `${heading(ctx, 'Reports')}<div class="af-stack aff-finance">
    ${filters}
    ${reportSummary(report,tab === 'overview' ? 'Team Net Profit' : 'Net Profit',label)}
    <div class="af-card aff-details">
      ${reportBody(report)}
      ${disclosure(ctx, 'revenue','<strong>Revenue &amp; Deductions</strong>',profitLines(report))}
    </div>
    ${tab !== 'overview' && !selectedLink ? `<h2 class="aff-section">${scopes[tab]}</h2>
      ${groups.length ? `<div class="af-card aff-groups">${groups.map(item => breakdown(ctx,item)).join('')}</div>`
        : empty(ctx, 'No results for this period')}` : ''}
    <p class="aff-note">Commission settles monthly on the team’s combined net profit after loss carryover.</p>
  </div>`;
}

function reportFilters(ctx) {
  const {now} = ctx.state.af;
  const {period:scope = 'This Month', from, to} = ctx.pageParams;
  const today = dayKey(now);
  return {title:'Report Period',body:`<div class="af-stack aff-preset">
    <div class="ac-two" role="group" aria-label="Report period">
      ${ranges.map(label => btn('aff-period',label,label,'ac-choice',`aria-pressed="${label === scope}"`)).join('')}
    </div>
    <div class="af-stack aff-custom"${scope === 'Custom' ? '' : ' hidden'}>
      <label>Start Date<input class="af-input" type="date" name="from" max="${today}" value="${esc(from || today)}"></label>
      <label>End Date<input class="af-input" type="date" name="to" max="${today}" value="${esc(to || today)}"></label>
      <p role="alert" hidden></p>
      ${primary('aff-range-apply','','Apply')}
    </div></div>`};
}

function applyRange(ctx, el) {
  const panel = el.closest('.aff-custom');
  const from = panel.querySelector('[name=from]');
  const to = panel.querySelector('[name=to]');
  const invalid = !from.value || !from.validity.valid ? from
    : !to.value || !to.validity.valid || to.value < from.value ? to : null;
  if (invalid) {
    const warning = panel.querySelector('[role=alert]');
    warning.hidden = false;
    warning.textContent = !invalid.value ? 'Select both dates.' : invalid.value > to.max ?
      'Choose today or an earlier date.' : 'End date must be on or after the start date.';
    invalid.focus();
    return;
  }
  ctx.afFilter({period:'Custom',from:from.value,to:to.value,expanded:[]});
}

// Scope both list and deep links. A stale browser history entry must never
// expose a sibling's, parent's or indirect sub-agent's statement.
function visibleStatements(af) {
  const {db, me} = af;
  if (me.status !== 'Approved') return [];
  const visible = new Set([me.id, ...children(af).map(user => user.id)]);
  return db.statements.filter(item => visible.has(item.agent));
}

function statementsFor(af, payments) {
  return visibleStatements(af).filter(item => (item.agent !== af.me.id) === payments)
    .sort((a,b) => b.month.localeCompare(a.month) || a.agent.localeCompare(b.agent));
}

function statementById(af, id) {
  return visibleStatements(af).find(item => item.id === id);
}

function payable(af, statement) {
  return statement?.status === 'Pending Payment' && statement.amount > 0 &&
    af.db.users[statement.agent]?.parent === af.me.id;
}

function posting(af, id) {
  return af.db.postings.find(entry => entry.owner === af.me.id && entry.statementId === id);
}

function unavailable(ctx) {
  return empty(ctx, 'Statement unavailable');
}

function statementCard(ctx, item) {
  const {af} = ctx.state;
  const payments = item.agent !== af.me.id;
  const person = af.db.users[item.agent];
  const title = payments ? esc(person.name) : monthLabel(item.month);
  const description = payments ? `ID ${esc(person.id)} · ${monthLabel(item.month)}` : esc(item.id);
  return `<li class="af-card aff-bill">
    ${btn('aff-statement',item.id,`
      <span class="aff-label"><strong>${title}</strong><small>${description}</small></span>
      <span class="aff-label aff-right"><strong>${money(item.amount)}</strong>${paymentStatus(item.status)}</span>
      ${ctx.icon('chevron-right',16)}`, 'aff-bill-button')}
    ${payable(af,item) ? primary('aff-pay',item.id,'Pay Commission') : ''}
  </li>`;
}

function commission(ctx) {
  const {af} = ctx.state;
  const {me} = af;
  const {tab, month, status, agent} = ctx.pageParams;
  const payments = tab === 'payments';
  const statements = statementsFor(af,payments);
  const bills = statements.filter(item => (!month || item.month === month) &&
    (!status || item.status === status) && (!agent || item.agent === agent));
  const total = (...allowed) => bills.reduce((sum,item) => sum +
    (allowed.includes(item.status) ? Math.round(item.amount * 100) : 0), 0) / 100;
  const review = total('Pending Review');
  const pending = total('Pending Payment');
  const filterText = [month && monthLabel(month), agent && 'Agent ID ' + esc(agent), status && esc(status)].filter(Boolean).join(' · ');
  const contactButton = !payments && me.parent ? contact() : '';
  const outstanding = statementsFor(af,true).filter(item => payable(af,item)).length;
  return `${heading(ctx,'Commission',contactButton)}<div class="af-stack aff-finance">
    <div class="af-tabs aff-tabs" role="group" aria-label="Commission type">
      ${btn('aff-tab','mine','My Commission','',`aria-pressed="${!payments}"`)}
      ${btn('aff-tab','payments',`Sub-agent Payments${outstanding ? `<span class="menu-count">${outstanding}</span>` : ''}`,
        '',`aria-pressed="${payments}"`)}
    </div>
    <section class="af-card aff-overview">
      <h2>Statement Total</h2>
      <strong class="aff-total">${money(total('Paid','Pending Payment','Pending Review'))}</strong>
      <div class="af-grid">
        ${metric('Pending Payment',`<span${pending ? ' class="aff-due"' : ''}>${money(pending)}</span>`)}
        ${metric('Paid',money(total('Paid')))}
      </div>
      ${review ? `<div class="aff-subtotal">${amountLine('Pending Review',review)}</div>` : ''}
      ${bills.some(item => item.status === 'Estimated') ?
        `<div class="aff-subtotal">${amountLine('Estimate (excluded)',total('Estimated'))}</div>` : ''}
    </section>
    <div class="af-line aff-list-head"><h2 class="aff-section">Statements</h2>
      ${btn('open','aff-statement-filters',`${ctx.icon('sliders',16)}Filters`, 'aff-filter-button')}</div>
    ${filterText ? `<div class="af-line aff-selected"><span>${filterText}</span>${btn('aff-clear','','Clear','af-text')}</div>` : ''}
    ${bills.length ? `<ul class="aff-bills">${bills.map(item => statementCard(ctx,item)).join('')}</ul>`
      : empty(ctx, filterText ? 'No matching statements' : 'No statements yet')}
  </div>`;
}

function statementFilters(ctx) {
  const {af} = ctx.state;
  const {tab, month, agent, status} = ctx.pageParams;
  const payments = tab === 'payments';
  const actors = payments ? children(af) : [af.me];
  const months = [...new Set(statementsFor(af,payments).map(item => item.month))];
  const field = (label,name,options,value,all) => `<label>${label}<select class="af-input" name="${name}">
      <option value="">${all}</option>
      ${options.map(([key,caption]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(caption)}</option>`).join('')}
    </select></label>`;
  return {title:'Statement Filters',body:`<div class="af-stack aff-filters">
    ${field('Settlement Month','month',months.map(m => [m,monthLabel(m)]),month,'All Months')}
    ${field('Agent ID','agent',actors.map(user => [user.id, user.id + ' · ' + user.name]),agent,'All Agents')}
    ${field('Payment Status','status',statuses.map(value => [value,value]),status,'All Statuses')}
    <div class="ac-two">${btn('aff-reset','','Reset')}${primary('aff-apply','','Apply')}</div>
  </div>`};
}

function statement(ctx) {
  const {af} = ctx.state;
  const item = statementById(af,ctx.pageParams.id);
  const title = heading(ctx,'Statement Details');
  if (!item) return title + unavailable(ctx);
  const own = item.agent === af.me.id;
  const agent = af.db.users[item.agent];
  const receipt = posting(af,item.id);
  const action = payable(af,item) ? primary('aff-pay',item.id,'Pay Commission')
    : receipt ? btn('aff-transaction',item.id,'View Transaction')
    : own && af.me.parent ? contact() : '';
  return `${title}<div class="af-stack aff-finance">
    <section class="af-card aff-overview">
      <div class="af-line"><h2>Commission Amount</h2>${paymentStatus(item.status)}</div>
      <strong class="aff-total">${money(item.amount)}</strong>
      ${own ? `<div class="aff-personal">
        ${amountLine('Sub-agent Commissions',Math.round((item.amount - item.netAmount) * 100) / 100)}
        ${row('My Net Commission',profit(item.netAmount))}
      </div>` : ''}
      ${action}
    </section>
    <section class="af-card aff-data">
      ${row('Statement ID',esc(item.id))}${row('Settlement Period',monthLabel(item.month))}
      ${row('Agent',esc(agent.name))}${row('Agent ID',esc(item.agent))}
      ${row('Payment Status',esc(item.status))}
      ${row('Payment Time',item.paidAt ? stamp(item.paidAt) : '—')}
    </section>
    <h2 class="aff-section">Commission Calculation</h2>
    <div class="af-card aff-data">
      ${profitLines(item)}
      ${amountLine('Previous Loss Carryover',item.previous)}
      ${amountLine('Commissionable Profit',item.commissionable)}
      ${row('Commission Rate',item.rate + '%')}
      ${amountLine('Commission Amount',item.amount)}
      ${amountLine('Next Loss Carryover',item.next)}
    </div>
  </div>`;
}

function paymentDialog(ctx, {id, stage}) {
  const {state} = ctx;
  const {af} = state;
  const item = statementById(af,id);
  if (stage === 'success' && item?.status === 'Paid' && item.agent !== af.me.id && posting(af,id)) {
    return {title:'Payment Successful',body:`<div class="af-stack aff-receipt" role="status">
      ${ctx.icon('check-circle',44)}
      <strong class="aff-total">${money(item.amount)}</strong>
      <p>${esc(af.db.users[item.agent].name)} · ${monthLabel(item.month)}</p>
      <p class="af-muted">${esc(id)}</p>
      ${btn('aff-transaction',id,'View Transaction')}
      ${primary('close','','Done')}
    </div>`};
  }
  if (!payable(af,item)) return {title:'Pay Commission',body:unavailable(ctx)};

  const agent = af.db.users[item.agent];
  const cash = availableCash(state);
  const remaining = (Math.round(cash * 100) - Math.round(item.amount * 100)) / 100;
  const preview = `<div class="aff-payee">
    <span>${esc(agent.name)} · Agent ID ${esc(agent.id)}</span>
    <strong class="aff-total">${money(item.amount)}</strong>
  </div>`;
  if (remaining < 0 || stage !== 'password') {
    return {title:remaining < 0 ? 'Insufficient Balance' : 'Pay Commission',body:`<div class="af-stack">
      ${preview}
      <div class="af-card aff-data">
        ${row('Settlement Period',monthLabel(item.month))}
        ${row('Statement ID',esc(id))}
        ${amountLine('Available Cash',cash)}
        ${remaining < 0 ? row('Shortfall',`<span class="aff-due">${money(-remaining)}</span>`)
          : amountLine('Balance After Payment',remaining)}
      </div>
      <div class="ac-two">
        ${btn('back','','Cancel')}
        ${remaining < 0 ? primary('ac-transfer','Deposit','Deposit') : primary('aff-confirm',id,'Confirm')}
      </div>
    </div>`};
  }
  if (!hasWalletPassword(state)) {
    return {title:'Set Up Wallet Password',body:`<div class="af-stack">
      <p>Set a six-digit wallet password before paying commission.</p>
      ${primary('aff-security','','Set Up Password')}
    </div>`};
  }
  return {title:'Confirm Payment',body:`<form class="af-stack aff-pin" data-bill="${esc(id)}">
    ${preview}
    <div>${walletPasswordField()}</div>
    <button type="submit" class="ac-primary">Pay Commission</button>
    ${btn('aff-security','','Forgot Wallet Password?', 'af-text')}
  </form>`};
}

async function confirmPayment(ctx, form) {
  const {state} = ctx;
  const id = form.dataset.bill;
  const submit = form.querySelector('[type=submit]');
  if (submit?.disabled || !submit || ctx.params.stage !== 'password' || ctx.params.id !== id) return;
  const input = form.elements.walletPin;
  const warning = form.querySelector('[role=alert]');
  submit.disabled = true;
  try {
    await verifyWalletPassword(state,input.value);
  } catch (error) {
    if (!form.isConnected) return;
    warning.textContent = error.message;
    warning.hidden = false;
    input.setAttribute('aria-invalid','true');
    input.value = '';
    submit.disabled = false;
    input.focus();
    return;
  }
  if (!form.isConnected) return;
  form.classList.add('aff-processing');
  form.setAttribute('role','status');
  showBrandLoading(form, 'Processing payment');
  await new Promise(resolve => setTimeout(resolve, 800));
  if (!form.isConnected) return;
  try {
    await payCommission(state,id);
    if (form.isConnected) ctx.updateOverlay({stage:'success'}, {render:false});
  } catch (error) {
    showToast(error.message, {type:'error'});
    if (form.isConnected) ctx.updateOverlay({stage:'confirm'}, {render:false});
  }
  ctx.refresh();
}

export function renderFinance(ctx) {
  if (ctx.state.af?.me.status !== 'Approved') return '';
  switch (ctx.state.page) {
    case 'af-reports': return reports(ctx);
    case 'af-commission': return commission(ctx);
    case 'af-statement': return statement(ctx);
  }
}

export function financeOverlay(type,params,ctx) {
  if (ctx.state.af?.me.status !== 'Approved') return {title:'Affiliate',body:unavailable(ctx)};
  switch (type) {
    case 'aff-report-filters': return reportFilters(ctx);
    case 'aff-statement-filters': return statementFilters(ctx);
    case 'aff-pay': return paymentDialog(ctx,params);
  }
}

const clearFilters = {agent:'',month:'',status:''};
export function financeAction(action,value,ctx,el) {
  if (ctx.state.af?.me.status !== 'Approved') return;
  switch (action) {
    case 'aff-scope':
      ctx.updatePageParams({tab:value,code:null,expanded:[]});
      break;
    case 'aff-period':
      if (value !== 'Custom') ctx.afFilter({period:value,expanded:[]});
      else {
        const panel = el.closest('.aff-preset');
        for (const button of panel.querySelectorAll('[aria-pressed]')) button.setAttribute('aria-pressed',String(button === el));
        panel.querySelector('.aff-custom').hidden = false;
      }
      break;
    case 'aff-range-apply': applyRange(ctx,el); break;
    case 'aff-tab': ctx.updatePageParams({tab:value,...clearFilters}); break;
    case 'aff-clear': ctx.updatePageParams(clearFilters); break;
    case 'aff-reset': ctx.afFilter(clearFilters); break;
    case 'aff-apply': {
      const filters = [...el.closest('.aff-filters').querySelectorAll('select')].map(input => [input.name,input.value]);
      ctx.afFilter(Object.fromEntries(filters));
      break;
    }
    case 'aff-statement': ctx.afGo('af-statement',{id:value}); break;
    case 'aff-pay': ctx.open('aff-pay',{id:value}); break;
    case 'aff-confirm': ctx.updateOverlay({stage:'password'}); break;
    case 'aff-security': ctx.afSecurity('wallet'); break;
    case 'aff-transaction': {
      const receipt = posting(ctx.state.af,value);
      if (receipt) ctx.afGo('records',transactionParams(receipt.id));
      break;
    }
  }
}

export function mountFinance(root,ctx) {
  const form = root.querySelector('.aff-pin');
  if (form) {
    form.addEventListener('submit',event => {
      event.preventDefault();
      confirmPayment(ctx,form);
    });
    form.addEventListener('input',event => {
      event.target.removeAttribute('aria-invalid');
      form.querySelector('[role=alert]').hidden = true;
    });
  }
  for (const fold of root.querySelectorAll('[data-aff-fold]')) {
    fold.addEventListener('toggle', () => {
      if (!fold.isConnected) return;
      const expanded = [...root.querySelectorAll('[data-aff-fold][open]')].map(item => item.dataset.affFold);
      if (expanded.includes(fold.dataset.affFold) === Boolean(ctx.pageParams.expanded?.includes(fold.dataset.affFold))) return;
      ctx.updatePageParams({expanded}, {render:false});
    });
  }
}
