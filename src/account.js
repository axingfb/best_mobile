import {categoryNames, games, getGame} from './catalog.js';
import {recordBet, recordTransfer, rewardNow, setRewardClock, setVerification, syncRewards} from './reward-ledger.js';

const fixtureGroups = [
  ['guest', 'Guest', 'Signed out'],
  ['recent', 'Returning player', 'Recent games available'],
  ['new-player', 'New player', 'No previous transfers or bets'],
  ['unverified', 'Awaiting verification', 'Wallet verification in review'],
  ['vip', 'Existing VIP', 'Legacy benefits available'],
  ['low-balance', 'Low balance', 'PHP 5 available to play'],
  ['restricted', 'Restricted account', 'Wallet activity paused'],
  ['processing', 'Order in progress', 'Withdrawal under review'],
];

export const scenarioOptions = fixtureGroups.map(([id, title, detail]) => ({id, title, detail}));
const gameHistory = games.slice(0, 4).map(game => game.id);
const cashSteps = [20, 100, 500, 5000, 10000, 100000];
const channels = ['GCash', 'Maya', 'QR Ph'];
const limitSteps = [100, 250, 500, 1000];
const moneyFormat = new Intl.NumberFormat('en-PH', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const money = value => 'PHP ' + moneyFormat.format(value);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]
));

export function createScenario(id = 'recent', historyIds = gameHistory) {
  const scenario = scenarioOptions.some(option => option.id === id) ? id : 'recent';
  const loggedIn = scenario !== 'guest';
  const processing = scenario === 'processing';
  const newPlayer = scenario === 'new-player';
  const records = loggedIn && !newPlayer ? [
    {id: 'SB-0412', kind: 'Deposit', amount: 500, status: 'Completed', stamp: '08 Dec 2026 · 14:20'},
    {id: 'SB-0408', kind: 'Withdrawal', amount: 250, status: 'Completed', stamp: '06 Dec 2026 · 09:42'},
  ] : [];
  if (processing) records.unshift({
    id: 'SB-0417', kind: 'Withdrawal', amount: 250, status: 'Processing', stamp: '09 Dec 2026 · 09:10',
  });
  return {
    scenario, loggedIn, vip: scenario === 'vip', restricted: scenario === 'restricted',
    pendingVerification: scenario === 'unverified', processing,
    verificationStatus: newPlayer || !loggedIn ? 'unverified' : scenario === 'unverified' ? 'review' : 'approved',
    displayName: loggedIn ? 'Axing' : 'Guest', supportMessages: [], supportDraft: '',
    balance: newPlayer ? 1000 : scenario === 'low-balance' ? 5 : loggedIn ? 2840.50 : 0, records, bets: [], limits: {daily: 500},
    historyIds: ['recent', 'vip', 'processing'].includes(scenario) ? [...new Set(historyIds)] : [],
    favorites: loggedIn && historyIds.length ? [historyIds[0]] : [],
  };
}

const titles = {
  wallet: 'Wallet', records: 'Transactions', 'my-bets': 'My Bets', account: 'Account & Security', rewards: 'My Rewards',
  vip: 'VIP Benefits', limits: 'Betting Limits', logout: 'Log out', login: 'Log in',
  support: 'Help & Support', preview: 'Local preview', record: 'Transaction details',
  deposit: 'Deposit', withdraw: 'Withdraw', verification: 'Account verification',
  rewardDetail: 'Reward details', 'bet-slip': 'Bet slip',
};

export function accountTitle(type) { return titles[type] || ''; }

function button(action, value, label, klass = 'ac-primary', attrs = '') {
  return '<button type="button" class="' + klass + '" data-action="' + action + '" data-value="' + esc(value) + '" ' + attrs + '>' + label + '</button>';
}

function row(ctx, icon, label, note, action, value = '', suffix = '') {
  return button(action, value,
    '<span class="ac-row-icon">' + ctx.icon(icon, 19) + '</span><span class="ac-row-main"><strong>' + esc(label) + '</strong>' +
    (note ? '<small>' + esc(note) + '</small>' : '') + '</span>' + suffix + ctx.icon('chevron-right', 16), 'ac-row');
}

function notice(ctx, icon, title, detail, tone = '') {
  return '<div class="ac-notice ' + tone + '">' + ctx.icon(icon, 20) +
    '<div><strong>' + esc(title) + '</strong><p>' + esc(detail) + '</p></div></div>';
}

function pair(label, value) {
  return '<div class="ac-pair"><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
}

function locked(ctx) {
  return notice(ctx, 'lock', 'Sign in to continue', 'Use the fictional player profile to open this area.') +
    button('ac-open', 'login', 'Log in');
}

function statusOf(state) {
  if (state.restricted) return ['Restricted', 'negative'];
  if (state.pendingVerification) return ['In review', 'pending'];
  if (state.verificationStatus === 'unverified') return ['Not verified', 'pending'];
  return ['Verified', 'positive'];
}

function wallet(ctx, params = {}) {
  const state = ctx.state;
  if (!state.loggedIn) return locked(ctx);
  const info = state.restricted ? notice(ctx, 'lock', 'Wallet paused', 'A protection restriction is active on this account.', 'ac-negative') :
    state.pendingVerification ? notice(ctx, 'clock', 'Verification in review', 'Wallet transfers are paused during review.', 'ac-pending') :
    availableBalance(state) < params.requiredWager ? notice(ctx, 'wallet', 'Insufficient balance', 'This game requires ' + moneyFormat.format(params.requiredWager) + ' per round.', 'ac-pending') : '';
  const kind = params.kind || 'Deposit';
  const modes = ['Deposit', 'Withdrawal'].map(mode => button('ac-mode', mode,
    mode === 'Withdrawal' ? 'Withdraw' : mode, 'wallet-mode', `aria-pressed="${mode === kind}"`)).join('');
  const withdrawable = '<div class="wallet-available"><span>Available to withdraw</span><b>' +
    moneyFormat.format(availableBalance(state)) + '</b>' + button('ac-withdraw-help', '', ctx.icon('circle-help', 16),
      'wallet-help', 'aria-label="About available withdrawal balance"') + '</div>';
  return '<div class="ac-balance wallet-balance"><span>Balance</span><strong>' +
    moneyFormat.format(state.balance) + '</strong>' + withdrawable +
    (state.rewardView?.wageringRequired > 0 ? '<div class="wallet-wagering"><span>Bonus wagering required</span><b>' + money(state.rewardView.wageringRequired) + '</b></div>' : '') + '</div>' + info +
    '<div class="wallet-modes" role="group" aria-label="Transfer type">' + modes + '</div>' + transfer(ctx, params, kind);
}

function pendingWithdrawals(state) {
  return state.records.reduce((sum, record) =>
    record.status === 'Processing' && record.kind === 'Withdrawal' ? sum + record.amount : sum, 0);
}

export function availableBalance(state) {
  return Math.max(0, state.balance - pendingWithdrawals(state));
}

function transferIssue(ctx, kind, amount) {
  const state = ctx.state;
  if (!state.loggedIn) return 'Please sign in to use the wallet.';
  if (state.restricted) return 'This account has an active protection restriction.';
  if (state.pendingVerification) return 'Your profile is awaiting verification.';
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(amount)) || Number(amount) <= 0 ||
      !Number.isSafeInteger(Math.round(Number(amount) * 100))) return 'Enter a positive amount with up to two decimal places.';
  if (kind === 'Withdrawal' && amount > availableBalance(state)) return 'This amount exceeds your available balance.';
  return '';
}

function recordSummary(ctx, record) {
  return row(ctx, record.kind === 'Deposit' ? 'arrow-down-left' : 'arrow-up-right',
    record.kind, record.id, 'ac-record', record.id,
    '<span class="ac-record-amount"><b>' + esc(money(record.amount)) + '</b><small class="' +
    (record.status === 'Processing' ? 'ac-text-pending' : 'ac-text-positive') + '">' + esc(record.status) + '</small></span>');
}

function transfer(ctx, params, kind) {
  const state = ctx.state;
  if (!state.loggedIn) return locked(ctx);
  const record = state.records.find(item => item.id === params.ref);
  if (record) return notice(ctx, 'check', 'Request recorded', 'You can track this sample in your records.') +
    '<div class="ac-rows">' + recordSummary(ctx, record) + '</div>';
  if (state.restricted || state.pendingVerification) {
    return button('ac-open', state.pendingVerification ? 'verification' : 'support', state.pendingVerification ? 'View verification' : 'Open Help & Support');
  }
  const channel = params.channel || channels[0];
  const amount = params.amount ?? '';
  const issue = amount === '' ? '' : transferIssue(ctx, kind, amount);
  return '<fieldset class="ac-fieldset" aria-label="Payment method"><div class="wallet-options">' +
    channels.map(name => button('ac-channel', name,
      `<img src="assets/payments/${name.toLowerCase().replace(' ', '-')}.png" alt="${name}">`,
      'wallet-channel', `aria-pressed="${name === channel}"`)).join('') +
    '</div></fieldset><fieldset class="ac-fieldset" aria-label="Amount in PHP"><div class="wallet-options">' +
    cashSteps.map(v => button('ac-amount', v, v.toLocaleString('en-PH'), 'ac-choice', `aria-pressed="${Number(amount) === v}"`)).join('') +
    '</div><input id="wallet-amount" name="amount" aria-label="Custom amount in PHP" placeholder="Custom amount" inputmode="decimal" value="' + esc(amount) + '"></fieldset>' +
    '<p class="ac-validation" role="status"' + (issue ? '' : ' hidden') + '>' + esc(issue) + '</p>' +
    button('ac-submit', kind, 'Submit', 'ac-primary', issue || !amount ? 'disabled' : '');
}

function records(ctx, params) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const filter = ['All', 'Processing', 'Completed'].includes(params.filter) ? params.filter : 'All';
  const items = ctx.state.records.filter(record => filter === 'All' || record.status === filter);
  return '<div class="ac-tabs" role="group" aria-label="Filter records">' + ['All', 'Processing', 'Completed'].map(item =>
    button('ac-records-filter', item, item, 'ac-tab', 'aria-pressed="' + (filter === item) + '"')).join('') +
    '</div>' + (items.length ? '<div class="ac-rows">' + items.map(item => recordSummary(ctx, item)).join('') + '</div>' :
      notice(ctx, 'receipt', 'No matching transactions', 'Choose another status to see your records.'));
}

function recordDetail(ctx, params) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const record = ctx.state.records.find(item => item.id === params.id);
  if (!record) return notice(ctx, 'receipt', 'Record unavailable', 'This record belongs to another preview profile.');
  const processing = record.status === 'Processing';
  return '<div class="ac-balance ac-amount-summary"><span>' + ctx.icon(record.kind === 'Deposit' ? 'arrow-down-left' : 'arrow-up-right', 19) + esc(record.kind) +
    '</span><strong><small>PHP</small> ' + moneyFormat.format(record.amount) + '</strong></div><dl class="ac-details">' +
    pair('Status', record.status) + (record.channel ? pair('Payment method', record.channel) : '') + pair('Reference', record.id) + pair('Created', record.stamp) + '</dl>' +
    (processing ? notice(ctx, 'clock', 'Under review', 'This sample order is waiting for review.', 'ac-pending') : '') +
    '<div class="ac-rows">' + row(ctx, 'headphones', 'Help with this transaction', record.id, 'ac-record-help', record.id) + '</div>';
}

function account(ctx) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const state = ctx.state;
  const [status, tone] = statusOf(state);
  return '<div class="ac-identity"><span class="ac-avatar">' + ctx.icon('user', 25) + '</span><div><strong>' + esc(state.displayName) +
    '</strong><small>Player SB-0216</small></div></div><dl class="ac-details">' + pair('Account type', 'Fictional profile') +
    pair('Security', 'Demo session') + '</dl><div class="ac-rows">' + row(ctx, 'shield', 'Account verification', '', 'ac-open', 'verification',
    '<span class="ac-tag ac-text-' + tone + '">' + status + '</span>') + '</div>';
}

function verification(ctx) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const [status, tone] = statusOf(ctx.state);
  const text = ctx.state.restricted ? 'A protection restriction is active on this profile.' : ctx.state.pendingVerification ?
    'Your identity check is awaiting review. Wallet transfers resume after verification.' :
    ctx.state.verificationStatus === 'unverified' ? 'Submit your profile for identity verification.' :
    'The fictional player profile has completed the sample identity check.';
  return notice(ctx, ctx.state.pendingVerification ? 'clock' : 'shield', status, text, 'ac-' + tone) +
    (ctx.state.verificationStatus === 'unverified' && !ctx.state.restricted ? button('ac-verify-submit', '', 'Submit for review') : '') +
    '<div class="ac-rows">' + row(ctx, 'headphones', 'Help with verification', '', 'ac-help', 'Verification') + '</div>';
}

const stakes = [10, 20, 30];
const sportsMatch = 'Manila vs Cebu';
const sportsSides = ['Manila', 'Cebu'];

function betSlip(ctx, params) {
  const {state} = ctx;
  if (!state.loggedIn) return locked(ctx);
  const existing = state.bets.find(bet => bet.id === params.ref);
  if (existing) {
    return notice(ctx, 'ticket', existing.status === 'Open' ? 'Bet placed' : 'Round settled', existing.name) +
      '<dl class="ac-details">' + pair('Stake', money(existing.stake)) +
      (existing.status === 'Open' ? pair('Status', 'Open') : pair('Payout', money(existing.payout))) + '</dl>' +
      button('ac-open', 'my-bets', 'My Bets', 'ac-secondary');
  }
  if (state.restricted || state.pendingVerification) return verification(ctx);
  const game = getGame(params.gameId);
  const sport = params.category === 'Sports';
  if (sport ? !state.sportsEnabled : !game || !state.categories.includes(game.category)) {
    return notice(ctx, 'info', 'Bet unavailable', 'Return to choose another event or game.');
  }
  const stake = Number(params.stake || stakes[0]);
  const enough = stake <= availableBalance(state);
  const market = sport ? '<fieldset class="ac-fieldset"><legend>Match winner</legend><div class="ac-two">' +
    sportsSides.map(name => button('ac-bet-side', name, name + ' · 2.00', 'ac-choice',
      `aria-pressed="${(params.pick || sportsSides[0]) === name}"`)).join('') + '</div></fieldset>' : '';
  return '<dl class="ac-details">' + pair(sport ? 'Football' : game.category, sport ? sportsMatch : game.name) + '</dl>' + market +
    '<fieldset class="ac-fieldset"><legend>Stake</legend><div class="wallet-options">' +
    stakes.map(value => button('ac-bet-stake', value, '₱' + value, 'ac-choice', `aria-pressed="${value === stake}"`)).join('') + '</div></fieldset>' +
    (enough ? '' : notice(ctx, 'wallet', 'Insufficient balance', 'Choose a lower stake or deposit funds.', 'ac-pending')) +
    button('ac-place-bet', '', 'Place bet · ₱' + stake, 'ac-primary', enough ? '' : 'disabled');
}

function placeBet(ctx) {
  const {state, params} = ctx;
  const stake = Number(params.stake || stakes[0]);
  if (!state.loggedIn || state.restricted || state.pendingVerification || !stakes.includes(stake) || stake > availableBalance(state)) return;
  const game = getGame(params.gameId);
  const sport = params.category === 'Sports';
  if (sport ? !state.sportsEnabled : !game || !state.categories.includes(game.category)) return;
  const id = params.ref || crypto.randomUUID();
  if (state.bets.some(bet => bet.id === id)) return;
  const pick = sport && sportsSides.includes(params.pick) ? params.pick : sportsSides[0];
  const bet = sport
    ? {id, category:'Sports', name:sportsMatch, pick, odds:2, stake, status:'Open', valid:true}
    : {id, category:game.category, gameId:game.id, name:game.name, stake, status:'Settled',
      payout:Math.random() < 0.5 ? 0 : stake * 2, valid:true};
  if (recordBet(state, bet)) {
    ctx.updateOverlay({ref:id}, {render:false});
  }
  ctx.refresh();
}

function myBets(ctx) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const bets = ctx.state.bets;
  if (!bets.length) return notice(ctx, 'ticket', 'No bets yet', 'Your bets will appear here.');
  return bets.map(bet => '<dl class="ac-details">' + pair(bet.category, bet.name) +
    (bet.pick ? pair('Selection', bet.pick) : '') + pair('Stake', money(bet.stake)) +
    pair('Status', bet.status) + (bet.status === 'Settled' ? pair('Payout', money(bet.payout)) : '') + '</dl>').join('');
}

function limits(ctx, params) {
  if (!ctx.state.loggedIn) return locked(ctx);
  const current = ctx.state.limits.daily;
  const draft = Number(params.draft ?? current);
  return '<dl class="ac-details">' + pair('Current daily limit', money(current)) + '</dl>' +
    '<fieldset class="ac-fieldset"><legend>Daily betting limit</legend><div class="ac-choices">' +
    limitSteps.map(v => button('ac-limit-choice', v, 'PHP ' + v.toLocaleString('en-PH'), 'ac-choice',
      'aria-pressed="' + (draft === v) + '"')).join('') + '</div></fieldset>' +
    '<p class="ac-caption">Set a limit for this fictional player profile.</p>' +
    button('ac-limit-save', draft, 'Save sample limit', 'ac-primary', draft === current || !limitSteps.includes(draft) ? 'disabled' : '') +
    (params.saved ? '<p class="ac-saved" role="status">' + ctx.icon('check', 16) + ' Saved for this profile.</p>' : '');
}

function rewards(ctx) {
  if (!ctx.state.loggedIn) return locked(ctx);
  return '<div class="ac-rows">' + row(ctx, 'sparkles', 'Arcade Pass', 'Collection badge', 'ac-open', 'rewardDetail') + '</div>';
}

function vip(ctx) {
  if (!ctx.state.loggedIn) return locked(ctx);
  if (!ctx.state.vip) return notice(ctx, 'lock', 'VIP access unavailable', 'This profile has no active VIP membership.');
  return '<div class="ac-balance"><span>' + ctx.icon('trophy', 19) + 'Legacy membership</span><strong>Emerald</strong></div>' +
    '<dl class="ac-details">' + pair('Membership', 'Active') + pair('Benefit', 'Member support') + '</dl><div class="ac-rows">' +
    row(ctx, 'headphones', 'Member support', '', 'ac-help', 'Membership') + '</div>';
}

function preview(ctx) {
  const s = ctx.state;
  const choices = scenarioOptions.map(({id, title, detail}) => button('ac-scenario', id,
    '<span class="ac-row-main"><strong>' + esc(title) + '</strong><small>' + esc(detail) + '</small></span>' +
    '<span class="ac-radio">' + (s.scenario === id ? ctx.icon('check', 14) : '') + '</span>', 'ac-row ac-option',
    'aria-pressed="' + (s.scenario === id) + '"')).join('');
  return '<p class="ac-caption">Switch fictional profiles or change the available sections on this device.</p>' +
    '<button class="ac-secondary" data-action="sample-picker">Casino win samples</button>' +
    previewEvents(ctx) +
    '<fieldset class="ac-fieldset"><legend>Player profile</legend><div class="ac-rows">' + choices + '</div></fieldset>' +
    '<fieldset class="ac-fieldset"><legend>Sections</legend><div class="ac-rows">' +
    button('ac-sports-toggle', '', '<strong>Sports</strong><span class="ac-switch" aria-hidden="true"></span>', 'ac-row ac-toggle',
      'role="switch" aria-checked="' + Boolean(s.sportsEnabled) + '"') +
    categoryNames.slice(1).map(name => button('ac-category-toggle', name,
      '<strong>' + name + '</strong><span class="ac-switch" aria-hidden="true"></span>', 'ac-row ac-toggle',
      'role="switch" aria-checked="' + s.categories.includes(name) + '"')).join('') + '</div></fieldset>';
}

function previewEvents(ctx) {
  const s = ctx.state;
  const clock = new Date(rewardNow() + 8 * 3600000).toISOString().slice(0, 16);
  const actions = [];
  if (s.loggedIn && s.pendingVerification) actions.push(button('ac-approve-kyc', '', 'Approve identity check', 'ac-secondary'));
  for (const record of s.records.filter(record => record.kind === 'Withdrawal' && record.status === 'Processing')) {
    actions.push(button('ac-pay-withdrawal', record.id, 'Complete ' + money(record.amount) + ' withdrawal · ' + esc(record.id), 'ac-secondary'));
  }
  for (const bet of s.bets.filter(bet => bet.category === 'Sports' && bet.status === 'Open')) {
    actions.push('<div><p class="ac-caption">' + esc(bet.name) + ' · ' + esc(bet.pick) + ' · ' + money(bet.stake) +
      '</p><div class="ac-two">' + button('ac-sports-won', bet.id, 'Settle as win', 'ac-secondary') +
      button('ac-sports-lost', bet.id, 'Settle as loss', 'ac-secondary') + '</div></div>');
  }
  return '<fieldset class="ac-fieldset preview-clock"><legend>Manila time</legend>' +
    '<input type="datetime-local" id="preview-clock" aria-label="Manila date and time" value="' + clock + '">' +
    '<div class="ac-two">' + button('ac-clock-set', '', 'Set time', 'ac-secondary') +
    button('ac-clock-reset', '', 'Use current time', 'ac-secondary') + '</div></fieldset>' +
    (actions.length ? '<fieldset class="ac-fieldset preview-settlements"><legend>Pending reviews &amp; settlements</legend>' + actions.join('') + '</fieldset>' : '');
}

export function renderAccount(type, params = {}, ctx) {
  const render = {
    wallet, records, record: recordDetail, account, verification, limits, rewards, vip, preview,
    'my-bets': myBets, 'bet-slip': betSlip,
    deposit: (c, p) => wallet(c, {...p, kind:p.kind || 'Deposit'}), withdraw: (c, p) => wallet(c, {...p, kind:p.kind || 'Withdrawal'}),
    rewardDetail: c => c.state.loggedIn ? notice(c, 'sparkles', 'Arcade Pass', 'A collection badge in this fictional profile. It has no cash value.') : locked(c),
    login: c => notice(c, 'user', 'Demo player', 'Continue as Axing to explore the local profile and sample wallet.') +
      button('ac-login', '', 'Log in as Axing'),
    logout: c => notice(c, 'log-in', 'Leave this profile?', 'You can still browse the casino and open public help as a guest.') +
      button('ac-logout', '', 'Log out') + button('ac-back', '', 'Stay signed in', 'ac-secondary'),
  }[type];
  return render ? '<div class="ac-pane">' + render(ctx, params) + '</div>' : '';
}

function newRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return 'SB-' + Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function submitTransfer(ctx, kind) {
  const {ref = newRef(), amount, channel = channels[0]} = ctx.params;
  if (!/^SB-[0-9A-F]{8}$/.test(ref) || !['Deposit', 'Withdrawal'].includes(kind) || !ctx.state.loggedIn) return;
  const existing = ctx.state.records.find(record => record.id === ref);
  if (existing) { ctx.open('record', {id: existing.id}); return; }
  if (transferIssue(ctx, kind, amount)) { ctx.refresh(); return; }
  const stamp = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila',
  }).format(rewardNow());
  const record = {id: ref, kind, channel, amount: Number(amount), status: kind === 'Deposit' ? 'Completed' : 'Processing', stamp};
  if (!recordTransfer(ctx.state, record)) { ctx.refresh(); return; }
  ctx.updateOverlay({ref}, {render:false});
  ctx.refresh();
  ctx.open('record', {id: ref});
}

function switchWalletMode(control, kind, ctx) {
  if (!['Deposit', 'Withdrawal'].includes(kind) || control.getAttribute('aria-pressed') === 'true') return;
  const draft = {kind, amount:'', ref:undefined};
  if (ctx.params.ref) {
    ctx.updateOverlay(draft);
    return;
  }
  const pane = control.closest('.ac-pane');
  ctx.updateOverlay(draft, {render:false});
  for (const mode of pane.querySelectorAll('[data-action="ac-mode"]')) {
    mode.setAttribute('aria-pressed', String(mode === control));
  }
  const input = pane.querySelector('#wallet-amount');
  if (input) {
    pane.querySelector('[data-action="ac-submit"]').dataset.value = kind;
    input.value = '';
    accountInput(input, ctx);
  }
}

export function accountAction(action, value, ctx, control) {
  switch (action) {
    case 'ac-open': if (Object.hasOwn(titles, value)) ctx.open(value); break;
    case 'ac-back': ctx.back(); break;
    case 'ac-record': ctx.open('record', {id: value}); break;
    case 'ac-transfer':
      if (['Deposit', 'Withdrawal'].includes(value)) ctx.open('wallet', {kind: value});
      break;
    case 'ac-mode': switchWalletMode(control, value, ctx); break;
    case 'ac-withdraw-help': break; // Reserved for withdrawal balance details.
    case 'ac-channel':
      if (!channels.includes(value) || control.getAttribute('aria-pressed') === 'true') break;
      ctx.updateOverlay({channel:value}, {render:false});
      for (const channel of control.parentElement.querySelectorAll('[data-action="ac-channel"]')) {
        channel.setAttribute('aria-pressed', String(channel === control));
      }
      break;
    case 'ac-amount': if (cashSteps.includes(Number(value))) ctx.updateOverlay({amount: Number(value)}); break;
    case 'ac-records-filter': ctx.updateOverlay({filter: value}); break;
    case 'ac-submit': submitTransfer(ctx, value); break;
    case 'ac-sports-slip': ctx.open(ctx.state.loggedIn ? 'bet-slip' : 'login', {category:'Sports'}); break;
    case 'ac-bet-side': if (sportsSides.includes(value)) ctx.updateOverlay({pick:value}); break;
    case 'ac-bet-stake': if (stakes.includes(Number(value))) ctx.updateOverlay({stake:Number(value)}); break;
    case 'ac-place-bet': placeBet(ctx); break;
    case 'ac-verify-submit':
      if (ctx.state.loggedIn && !ctx.state.restricted && ctx.state.verificationStatus === 'unverified') {
        setVerification(ctx.state, 'review');
        ctx.refresh();
      }
      break;
    case 'ac-approve-kyc':
      if (ctx.state.pendingVerification) setVerification(ctx.state, 'approved');
      ctx.refresh();
      break;
    case 'ac-pay-withdrawal': {
      const pending = ctx.state.records.find(record => record.id === value && record.kind === 'Withdrawal' && record.status === 'Processing');
      if (pending) recordTransfer(ctx.state, {...pending, status:'Completed'});
      ctx.refresh();
      break;
    }
    case 'ac-sports-won':
    case 'ac-sports-lost': {
      const pending = ctx.state.bets.find(bet => bet.id === value && bet.category === 'Sports' && bet.status === 'Open');
      if (pending) recordBet(ctx.state, {...pending, status:'Settled', payout:action === 'ac-sports-won' ? pending.stake * pending.odds : 0});
      ctx.refresh();
      break;
    }
    case 'ac-clock-set':
    case 'ac-clock-reset': {
      const input = control.closest('fieldset').querySelector('input');
      const timestamp = Date.parse(input.value + ':00+08:00');
      if (action === 'ac-clock-set' && !Number.isFinite(timestamp)) { input.focus(); break; }
      setRewardClock(action === 'ac-clock-set' ? timestamp : null);
      syncRewards(ctx.state);
      ctx.refresh();
      break;
    }
    case 'ac-help': ctx.open('support', {topic: value}); break;
    case 'ac-record-help': ctx.open('support', {reference: value, topic: 'Transaction'}); break;
    case 'ac-limit-choice': ctx.updateOverlay({draft: Number(value), saved: false}); break;
    case 'ac-limit-save':
      if (ctx.state.loggedIn && limitSteps.includes(Number(value))) {
        ctx.updateLocal({limits: {daily: Number(value)}});
        ctx.updateOverlay({saved: true, draft: Number(value)});
      }
      break;
    case 'ac-login': ctx.selectScenario('recent'); ctx.close(); break;
    case 'ac-logout': ctx.selectScenario('guest'); ctx.close(); break;
    case 'ac-scenario': if (ctx.state.scenario !== value && scenarioOptions.some(item => item.id === value)) ctx.selectScenario(value); break;
    case 'ac-sports-toggle': ctx.updateSettings({sportsEnabled: !ctx.state.sportsEnabled}); break;
    case 'ac-category-toggle': {
      if (!categoryNames.slice(1).includes(value)) break;
      const current = ctx.state.categories;
      ctx.updateSettings({categories: categoryNames.filter(category => category === value ? !current.includes(category) : current.includes(category))});
      break;
    }
    default: return false;
  }
  return true;
}

export function accountInput(input, ctx) {
  if (input.id !== 'wallet-amount') return false;
  const pane = input.closest('.ac-pane');
  const submit = pane.querySelector('[data-action="ac-submit"]');
  const amount = input.value.trim();
  const issue = amount ? transferIssue(ctx, submit.dataset.value, amount) : '';
  ctx.updateOverlay({amount}, {render:false});
  const message = pane.querySelector('.ac-validation');
  message.textContent = issue;
  message.hidden = !issue;
  submit.disabled = !amount || !!issue;
  for (const preset of pane.querySelectorAll('[data-action="ac-amount"]')) {
    preset.setAttribute('aria-pressed', String(!issue && Number(preset.dataset.value) === Number(amount)));
  }
  return true;
}
