import {escapeText} from './html.js';
import {recordBet, resetVipDemoAccount, rewardNow, setRewardClock} from './reward-ledger.js';
import {vipScenarios} from './vip-config.js';

const february = Date.parse('2027-02-01T00:00:00+08:00');
const noon = Date.parse('2027-01-01T12:00:00+08:00');
const expiry = Date.parse('2027-01-16T12:00:00+08:00');
const manila = new Intl.DateTimeFormat('en-PH', {
  timeZone:'Asia/Manila', year:'numeric', month:'short', day:'numeric',
  hour:'numeric', minute:'2-digit', hour12:true,
});

const steps = {
  'vip-join': [{id:'join', label:'Settle ₱1 Slots', stake:1, category:'Slots'}],
  'vip-week': [
    {id:'silver-round', label:'Settle ₱800 Slots', stake:800, category:'Slots'},
    {id:'gold-round', label:'Settle ₱200 Slots', stake:200, category:'Slots'},
  ],
  'vip-restore': [
    {id:'month-end', label:'Close January', at:february},
    {id:'restore-bet', label:'Settle ₱100 Sports', stake:100, category:'Sports'},
  ],
  'vip-release': [
    {id:'release', label:'Advance to noon', at:noon},
    {id:'expiry', label:'Advance past claim expiry', at:expiry},
  ],
};

function nextStep(state) {
  return steps[state.scenario]?.find(step => step.at
    ? rewardNow() < step.at
    : !state.bets.some(bet => bet.id === 'VIP-DEMO-' + step.id));
}

export function renderVipSamples(ctx) {
  const {state} = ctx;
  const sample = vipScenarios.find(item => item.id === state.scenario);
  const options = vipScenarios.map(({id, title}) =>
    `<option value="${id}" ${sample?.id === id ? 'selected' : ''}>${escapeText(title)}</option>`).join('');
  const select = `<label class="vip-sample-label" for="vip-sample-account">VIP scenario</label>
    <select id="vip-sample-account"><option value="" disabled ${sample ? '' : 'selected'}>Choose a scenario</option>${options}</select>`;
  if (!sample) return `<div class="ac-pane vip-samples">${select}</div>`;
  const step = nextStep(state);
  const {tier, lifetimeXp, monthlyXp} = state.vipView;
  const level = tier === 'none' ? 'Non-VIP' : tier[0].toUpperCase() + tier.slice(1);
  return `<div class="ac-pane vip-samples">${select}
    <p class="ac-caption">${escapeText(sample.detail)}</p>
    <dl class="ac-details">
      <div class="ac-pair"><dt>Manila time</dt><dd>${manila.format(rewardNow())}</dd></div>
      <div class="ac-pair"><dt>Current tier</dt><dd>${level}</dd></div>
      <div class="ac-pair"><dt>Lifetime XP</dt><dd>${lifetimeXp.toLocaleString('en-PH')}</dd></div>
      <div class="ac-pair"><dt>Monthly XP</dt><dd>${monthlyXp.toLocaleString('en-PH')}</dd></div>
    </dl>
    ${step ? `<button class="ac-primary" data-action="vip-sample-step" data-value="${step.id}">${step.label}</button>` : ''}
    <button class="ac-secondary" data-action="vip-sample-view">View VIP Club</button>
    <button class="ac-secondary" data-action="vip-sample-reset">Restart this scenario</button>
  </div>`;
}

export function vipSampleAction(action, value, ctx) {
  if (action !== 'vip-sample-step' && action !== 'vip-sample-reset') return false;
  const {state} = ctx;
  const sample = vipScenarios.find(item => item.id === state.scenario);
  if (!sample) return true;
  if (action === 'vip-sample-reset') {
    setRewardClock(sample.at);
    resetVipDemoAccount(state);
    ctx.selectScenario(sample.id);
    return true;
  }
  const step = nextStep(state);
  if (step?.id !== value) return true;
  if (step.at) setRewardClock(step.at);
  else recordBet(state, {id:'VIP-DEMO-' + step.id, name:step.label, category:step.category,
    stake:step.stake, status:'Settled', payout:step.stake, valid:true});
  ctx.refresh();
  return true;
}
