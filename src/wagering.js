import {formatPesoAmount as peso} from './html.js';
import {transactionFilter} from './transactions.js';

const types = [['all', 'All Types'], ...['Deposit', 'Bonus', 'Manual Adjustment'].map(type => [type, type])];
const date = new Intl.DateTimeFormat('en-PH', {
  dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Manila',
});

function summary(view, icon) {
  if (!view.remaining) return `<section class="wr-summary wr-cleared">
    ${icon('check-circle',20)}All wagering requirements cleared.
  </section>`;
  const progress = view.wagered / view.required * 100;
  return `<section class="wr-summary" aria-label="Wagering progress">
    <dl>
      <div><dt>Wagered</dt><dd>${peso(view.wagered)}</dd></div>
      <div><dt>Required</dt><dd>${peso(view.required)}</dd></div>
    </dl>
    <div class="wr-track" role="progressbar" aria-label="Overall wagering progress" aria-valuenow="${progress}">
      <span style="width:${progress}%"></span>
    </div>
  </section>`;
}

function card({type, status, createdAt, amount, multiplier}, icon) {
  return `<li class="wr-card" data-status="${status}">
    <div class="wr-value" role="group" aria-label="Amount and multiplier">
      <strong>${peso(amount)}</strong>
      <span class="wr-multiplier">× ${multiplier}</span>
    </div>
    <span class="wr-status">${status === 'Completed' ? icon('check-circle',14) : ''}${status}</span>
    <h3>${type}</h3>
    <time datetime="${new Date(createdAt).toISOString()}">${date.format(createdAt)}</time>
  </li>`;
}

export function mountWagering(root, ctx) {
  const {wagering} = ctx.state;
  const {active, history} = wagering;
  const page = root.closest('.personal-page');
  root.innerHTML = `${summary(wagering, ctx.icon)}
    <div class="wr-filter"></div>
    <div class="wr-active" aria-live="polite"></div>
    <details class="wr-history"${(ctx.pageParams.historyOpen ?? !active.length) ? ' open' : ''}>
      <summary>Wagering History${ctx.icon('chevron-down',18)}</summary>
      <p>Showing records from the last 3 months.</p>
      <div class="wr-past"></div>
    </details>`;
  const disclosure = root.querySelector('.wr-history');
  const filter = root.querySelector('.wr-filter');
  function drawList(type) {
    const list = (tasks, label, empty) => {
      const items = tasks.filter(task => type === 'all' || type === task.type);
      return items.length
        ? `<ul aria-label="${label}">${items.map(task => card(task, ctx.icon)).join('')}</ul>`
        : `<p class="wr-empty">${empty}</p>`;
    };
    filter.innerHTML = transactionFilter('Type', 'type', types, type, ctx.icon);
    root.querySelector('.wr-active').innerHTML = active.length ? list(active, 'Active requirements', 'No active requirements for this type.') : '';
    root.querySelector('.wr-past').innerHTML = list(history, 'Past requirements', 'No wagering history found.');
  }
  disclosure.addEventListener('toggle', () => {
    if (root.isConnected && disclosure.open !== (ctx.pageParams.historyOpen ?? !active.length)) {
      ctx.updatePageParams({historyOpen:disclosure.open}, {render:false});
    }
  });
  page.addEventListener('click', event => {
    if (!filter.contains(event.target)) filter.firstElementChild.open = false;
    const option = event.target.closest('[data-option]');
    if (option) {
      const type = option.dataset.option;
      ctx.updatePageParams({wageringType:type}, {render:false});
      drawList(type);
      filter.querySelector('summary').focus({preventScroll:true});
    }
  });
  page.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !filter.firstElementChild.open) return;
    event.stopPropagation();
    event.preventDefault();
    filter.firstElementChild.open = false;
    filter.querySelector('summary').focus();
  });
  drawList(ctx.pageParams.wageringType || 'all');
}
