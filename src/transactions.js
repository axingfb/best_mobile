import {escapeText as esc} from './html.js';
import {showToast} from './toast.js';
import {calendarBounds, dateRangeLabel, dayMs, manilaOffset, mountTransactionCalendar} from './transaction-calendar.js';

const tabs = ['Deposits', 'Withdrawals', 'Bonuses', 'Other'];
const statuses = {
  Deposits:['Completed','Processing','Cancelled'],
  Withdrawals:['Under Review','Processing','Completed','Cancelled'],
};
const types = {Bonuses:['Promotion','VIP','Task'], Other:['Manual Adjustment']};
const sampleNow = Date.now();
const presets = [
  ['1','Past 24 Hours'], ['7','Past 7 Days'], ['30','Past 30 Days'], ['60','Past 60 Days'],
];
const currency = new Intl.NumberFormat('en-PH', {style:'currency', currency:'PHP', minimumFractionDigits:2});
const timestamp = new Intl.DateTimeFormat('en-PH', {
  dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Manila',
});
const legacyChannels = {'SB-0412':'GCash', 'SB-0408':'Maya', 'SB-0417':'GCash'};
const statusTones = {Completed:'success', Processing:'pending', 'Under Review':'review', Cancelled:'danger'};

const examples = [
  ['Deposits','GCash',0.15,500,'Completed'],
  ['Deposits','Maya',2,1000,'Processing'],
  ['Deposits','GCash',4,250,'Processing'],
  ['Deposits','QR Ph',5,500,'Cancelled'],
  ['Deposits','Maya',15,1600,'Completed'],
  ['Deposits','GCash',44,3000,'Completed'],
  ['Deposits','Maya',94,1000,'Completed'],
  ['Deposits','GCash',720,2800,'Completed'],
  ['Withdrawals','Maya',0.25,600,'Under Review'],
  ['Withdrawals','GCash',1.5,350,'Processing'],
  ['Withdrawals','Maya',3,700,'Completed'],
  ['Withdrawals','QR Ph',5,400,'Cancelled'],
  ['Withdrawals','GCash',27,800,'Completed'],
  ['Withdrawals','Maya',38,1000,'Completed'],
  ['Withdrawals','GCash',100,1500,'Completed'],
  ['Bonuses','Promotion',0.16,200,5],
  ['Bonuses','VIP',2.5,325],
  ['Bonuses','Task',4,80,3],
  ['Bonuses','Promotion',18,150],
  ['Bonuses','VIP',51,500],
  ['Other','Manual Adjustment',0.35,500,5],
  ['Other','Manual Adjustment',3.5,-200],
  ['Other','Manual Adjustment',20,150],
  ['Other','Manual Adjustment',52,-75],
];

function transactions(state) {
  const samples = examples.map(([tab, label, daysAgo, amount, detail], index) => ({
    id:`SB-F${(index + 1).toString(16).toUpperCase().padStart(7,'0')}`,
    tab, label, amount, at:sampleNow - daysAgo * dayMs,
    ...(statuses[tab] ? {status:detail} : {multiplier:detail}),
  }));
  const transfers = state.records.map(record => ({
    ...record, id:record.id.replace(/^SB-(\w{4})$/, 'SB-0000$1'), label:record.channel || legacyChannels[record.id] || 'Unspecified',
    tab:record.kind === 'Withdrawal' ? 'Withdrawals' : 'Deposits',
  }));
  const bonuses = (state.rewardView?.records || [])
    .filter(record => record.status === 'claimed' && types.Bonuses.includes(record.sourceType))
    .map(record => ({id:bonusOrderId(record.id), amount:record.amount, tab:'Bonuses', label:record.sourceType,
      at:record.claimedAt, multiplier:record.multiplier}));
  return [...transfers, ...bonuses, ...samples].sort((a,b) => b.at - a.at);
}

function bonusOrderId(key) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return 'SB-E' + (hash & 0xfffffff).toString(16).toUpperCase().padStart(7, '0');
}

function field(label, name, options, value, icon) {
  const activeOption = value === 'range' ? 'custom' : value;
  const selected = value === 'range' ? 'Custom' : options.find(([key]) => key === value)?.[1] || label;
  return `<details class="tx-filter" data-filter="${name}">
    <summary aria-label="${label}: ${esc(selected)}"><span>${esc(selected)}</span>${icon('chevron-down',16)}</summary>
    <div class="tx-options" role="group" aria-label="${label} options">${options.map(([key, title]) =>
      `<button type="button" data-option="${esc(key)}" aria-pressed="${key === activeOption}">${esc(title)}${key === activeOption ? icon('check',16) : ''}</button>`).join('')}</div>
    </details>`;
}

function transactionCard(record, icon) {
  const signed = record.tab === 'Other' ? (record.amount < 0 ? '−' : '+') : '';
  const direction = record.tab === 'Withdrawals' || record.amount < 0 ? 'debit' : 'credit';
  return `<li class="tx-record">
    <div class="tx-record-head"><strong>${esc(record.label)}</strong>
      <strong data-direction="${direction}">${signed}${currency.format(Math.abs(record.amount))}</strong></div>
    <div class="tx-record-meta"><time datetime="${new Date(record.at).toISOString()}">${timestamp.format(record.at)}</time>
      ${record.status ? `<span class="tx-badge" data-tone="${statusTones[record.status] || ''}">${esc(record.status)}</span>` : ''}</div>
    ${record.multiplier ? `<div class="tx-record-meta">Wagering requirement: ${record.multiplier}×</div>` : ''}
    <div class="tx-order"><code title="${esc(record.id)}">${esc(record.id)}</code>
      <button class="icon-button" type="button" data-copy="${esc(record.id)}" aria-label="Copy Order ID ${esc(record.id)}">${icon('copy',17)}</button></div>
    </li>`;
}

export function mountTransactions(root, ctx) {
  const page = root.closest('.personal-page');
  const heading = page.querySelector('h1');
  const back = page.querySelector('.sbet-back');
  const scroller = page.closest('main');
  const now = Date.now();
  const {earliest} = calendarBounds(now);
  let filters = {tab:tabs[0], label:'All', status:'All', time:'7', range:null, ...ctx.pageParams.transactions};
  let listTop = 0;
  let calendar = false;
  let appliedRange;

  function save(patch) {
    filters = {...filters, ...patch};
    ctx.updatePageParams({transactions:filters}, {render:false});
  }
  function drawList(focus) {
    calendar = false;
    heading.textContent = 'Transactions';
    back.setAttribute('aria-label', 'Back');
    const {tab, label, status, time, range} = filters;
    const items = transactions(ctx.state).filter(item =>
      item.tab === tab && item.at >= earliest - manilaOffset && item.at <= Date.now());
    const labels = types[tab] || [...new Set(items.map(item => item.label))].sort();
    const options = (values, label) => [['All', 'All ' + label], ...values.map(value => [value,value])];
    const [start, end] = time === 'range' ? range : [now - Number(time) * dayMs, null];
    const matches = items.filter(item =>
      (label === 'All' || item.label === label) &&
      (status === 'All' || item.status === status) &&
      (time === 'range' ? item.at >= start - manilaOffset && item.at < end + dayMs - manilaOffset : item.at >= start));
    const timeOptions = [...presets, ['custom', time === 'range' ? dateRangeLabel(range) : 'Custom Range']];
    root.innerHTML = `<div class="tx-controls">
      <div class="tx-tabs" role="group" aria-label="Transaction categories">${tabs.map(name =>
        `<button type="button" data-tx-tab="${name}" aria-pressed="${tab === name}">${name}</button>`).join('')}</div>
      <div class="tx-filters">
        ${field(types[tab] ? 'Type' : 'Channel','label',options(labels, types[tab] ? 'Type' : 'Channel'),label,ctx.icon)}
        ${statuses[tab] ? field('Status','status',options(statuses[tab], 'Status'),status,ctx.icon) : ''}
        ${field('Time','time',timeOptions,time,ctx.icon)}
      </div></div>
      <div class="tx-scroll tx-results" aria-label="${tab} transactions">
        ${matches.length ? `<ul>${matches.map(item => transactionCard(item,ctx.icon)).join('')}</ul>`
          : '<p role="status">No transactions found</p>'}
      </div>`;
    if (focus) scroller.scrollTop = listTop;
    root.querySelector(focus || ':focus')?.focus({preventScroll:true});
  }

  function showCalendar() {
    listTop = scroller.scrollTop;
    scroller.scrollTop = 0;
    calendar = true;
    heading.textContent = 'Select time range';
    back.setAttribute('aria-label', 'Back to Transactions');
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

  root.addEventListener('click', async event => {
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
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        showToast('Copied');
      } catch {
        showToast('Couldn’t copy. Try again.', {type:'error'});
      }
    }
  });
  page.addEventListener('personalrefresh', () => { if (!calendar) drawList(); });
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
