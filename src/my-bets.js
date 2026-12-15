import {getGame} from './catalog.js';
import {escapeText as esc} from './html.js';
import {showToast} from './toast.js';

const pesos = new Intl.NumberFormat('en-PH', {style:'currency', currency:'PHP', minimumFractionDigits:2});
const manilaTime = new Intl.DateTimeFormat('en-PH', {dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Manila'});
const placed = Date.now();
const hour = 3600000;
const teams = {
  manila:['Manila',1], cebu:['Cebu',2],
  north:['North Harbor Athletic Club',3], south:['South Bay United',4],
  quezon:['Quezon City Comets',5], pasig:['Pasig Falcons',6],
};
const match = (sport, home, away, market, pick, odds, score, result) =>
  ({sport, teams:[teams[home],teams[away]], market, pick, odds, score, result});
const football = (pick, odds, score, result) =>
  match('Football','north','south','Match result',pick,odds,score,result);
const basketball = (pick, odds, score, result) =>
  match('Basketball','quezon','pasig','Game total',pick,odds,score,result);
const manila = (pick, odds, score, result) =>
  match('Football','manila','cebu','Match winner',pick,odds,score,result);

const blackjack = 'duel-duel-blackjack-beta';
const baccarat = 'stake-pragmatic-play-live-amazing-baccarat';
const slots = 'stake-pragmatic-play-sweet-bonanza-1000';
const casinoDemo = [
  {gameId:blackjack, stake:150, hours:1, result:'Active'},
  {gameId:slots, stake:50, hours:2, result:'Active'},
  {gameId:blackjack, stake:200, payout:500, hours:4, result:'Win', hands:[
    ['Dealer',19,['K♣','9♦']], ['Player',21,['A♠','J♥']],
  ]},
  {gameId:baccarat, stake:100, payout:0, hours:6, result:'Loss', hands:[
    ['Banker',9,['4♠','5♥']], ['Player',7,['2♦','5♣']],
  ]},
  {gameId:slots, stake:60, payout:0, hours:8, result:'Loss'},
  {gameId:'duel-le-bandit', stake:40, hours:2.5, result:'Active'},
  {gameId:'stake-pragmatic-play-gates-of-olympus-1000', stake:75, hours:3, result:'Active'},
  {gameId:'stake-pragmatic-play-sugar-rush-1000', stake:25, hours:3.5, result:'Active'},
  {gameId:'duel-le-bandit', stake:50, payout:125, hours:9, result:'Win'},
  {gameId:'stake-pragmatic-play-gates-of-olympus-1000', stake:75, payout:300, hours:11, result:'Win'},
  {gameId:'stake-pragmatic-play-sugar-rush-1000', stake:25, payout:0, hours:12, result:'Loss'},
];
const sportsDemo = [
  {hours:1, stake:100, legs:[football('Draw',3.25)]},
  {hours:2, stake:120, legs:[football('South Bay United',2.10,[0,1]), basketball('Over 178.5',1.80,[95,91],'Win'), manila('Manila',1.90)]},
  {hours:3, stake:80, legs:[manila('Cebu',2.20), basketball('Under 185.5',1.70), football('Draw',3.25)]},
  {hours:7, stake:100, result:'Loss', legs:[football('Draw',3.25,[2,1],'Loss')]},
  {hours:8, stake:100, result:'Win', legs:[basketball('Over 178.5',1.80,[95,91],'Win')]},
  {hours:9, stake:75, result:'Push', legs:[basketball('Over 180',1.90,[93,87],'Push')]},
  {hours:10, stake:50, result:'Win', legs:[football('North Harbor Athletic Club',1.75,[2,1],'Win'), basketball('Over 178.5',1.80,[95,91],'Win'), manila('Manila',1.90,[1,0],'Win')]},
];
const combinedOdds = legs => legs.reduce((odds, leg) => odds * leg.odds, 1);

function bets(state) {
  const samples = state.scenario === 'new-player' || state.demoProfile?.sampleHistory === false ? [] : [
    ...casinoDemo.map((bet, i) => ({...bet, id:'2606110010' + String(i).padStart(2,'0'), at:placed - bet.hours * hour})),
    ...sportsDemo.map((bet, i) => {
      const at = placed - bet.hours * hour;
      const odds = combinedOdds(bet.legs);
      const result = bet.result || 'Active';
      const payout = result === 'Loss' ? 0 : result === 'Push' ? bet.stake : Number((bet.stake * odds).toFixed(2));
      return {...bet, id:'26061100200' + i, result, payout, at, settledAt:at + 3 * hour};
    }),
  ];
  const journal = state.bets.map(bet => {
    const result = bet.status === 'Open' ? 'Active'
      : bet.status === 'Void' || bet.payout === bet.stake ? 'Push' : bet.payout > 0 ? 'Win' : 'Loss';
    const sports = bet.category === 'Sports';
    return {...bet, result, ...(sports && {legs:[manila(bet.pick, bet.odds, null, result === 'Active' ? null : result)]}),
      payout:result === 'Active' ? (sports ? bet.stake * bet.odds : null) : result === 'Push' ? bet.stake : bet.payout};
  });
  return [...samples,...journal].sort((a,b) => b.at - a.at);
}

const date = at => `<time datetime="${new Date(at).toISOString()}">${manilaTime.format(at)}</time>`;
const sportIcon = (sport, icon) => `<span class="bet-sport-icon" role="img" aria-label="${sport}" title="${sport}">${icon(({Football:'football', Basketball:'dock-sports'})[sport] || 'layers',17)}</span>`;
const badge = result => `<span class="bet-result" data-result="${result.toLowerCase()}">${result}</span>`;
const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
const cash = amount => amount == null ? '—' : pesos.format(amount);
const gameName = bet => getGame(bet.gameId)?.name || bet.name;

function copyId(id, icon) {
  return `<div class="bet-id"><span>Bet ID</span>
    <button type="button" class="bet-copy" data-action="copy-bet-id" data-value="${esc(id)}" aria-label="Copy Bet ID ${esc(id)}"><code title="${esc(id)}">${esc(id)}</code>${icon('copy',17)}</button></div>`;
}

function casinoCard(bet) {
  const name = esc(gameName(bet));
  return `<li class="bet-card bet-casino">
    <button type="button" class="bet-card-target" data-action="my-bet-details" data-value="${esc(bet.id)}" aria-label="View bet details for ${name}"></button>
    <header><button class="bet-game" type="button" data-action="my-bet-game" data-value="${esc(bet.gameId)}">${name}</button>${badge(bet.result)}${date(bet.at)}</header>
    <dl class="bet-stats">${stat('Stake',cash(bet.stake))}${stat('Payout',cash(bet.payout))}</dl>
  </li>`;
}

function legCard(leg) {
  return `<div class="bet-leg">
    <div class="bet-teams">${leg.teams.map(([name, mark], i) =>
      `<div class="bet-team"><img class="bet-crest" src="assets/sports/team-marks/team-${mark}.png" alt="" width="30" height="30">
        <strong>${name}</strong>${leg.score?.[i] != null ? `<b aria-label="Score ${leg.score[i]}">${leg.score[i]}</b>` : ''}</div>`).join('')}</div>
    <div class="bet-market"><small>${esc(leg.market)}</small><div><strong>${esc(leg.pick)}</strong><b>${leg.odds.toFixed(2)}</b></div></div>
  </div>`;
}

function sportsCard(bet, icon) {
  const parlay = bet.legs.length > 1, active = bet.result === 'Active';
  const sport = new Set(bet.legs.map(leg => leg.sport)).size > 1 ? 'Mixed sports' : bet.legs[0].sport;
  return `<li class="bet-card bet-sports">
    <header>${sportIcon(sport,icon)}${date(bet.at)}${badge(bet.result)}</header>
    <div class="bet-events">${legCard(bet.legs[0])}
      ${parlay ? `<div class="bet-parlay">
        <div class="bet-parlay-extra" id="bet-legs-${esc(bet.id)}" inert><div>${bet.legs.slice(1).map(legCard).join('')}</div></div>
        <button type="button" data-action="my-bet-parlay" aria-expanded="false" aria-controls="bet-legs-${esc(bet.id)}">${bet.legs.length} selections ${icon('chevron-down',17)}</button></div>` : ''}</div>
    <div class="bet-summary">${copyId(bet.id,icon)}
      <dl class="bet-stats">${parlay ? stat('Total odds',combinedOdds(bet.legs).toFixed(2)) : ''}
        ${stat('Stake',cash(bet.stake))}${stat(active ? 'Est. Payout' : 'Payout',cash(bet.payout))}
        ${!active ? stat('Settled at',date(bet.settledAt)) : ''}</dl>
    </div></li>`;
}

export function renderBetType(icon, betType = 'Casino') {
  return `<details class="tx-filter bet-type"><summary aria-label="Bet type: ${betType}"><span>${betType}</span>${icon('chevron-down',16)}</summary>
      <div class="tx-options">${['Casino','Sports'].map(type => `<button type="button" data-action="my-bet-type" data-value="${type}" aria-pressed="${betType === type}">${type}</button>`).join('')}</div>
    </details>`;
}

export function renderMyBets(ctx, params) {
  const {betType = 'Casino', betStatus = 'Settled'} = params;
  const selected = bets(ctx.state).filter(bet =>
    Boolean(bet.legs) === (betType === 'Sports') && (bet.result === 'Active') === (betStatus === 'Active'));
  return `<div class="my-bets">
    <div class="wallet-modes" role="group" aria-label="Bet status">${['Settled','Active'].map(status =>
      `<button type="button" class="wallet-mode" data-action="my-bet-status" data-value="${status}" aria-pressed="${betStatus === status}">${status}</button>`).join('')}</div>
    ${selected.length ? `<ul class="bet-list">${selected.map(bet => bet.legs ? sportsCard(bet,ctx.icon) : casinoCard(bet)).join('')}</ul>`
      : `<p class="bets-empty">No ${betStatus.toLowerCase()} bets</p>`}
  </div>`;
}

export function renderBetDetails(ctx, id) {
  const bet = bets(ctx.state).find(item => item.id === id && !item.legs);
  if (!ctx.state.loggedIn || !bet) return '<p>Bet unavailable</p>';
  const suitNames = {'♠':'spades','♣':'clubs','♥':'hearts','♦':'diamonds'};
  return `<div class="bet-detail">
    <div class="bet-detail-head"><h3>${esc(gameName(bet))}</h3><div>${date(bet.at)}${badge(bet.result)}</div>${copyId(bet.id,ctx.icon)}</div>
    <dl class="bet-stats">${stat('Stake',cash(bet.stake))}
      ${stat('Multiplier',bet.payout == null ? '—' : (bet.payout / bet.stake).toFixed(2) + '×')}
      ${stat('Payout',cash(bet.payout))}</dl>
    ${bet.hands ? `<div class="bet-hands">${bet.hands.map(([role, points, cards]) => `
      <section><h4>${role} <span>${points}</span></h4><div>${cards.map(card => {
        const suit = card.at(-1), rank = card.slice(0,-1);
        return `<span class="bet-playing-card" data-suit="${suit}" role="img" aria-label="${rank} of ${suitNames[suit]}"><b>${rank}</b><span>${suit}</span></span>`;
      }).join('')}</div></section>`).join('')}</div>` : ''}
  </div>`;
}

export async function copyBetId(id) {
  try {
    await navigator.clipboard.writeText(id);
    showToast('Copied');
  } catch {
    showToast('Couldn’t copy. Try again.', {type:'error'});
  }
}
