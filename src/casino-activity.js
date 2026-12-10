import {escapeText} from './html.js';
import { icon } from './frame.js';

const players = [
  'BukoRush', 'LunaMae', 'KaiMoves', 'Sable', 'NeonMango', 'Calamansi',
  'RicoR', 'Amihan', 'JetLag', 'MintChip', 'Alon', 'SilverKey', 'LuzonKid',
  'CocoWave', 'Lynx', 'BlueFin', 'AyaSky', 'NovaP', 'QuietKoi', 'Atlas7',
  'BeeLine', 'DawnClub', 'EchoPin', 'Finch', 'GoldLeaf', 'Habi', 'Isla',
  'JunoRay', 'KiteBlue', 'Liko'
];
const phClock = {timeZone: 'Asia/Manila'};
const dateLabel = new Intl.DateTimeFormat('en-GB', {...phClock, day:'numeric', month:'short', year:'numeric'});
const digits = new Intl.NumberFormat('en-PH');
const peso = value => '₱' + digits.format(value);
const activity = {period:'Daily', page:1};
const now = Date.now();
const hour = 3600000;
const day = hour * 24;
const manilaOffset = 8 * hour;
const today = Math.floor((now + manilaOffset) / day) * day - manilaOffset;
const dailyCutoff = today + 20 * hour;
const dailyEnd = dailyCutoff > now ? dailyCutoff : dailyCutoff + day;
const localDate = new Date(now + manilaOffset);
const week = 7 * day;
const weekStart = today - ((localDate.getUTCDay() + 6) % 7) * day;
const leaderboardSize = 10, historySize = 4;
const periods = ['Daily','Weekly'];

function standings(pool, entrants) {
  const ordered = [...entrants].sort((a,b) => b.wagered - a.wagered);
  const count = ordered.length;
  const total = count * (count + 1) * (2 * count + 1) / 6;
  let cumulative = 0, allocated = 0;
  return ordered.map((entry,index) => {
    const weight = (count - index) ** 2;
    cumulative += weight;
    const throughRank = Math.round(pool * cumulative / total);
    const prize = throughRank - allocated;
    allocated = throughRank;
    return {...entry, rank:index + 1, share:100 * weight / total, prize};
  });
}
function tournament(period, name, pool, end, seed, count) {
  return Object.freeze({
    id:period.toLowerCase() + '-' + end, period, name, pool, end,
    rows:standings(pool, Array.from({length:count}, (_,i) => ({
      player:players[(i + seed) % players.length], wagered:Math.round((count - i) ** 1.7 * (83 + seed))
    })))
  });
}
const current = {
  Daily:tournament('Daily','Daily Sprint',25000,dailyEnd,3,30),
  Weekly:tournament('Weekly','Weekly Cup',75000,weekStart + week,11,30)
};
const past = [
  ...Array.from({length:10}, (_, i) => tournament('Daily','Daily Sprint',18000 + (i % 3) * 2500,dailyEnd - (i + 1) * day,4 + i,23)),
  ...Array.from({length:3}, (_, i) => tournament('Weekly','Weekly Cup',75000 + i * 5000,weekStart - i * week,18 + i,26)),
].sort((a, b) => b.end - a.end);

function choice(action, value, active, label = value) {
  return `<button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === active}">${label}</button>`;
}
function pager(action, page, count) {
  const make = (label, target, disabled, currentPage = false) =>
    `<button type="button" data-action="${action}" data-value="${target}"${disabled ? ' disabled' : ''}${currentPage ? ' aria-current="page"' : ''}>${label}</button>`;
  const first = Math.max(1, Math.min(page - 1, count - 2));
  const pages = Array.from({length:Math.min(3,count)}, (_, i) => first + i);
  return `<nav class="ca-pager" aria-label="Pagination">${make('First',1,page === 1)}${pages.map(i => make(i,i,false,i === page)).join('')}${make('Last',count,page === count)}</nav>`;
}
function clockParts(deadline) {
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  if (!remaining) return [];
  return [Math.floor(remaining / 86400),Math.floor(remaining / 3600) % 24,Math.floor(remaining / 60) % 60,remaining % 60]
    .map(value => String(value).padStart(2,'0'));
}
function countdown(deadline) {
  const values = clockParts(deadline);
  if (!values.length) return '<span class="ca-ended">Tournament ended</span>';
  return values.map((value, index) => `<span><b>${value}</b><small>${['Days','Hrs','Min','Sec'][index]}</small></span>`).join('');
}
function rankTable(event, page) {
  const rows = event.rows.slice((page - 1) * leaderboardSize, page * leaderboardSize);
  const ended = event.end <= Date.now();
  return `<table class="ca-ranks" aria-label="${event.name} rankings"><thead><tr><th>User</th><th>Wagered</th><th>Prize</th></tr></thead>
    <tbody>${rows.map(row => `<tr><td><span class="ca-place" data-rank="${row.rank}">${row.rank}</span> ${escapeText(row.player)}</td>
    <td>${peso(row.wagered)}</td><td><strong>${ended ? peso(row.prize) : row.share.toFixed(2) + '%'}</strong></td></tr>`).join('')}</tbody></table>`;
}
function currentBoard(ctx) {
  const fixture = current[activity.period];
  const start = activity.period === 'Daily' ? fixture.end - day : weekStart;
  const wagered = ctx.state.bets.filter(bet => bet.category !== 'Sports' && bet.status !== 'Void' && bet.at >= start && bet.at < fixture.end)
    .reduce((sum,bet) => sum + bet.stake,0);
  const event = ctx.state.loggedIn && wagered > 0
    ? {...fixture, rows:standings(fixture.pool, [...fixture.rows, {player:ctx.state.displayName, wagered}])} : fixture;
  return `<div class="ca-prize" data-event-id="${event.id}">
    <div class="ca-pool"><span>Prize Pool</span><strong>${peso(event.pool)}</strong></div>
    <div class="ca-clock" role="timer" aria-label="Time remaining" data-deadline="${event.end}">${countdown(event.end)}</div>
  </div>${ctx.state.loggedIn ? `<p class="ca-your-wager">Your wagered amount <strong>${peso(wagered)}</strong></p>` : ''}${rankTable(event,activity.page)}${pager('activity-board-page',activity.page,Math.ceil(event.rows.length / leaderboardSize))}`;
}
export function renderCasinoActivity(ctx) {
  return `<div class="casino-activity" data-casino-activity>
    <section class="ca-board" aria-labelledby="ca-board-title"><div class="ca-heading">
    <h2 id="ca-board-title">${icon('trophy',21)}Leaderboards</h2></div>
    <div class="ca-bar"><div class="ca-segments" role="group" aria-label="Leaderboard period">${Object.keys(current).map(period => choice('activity-period',period,activity.period)).join('')}</div>
    <button type="button" class="ca-history-open" data-action="activity-history">${icon('clock',17)}History</button></div>
    <div class="ca-standing">${currentBoard(ctx)}</div></section></div>`;
}

function tournamentHistory(params) {
  const period = params.period || 'Daily';
  const filtered = past.filter(event => event.period === period);
  const page = params.page || 1;
  const list = filtered.slice((page - 1) * historySize,page * historySize);
  return `<div class="ca-history"><div class="ca-history-periods" role="group" aria-label="History period">${periods.map(group => choice('activity-history-period',group,period)).join('')}</div>
    ${list.length ? `<div class="ca-history-list">${list.map(event => `<article class="ca-history-entry"><div><h3>${event.name}</h3><time>${dateLabel.format(event.end - 1)}</time></div>
    <div class="ca-history-pool"><small>Prize Pool</small><strong>${peso(event.pool)}</strong></div>
    <button type="button" data-action="activity-result" data-value="${event.id}" aria-label="View ${event.name} results, ${dateLabel.format(event.end - 1)}">View results ${icon('chevron-right',16)}</button></article>`).join('')}</div>
    ${pager('activity-history-page',page,Math.ceil(filtered.length / historySize))}` : '<p class="ca-empty">No completed tournaments for this period.</p>'}</div>`;
}
function tournamentResult(params) {
  const event = past.find(item => item.id === params.id);
  if (!event) return '<p class="ca-empty">Results unavailable.</p>';
  const page = params.page || 1;
  return `<div class="ca-result" data-event-id="${event.id}"><div class="ca-result-summary"><div><h3>${event.name}</h3><time>${dateLabel.format(event.end - 1)}</time></div>
    <div class="ca-history-pool"><small>Prize Pool</small><strong>${peso(event.pool)}</strong></div></div>
    ${rankTable(event,page)}${pager('activity-result-page',page,Math.ceil(event.rows.length / leaderboardSize))}</div>`;
}
export function activityOverlay(type, params) {
  if (type === 'casino-history') return {title:'Leaderboard History',body:tournamentHistory(params)};
  if (type === 'casino-results') return {title:'Leaderboard Results',body:tournamentResult(params)};
  return null;
}

function updateChoice(action, value) {
  document.querySelectorAll(`[data-action="${action}"]`).forEach(button => button.setAttribute('aria-pressed', String(button.dataset.value === value)));
}
export function activityAction(action, value, ctx) {
  switch (action) {
    case 'activity-period':
    case 'activity-board-page': {
      if (action === 'activity-period') {
        activity.period = value;
        activity.page = 1;
        updateChoice(action,value);
      } else {
        activity.page = Number(value);
      }
      const standing = document.querySelector('.ca-standing');
      standing.innerHTML = currentBoard(ctx);
      if (action === 'activity-board-page') standing.querySelector('[aria-current="page"]')?.focus({preventScroll:true});
      return true;
    }
    case 'activity-history': ctx.open('casino-history',{period:activity.period,page:1}); return true;
    case 'activity-history-period': ctx.updateOverlay({period:value,page:1}); return true;
    case 'activity-history-page':
    case 'activity-result-page': ctx.updateOverlay({page:Number(value)}); return true;
    case 'activity-result': ctx.open('casino-results',{id:value,page:1}); return true;
    default: return false;
  }
}
export function mountCasinoActivity(main, ctx) {
  if (!main.querySelector('[data-casino-activity]')) return () => {};
  function tick() {
    if (document.hidden) return;
    const timer = main.querySelector('.ca-clock');
    if (!timer) return;
    const end = Number(timer.dataset.deadline);
    const values = clockParts(end);
    if (!values.length) {
      if (!timer.querySelector('.ca-ended')) main.querySelector('.ca-standing').innerHTML = currentBoard(ctx);
    } else {
      timer.querySelectorAll('b').forEach((element,index) => {
        if (element.textContent !== values[index]) element.textContent = values[index];
      });
    }
  }
  tick();
  const interval = setInterval(tick, 500);
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',tick);
  return () => {
    clearInterval(interval);
    document.removeEventListener('visibilitychange',tick);
    window.removeEventListener('pageshow',tick);
  };
}
