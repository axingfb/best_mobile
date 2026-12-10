import {games, getGame} from './catalog.js';
import {escapeText} from './html.js';
import {casinoWinSamples, formatWinPayout, demoWinThresholds, isCasinoFeedAuto, triggerCasinoSample} from './casino-wins.js';
import {visibleWinCard} from './card-wins.js';

const choices = {...casinoWinSamples, pair:'Two different jackpots'};
let selection = 'win';
let lastRecord;

export function renderWinSamples() {
  const options = Object.entries(choices).map(([key,label]) =>
    `<option value="${key}"${selection === key ? ' selected' : ''}>${label}</option>`).join('');
  const receipt = lastRecord ? `<p class="ac-caption" data-sample-id="${lastRecord.id}">Last sample · ${lastRecord.id}<br>
    ${escapeText(getGame(lastRecord.gameId).name)} · ${lastRecord.result}<br>Wager ${formatWinPayout(lastRecord.wager)} · Payout ${formatWinPayout(lastRecord.payout)}</p>` : '';
  return `<div class="ac-pane sample-picker">
    <button class="ac-row ac-toggle" role="switch" aria-checked="${isCasinoFeedAuto()}" data-action="sample-auto">
      <strong>Automatic settlements</strong><span class="ac-switch" aria-hidden="true"></span></button>
    <label>Settlement<select id="win-sample">${options}</select></label>
    <p class="ac-caption">Demo jackpot: ${demoWinThresholds.multiplier}× or ${demoWinThresholds.payout.toLocaleString('en-PH')} PHP payout.</p>
    <button class="ac-primary" data-action="sample-run">Run sample</button>${receipt}</div>`;
}

export function runWinSample(kind, main) {
  selection = kind;
  let id = visibleWinCard(main)?.dataset.value;
  if (kind === 'offscreen') {
    // Prefer a longer name so this fixture also exercises the compact banner layout.
    id = games.find(game => game.name.length >= 27 && !visibleWinCard(main,game.id))?.id;
  }
  if (kind === 'pair') {
    triggerCasinoSample('multiplier',id);
    lastRecord = triggerCasinoSample('payout',id);
  } else lastRecord = triggerCasinoSample(kind,id);
}
