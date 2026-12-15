import {setStepTitle} from './back-button.js';
import {escapeText as esc, formatPesoAmount as peso} from './html.js';
import {rewardNow} from './reward-ledger.js';
import {showToast} from './toast.js';
import {bonusOrderId, transferOrderId} from './transaction-ids.js';
import {calendarBounds, dateRangeLabel, dayMs, manilaOffset, mountTransactionCalendar} from './transaction-calendar.js';

export {bonusOrderId};
const tabs = ['Deposits', 'Withdrawals', 'Bonuses', 'Other'];
const statuses = {
  Deposits:['Completed','Processing','Cancelled'],
  Withdrawals:['Under Review','Processing','Completed','Cancelled','Failed','Rejected','Refunded'],
};
const types = {
  Bonuses:['Promotion','VIP','Task','Referral Bonus','Referral Commission'],
  Other:['Manual Adjustment','Commission Received','Commission Paid'],
};
const sampleNow = Date.now();
const presets = [
  ['1','Past 24 Hours'], ['7','Past 7 Days'], ['30','Past 30 Days'], ['60','Past 60 Days'],
];
const timestamp = new Intl.DateTimeFormat('en-PH', {
  dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Manila',
});
const legacyChannels = {'SB-0412':'GCash', 'SB-0408':'Maya', 'SB-0417':'GCash'};
const statusTones = {
  Completed:'success', Processing:'pending', 'Under Review':'review', Cancelled:'danger',
  Failed:'danger', Rejected:'danger', Refunded:'success',
};

// The last flag selects historical orders to feature in the demo inbox.
const examples = [
  ['Deposits','GCash',0.15,500,'Completed',true],
  ['Deposits','Maya',2,1000,'Processing'],
  ['Deposits','GCash',4,250,'Processing'],
  ['Deposits','QR Ph',5,500,'Cancelled'],
  ['Deposits','Maya',15,1600,'Completed'],
  ['Deposits','GCash',44,3000,'Completed'],
  ['Deposits','Maya',94,1000,'Completed',true],
  ['Deposits','GCash',720,2800,'Completed'],
  ['Withdrawals','Maya',0.25,600,'Under Review'],
  ['Withdrawals','GCash',1.5,350,'Processing'],
  ['Withdrawals','Maya',3,700,'Completed',true],
  ['Withdrawals','QR Ph',5,400,'Cancelled'],
  ['Withdrawals','GCash',27,800,'Completed'],
  ['Withdrawals','Maya',38,1000,'Completed'],
  ['Withdrawals','GCash',100,1500,'Completed'],
  ['Bonuses','Promotion',0.16,200,5],
  ['Bonuses','VIP',2.5,325],
  ['Bonuses','Task',4,80,3],
  ['Bonuses','Promotion',18,150],
  ['Bonuses','VIP',51,500],
  ['Other','Manual Adjustment',0.35,500,5,true],
  ['Other','Manual Adjustment',3.5,-200,null,true],
  ['Other','Manual Adjustment',20,150],
  ['Other','Manual Adjustment',52,-75],
  ['Withdrawals','GCash',0.65,1250,'Failed',true],
  ['Withdrawals','Maya',4.5,650,'Rejected',true],
  ['Withdrawals','GCash',11,900,'Refunded',true],
];

export function transactions(state, seedAt = state.inboxSeedAt ?? sampleNow) {
  const tasks = state.wagering ? [...state.wagering.active, ...state.wagering.history] : [];
  const creditedAt = new Map(tasks.map(task => [task.orderId, task.createdAt]));
  // New players have no example transactions unless a configured task references one.
  const samples = [];
  for (const [index, [tab, label, daysAgo, amount, detail, notify]] of examples.entries()) {
    const id = `SB-F${(index + 1).toString(16).toUpperCase().padStart(7,'0')}`;
    if ((state.scenario === 'new-player' || state.demoProfile?.sampleHistory === false) && !creditedAt.has(id)) continue;
    samples.push({id, tab, label, amount, at:creditedAt.get(id) ?? seedAt - daysAgo * dayMs,
      notify:notify && state.scenario !== 'new-player',
      ...(statuses[tab] ? {status:detail} : {multiplier:detail})});
  }
  const transfers = state.records.map(record => ({
    ...record, id:transferOrderId(record.id), label:record.channel || legacyChannels[record.id] || 'Unspecified',
    tab:record.kind === 'Withdrawal' ? 'Withdrawals' : 'Deposits',
    notify:record.status === 'Completed' || (record.kind === 'Withdrawal' && ['Failed','Rejected','Refunded'].includes(record.status)),
  }));
  const bonuses = (state.rewardView?.records || [])
    .filter(record => record.status === 'claimed' && (record.sourceType === 'Referral' || types.Bonuses.includes(record.sourceType)))
    .map(record => ({id:bonusOrderId(record.id), amount:record.amount, tab:'Bonuses',
      label:record.sourceType === 'Referral' ? record.sourceName : record.sourceType,
      referralId:record.sourceType === 'Referral' ? record.id : null,
      at:record.claimedAt, multiplier:record.multiplier}));
  const commissions = state.af?.me ? state.af.db.postings
    .filter(entry => entry.owner === state.af.me.id)
    .map(entry => ({
      ...entry, tab:'Other', label:entry.amount > 0 ? 'Commission Received' : 'Commission Paid',
      canViewStatement:state.af.me.status === 'Approved',
    })) : [];
  // Surface seeded orders from the same task book as the withdrawal screen.
  for (const task of tasks) {
    if (!task.orderId.startsWith('SB-D000000')) continue;
    samples.push({id:task.orderId, amount:task.amount, at:task.createdAt, ...(task.type === 'Deposit'
      ? {tab:'Deposits', label:'GCash', status:'Completed'}
      : {tab:'Bonuses', label:'Promotion', multiplier:task.multiplier})});
  }
  return [...commissions, ...transfers, ...bonuses, ...samples].sort((a,b) => b.at - a.at);
}

export function transactionParams(orderId) {
  return {transactions:{orderId}};
}

export async function copyOrderId(id) {
  try {
    await navigator.clipboard.writeText(id);
    showToast('Copied');
  } catch {
    showToast('Couldn’t copy. Try again.', {type:'error'});
  }
}

export function transactionFilter(label, name, options, value, icon) {
  const activeOption = value === 'range' ? 'custom' : value;
  const selected = value === 'range' ? 'Custom' : options.find(([key]) => key === value)?.[1] || label;
  return `<details class="tx-filter" data-filter="${name}">
    <summary aria-label="${label}: ${esc(selected)}"><span>${esc(selected)}</span>${icon('chevron-down',16)}</summary>
    <div class="tx-options" role="group" aria-label="${label} options">${options.map(([key, title]) =>
      `<button type="button" data-option="${esc(key)}" aria-pressed="${key === activeOption}">${esc(title)}${key === activeOption ? icon('check',16) : ''}</button>`).join('')}</div>
    </details>`;
}

function transactionCard(record, icon, selected) {
  const signed = record.tab === 'Other' ? (record.amount < 0 ? '−' : '+') : '';
  const withdrawal = record.tab === 'Withdrawals' && record.status !== 'Refunded';
  const direction = withdrawal || record.amount < 0 ? 'debit' : 'credit';
  return `<li class="tx-record"${selected ? ' aria-current="true"' : ''}>
    <div class="tx-record-head"><strong>${esc(record.label)}</strong>
      <strong data-direction="${direction}">${signed}${peso(Math.abs(record.amount))}</strong></div>
    <div class="tx-record-meta"><time datetime="${new Date(record.at).toISOString()}">${timestamp.format(record.at)}</time>
      ${record.status ? `<span class="tx-badge" data-tone="${statusTones[record.status] || ''}">${esc(record.status)}</span>` : ''}</div>
    ${record.statementId ? `<dl class="tx-commission">
      <div><dt>Balance before</dt><dd>${peso(record.before)}</dd></div>
      <div><dt>Balance after</dt><dd>${peso(record.after)}</dd></div>
      <div><dt>Agent ID</dt><dd>${esc(record.other ?? 'Platform')}</dd></div>
      <div><dt>Statement ID</dt><dd>${esc(record.statementId)}</dd></div>
    </dl>` : ''}
    ${record.multiplier || record.referralId ? `<div class="tx-record-meta">Wagering requirement: ${record.multiplier}×</div>` : ''}
    <div class="tx-order"><code title="${esc(record.id)}">${esc(record.id)}</code>
      <button class="icon-button" type="button" data-copy="${esc(record.id)}" aria-label="Copy Order ID ${esc(record.id)}">${icon('copy',17)}</button>
      ${record.canViewStatement ? `<button class="tx-reward-detail" type="button" data-action="aff-statement" data-value="${esc(record.statementId)}"
        aria-label="View statement ${esc(record.statementId)}">Statement</button>` : ''}
      ${record.referralId ? `<button class="tx-reward-detail" type="button" data-action="invite-detail" data-value="${esc(record.referralId)}"
        aria-label="View ${esc(record.label)} details for ${esc(record.id)}">Details</button>` : ''}</div>
    </li>`;
}

export function mountTransactions(root, ctx) {
  const page = root.closest('.personal-page');
  const heading = page.querySelector('h1');
  const scroller = page.closest('main');
  const now = rewardNow();
  const {earliest} = calendarBounds(now);
  let filters = {tab:tabs[0], label:'All', status:'All', time:'7', range:null, ...ctx.pageParams.transactions};
  let listTop = 0;
  let calendar = false;
  let appliedRange;

  function save(patch) {
    filters = {...filters, orderId:null, ...patch};
    ctx.updatePageParams({transactions:filters}, {render:false});
  }
  function drawList(focus) {
    calendar = false;
    setStepTitle(heading, ctx.icon, 'Transactions');
    const records = transactions(ctx.state);
    const linked = filters.orderId && records.find(item => item.id === filters.orderId);
    if (linked) {
      const {today} = calendarBounds(linked.at);
      filters = {...filters, tab:linked.tab, label:'All', status:'All', time:'range', range:[today, today]};
    }
    const {tab, label, status, time, range} = filters;
    const current = rewardNow();
    const items = records.filter(item =>
      item.tab === tab && item.at >= earliest - manilaOffset && item.at <= current);
    const labels = types[tab] || [...new Set(items.map(item => item.label))].sort();
    const options = (values, label) => [['All', 'All ' + label], ...values.map(value => [value,value])];
    const [start, end] = time === 'range' ? range : [now - Number(time) * dayMs, null];
    const matches = items.filter(item =>
      (label === 'All' || item.label === label) &&
      (status === 'All' || item.status === status) &&
      (time === 'range' ? item.at >= start - manilaOffset && item.at < end + dayMs - manilaOffset : item.at >= start));
    // Keep the linked order visible even on a day with several transactions.
    if (linked) matches.sort((a, b) => Number(b === linked) - Number(a === linked));
    const timeOptions = [...presets, ['custom', time === 'range' ? dateRangeLabel(range) : 'Custom Range']];
    root.innerHTML = `<div class="tx-controls">
      <div class="tx-tabs" role="group" aria-label="Transaction categories">${tabs.map(name =>
        `<button type="button" data-tx-tab="${name}" aria-pressed="${tab === name}">${name}</button>`).join('')}</div>
      <div class="tx-filters">
        ${transactionFilter(types[tab] ? 'Type' : 'Channel','label',options(labels, types[tab] ? 'Type' : 'Channel'),label,ctx.icon)}
        ${statuses[tab] ? transactionFilter('Status','status',options(statuses[tab], 'Status'),status,ctx.icon) : ''}
        ${transactionFilter('Time','time',timeOptions,time,ctx.icon)}
      </div></div>
      <div class="tx-scroll tx-results" aria-label="${tab} transactions">
        ${matches.length ? `<ul>${matches.map(item => transactionCard(item,ctx.icon,item === linked)).join('')}</ul>`
          : '<p role="status">No transactions found</p>'}
      </div>`;
    if (focus) scroller.scrollTop = listTop;
    root.querySelector(focus || ':focus')?.focus({preventScroll:true});
  }

  function showCalendar() {
    listTop = scroller.scrollTop;
    scroller.scrollTop = 0;
    calendar = true;
    const back = setStepTitle(heading, ctx.icon, 'Select time range', 'Back to Transactions');
    mountTransactionCalendar(root, {
      now, range:filters.range, icon:ctx.icon,
      onApply:range => {
        appliedRange = range;
        ctx.back();
      },
    });
    back.focus({preventScroll:true});
  }

  page.addEventListener('click', event => {
    for (const filter of root.querySelectorAll('.tx-filter[open]')) {
      if (!filter.contains(event.target)) filter.open = false;
    }
  });

  root.addEventListener('click', event => {
    const option = event.target.closest('[data-option]');
    if (option) {
      const name = option.closest('[data-filter]').dataset.filter;
      const value = option.dataset.option;
      if (value === 'custom') { ctx.openPersonalStep('calendar'); return; }
      listTop = 0;
      save({[name]:value});
      drawList(`[data-filter="${name}"] summary`);
      return;
    }
    const tab = event.target.closest('[data-tx-tab]');
    const copy = event.target.closest('[data-copy]');
    if (tab && filters.tab !== tab.dataset.txTab) {
      listTop = 0;
      save({tab:tab.dataset.txTab, label:'All', status:'All'});
      drawList('[aria-pressed="true"]');
    }
    if (copy) copyOrderId(copy.dataset.copy);
  });
  page.addEventListener('personalrefresh', () => {
    if (calendar) return;
    const detail = root.querySelector('.tx-reward-detail:focus')?.dataset.value;
    drawList();
    if (detail) root.querySelector(`.tx-reward-detail[data-value="${CSS.escape(detail)}"]`)?.focus({preventScroll:true});
  });
  page.addEventListener('personalstep', event => {
    if (event.detail === 'calendar') {
      showCalendar();
      return;
    }
    if (appliedRange) {
      listTop = 0;
      save({time:'range',range:appliedRange});
      appliedRange = undefined;
    }
    drawList('[data-filter="time"] summary');
  });
  page.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const filter = root.querySelector('.tx-filter[open]');
    if (!calendar && !filter) return;
    event.stopPropagation();
    event.preventDefault();
    if (filter) {
      filter.open = false;
      filter.querySelector('summary').focus();
    } else ctx.back();
  });
  drawList();
  if (ctx.personalStep === 'calendar') showCalendar();
}
