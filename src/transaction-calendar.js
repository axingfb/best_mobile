export const dayMs = 86400000;
export const manilaOffset = 8 * 3600000;
const monthName = new Intl.DateTimeFormat('en', {month:'long', year:'numeric', timeZone:'UTC'});
const dateName = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});

export function dateRangeLabel([start, end]) {
  return end == null || start === end ? dateName.format(start) : dateName.formatRange(start, end);
}

export function calendarBounds(now) {
  const today = Math.floor((now + manilaOffset) / dayMs) * dayMs;
  const date = new Date(today);
  const year = date.getUTCFullYear() - 3, month = date.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return {today, earliest:Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay))};
}

export function mountTransactionCalendar(container, {now, range, icon, onApply}) {
  const {today, earliest} = calendarBounds(now);
  const months = [];
  const date = new Date(today);
  for (let index = 0; ; index++) {
    const first = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - index, 1);
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - index + 1, 1);
    if (next <= earliest) break;
    months.push({first, next});
  }
  container.innerHTML = `
    <div class="tx-month-nav">
      <button class="icon-button" type="button" data-month-step="1" aria-label="Previous month">${icon('chevron-left',18)}</button>
      <strong class="tx-visible-month"></strong>
      <button class="icon-button" type="button" data-month-step="-1" aria-label="Next month">${icon('chevron-right',18)}</button>
    </div>
    <div class="tx-weekdays" aria-hidden="true">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => `<span>${day}</span>`).join('')}</div>
    <div class="tx-scroll tx-months" aria-label="Calendar months"></div>
    <div class="tx-calendar-actions"><button type="button" class="ac-primary" disabled>Apply</button></div>`;
  const scroll = container.querySelector('.tx-months');
  const visibleMonth = container.querySelector('.tx-visible-month');
  const prev = container.querySelector('[data-month-step="1"]');
  const next = container.querySelector('[data-month-step="-1"]');
  let [start, end] = range || [null, null];
  const apply = container.querySelector('.tx-calendar-actions button');
  let visibleIndex = 0;

  scroll.innerHTML = months.map(({first, next:nextMonth}) => {
    const days = [];
    for (let day = first; day < nextMonth; day += dayMs) {
      days.push(`<button type="button" data-day="${day}" aria-label="${dateName.format(day)}">${new Date(day).getUTCDate()}</button>`);
    }
    return `<section class="tx-month"><h3>${monthName.format(first)}</h3><div class="tx-days" style="--first-day:${new Date(first).getUTCDay() + 1}">${days.join('')}</div></section>`;
  }).join('');
  const sections = [...scroll.children];
  const cells = [...scroll.querySelectorAll('[data-day]')];

  function paintSelection() {
    apply.disabled = end == null;
    const pending = start != null && end == null;
    for (const cell of cells) {
      const day = Number(cell.dataset.day);
      const endpoint = day === start || day === end;
      cell.disabled = day < earliest || day > today || (pending && Math.abs(day - start) > 61 * dayMs);
      cell.classList.toggle('in-range', start != null && end != null && day > start && day < end);
      cell.setAttribute('aria-pressed', String(endpoint));
    }
  }
  function updateMonth() {
    const center = scroll.scrollTop + scroll.clientHeight / 2;
    visibleIndex = Math.max(0, sections.findLastIndex(section => section.offsetTop <= center));
    visibleMonth.textContent = monthName.format(months[visibleIndex].first);
    prev.disabled = visibleIndex === months.length - 1;
    next.disabled = visibleIndex === 0;
  }
  function goToMonth(index) {
    const section = sections[index];
    scroll.scrollTop = section.offsetTop + (section.offsetHeight - scroll.clientHeight) / 2;
    updateMonth();
  }
  scroll.addEventListener('scroll', updateMonth);
  prev.addEventListener('click', () => goToMonth(visibleIndex + 1));
  next.addEventListener('click', () => goToMonth(visibleIndex - 1));
  scroll.addEventListener('click', event => {
    const cell = event.target.closest('[data-day]');
    if (!cell || cell.disabled) return;
    const day = Number(cell.dataset.day);
    if (start == null || end != null) {
      start = day;
      end = null;
    } else {
      [start, end] = [Math.min(start, day), Math.max(start, day)];

    }
    paintSelection();
  });
  apply.addEventListener('click', () => { if (end != null) onApply([start, end]); });
  paintSelection();
  const selectedMonth = range ? months.findIndex(({first, next:nextMonth}) => start >= first && start < nextMonth) : 0;
  requestAnimationFrame(() => { if (scroll.isConnected) goToMonth(Math.max(0, selectedMonth)); });
}
