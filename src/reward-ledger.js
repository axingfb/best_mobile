import {rewardConfig} from './reward-config.js';
import {getPromotion, promoTimeZone} from './promo-data.js';
import {advanceVip, createVipModel, settleVipBet, vipSnapshot} from './vip-model.js';
import {vipPreviewNow, setVipPreviewTime} from './vip-clock.js';
import {vipScenarios} from './vip-config.js';

const dayMs = 86400000;
const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: promoTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const dayOf = at => dayFormat.format(at);
const cash = value => Math.round(value * 100) / 100;
const validMoney = value => Number.isFinite(value) && value >= 0 &&
  Number.isSafeInteger(Math.round(value * 100)) && cash(value) === value;
const byId = new Map(rewardConfig.tasks.map(task => [task.id, task]));
export const rewardStoragePrefix = 'sbet:reward-ledger:';
const clockKey = 'sbet:reward-clock';
const memory = new Map();
let clockOffset = 0;
let clockInMemory = false;

export function rewardNow() {
  const pinned = vipPreviewNow();
  if (pinned != null) return pinned;
  if (!clockInMemory) {
    try { clockOffset = Number(sessionStorage.getItem(clockKey)) || 0; } catch { /* Private preview. */ }
  }
  return Date.now() + clockOffset;
}

export function setRewardClock(timestamp) {
  const at = timestamp == null ? Date.now() : new Date(timestamp).getTime();
  if (!Number.isFinite(at)) throw new RangeError('Invalid preview date');
  if (setVipPreviewTime(at)) return;
  clockOffset = timestamp == null ? 0 : at - Date.now();
  try {
    if (timestamp == null) sessionStorage.removeItem(clockKey);
    else sessionStorage.setItem(clockKey, String(clockOffset));
    clockInMemory = false;
  } catch { clockInMemory = true; }
}

function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, item) {
  try { localStorage.setItem(key, JSON.stringify(item)); } catch { memory.set(key, item); }
}
function keysIn(prefix) {
  const keys = new Set(memory.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i));
  } catch { /* Read the in-memory journal. */ }
  return [...keys].filter(key => key?.startsWith(prefix));
}
function actionsIn(prefix) {
  return keysIn(prefix).map(read).filter(Boolean)
    .sort((a, b) => a.sequence - b.sequence || a.key.localeCompare(b.key));
}
export const rewardAccountPrefix = state => rewardStoragePrefix + (state.ledgerAccount || state.scenario) + ':';

export function resetVipDemoAccount(state) {
  if (!vipScenarios.some(scenario => scenario.id === state.scenario)) return false;
  const prefix = rewardAccountPrefix(state);
  for (const key of keysIn(prefix)) {
    // A second tab may refresh midway through reset with its old wallet in
    // memory. All tabs replay from the same immutable original opening.
    if (key === prefix + 'opening') continue;
    try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
    memory.delete(key);
  }
  return true;
}

function taskText(template, target) {
  const number = target.toLocaleString('en-PH');
  return template.replace('{target}', number).replace('{count}', target === 1 ? 'one' : number)
    .replace('{bets}', target === 1 ? 'bet' : 'bets');
}
const payoutMode = rule => rule.mode ?? (rule.multiplier > 0 ? 'manual' : 'auto');

function terms(rule) {
  return {
    target: rule.target, amount: rule.amount, multiplier: rule.multiplier,
    mode: rule.amount ? payoutMode(rule) : null,
    claimDays: rule.claimDays ?? rewardConfig.claimDays,
  };
}
function rulesFor(ids) {
  return Object.fromEntries(ids.map(id => [id, terms(byId.get(id))]));
}
function depositTerms() {
  return {...rewardConfig.depositPromotion, claimDays: rewardConfig.depositPromotion.claimDays ?? rewardConfig.claimDays};
}

// Dates on the original account fixtures were display strings in Manila time.
function recordTime(record, fallback) {
  if (Number.isFinite(record.completedAt)) return record.completedAt;
  if (Number.isFinite(record.at)) return record.at;
  const match = /^(\d{2}) (\w{3}) (\d{4}) · (\d\d):(\d\d)$/.exec(record.stamp || '');
  if (match) {
    const time = Date.parse(match[1] + ' ' + match[2] + ' ' + match[3] + ' ' + match[4] + ':' + match[5] + ' GMT+0800');
    if (Number.isFinite(time)) return time;
  }
  return fallback;
}

function opening(state, at) {
  const key = rewardAccountPrefix(state) + 'opening';
  let base = read(key);
  if (!base) {
    const verification = state.verificationStatus || (state.pendingVerification ? 'review' : state.restricted ? 'unverified' : 'approved');
    base = {
      at: vipScenarios.find(sample => sample.id === state.scenario)?.at ?? at,
      balance: state.balance, verification, records: state.records || [],
      rules: rulesFor([...byId.keys()]), promo: depositTerms(),
      examples: state.scenario === 'new-player' ? [] : rewardConfig.promotionExamples.map(example => ({
        ...example, claimDays: example.claimDays ?? rewardConfig.claimDays,
      })),
    };
    write(key, base);
  }
  return base;
}

function instanceKey(id, at) {
  return byId.get(id).group === 'daily' ? id + ':' + dayOf(at) : id;
}

function award(book, id, sourceType, sourceName, rule, at, alreadyCredited = false) {
  if (book.awards.has(id)) return;
  const mode = payoutMode(rule), automatic = mode === 'auto';
  const record = {
    id, sourceName, sourceType, amount: rule.amount, multiplier: rule.multiplier,
    wageringRequired: cash(rule.amount * rule.multiplier), mode,
    status: automatic ? 'claimed' : 'pending', earnedAt: at,
    claimedAt: automatic ? at : null, expiresAt: automatic ? null : at + rule.claimDays * dayMs,
  };
  book.awards.set(id, record);
  if (automatic && !alreadyCredited) book.balance = cash(book.balance + rule.amount);
}

function progress(book, id, value, rule, at) {
  const key = instanceKey(id, at);
  if (book.finished.has(key)) return;
  const current = Math.max(book.progress.get(key) || 0, cash(value));
  book.progress.set(key, current);
  if (current < rule.target) return;
  book.finished.add(key);
  if (!rule.amount) return;
  const def = byId.get(id);
  const source = def.group === 'daily' ? 'Daily' : 'Starter';
  award(book, 'task:' + key, 'Task', source + ' · ' + taskText(def.title, rule.target), rule, at);
}

function applyTransfer(book, record, rules, promoRule, at, openingBalance = false) {
  const previous = book.transfers.get(record.id);
  if (previous?.status === 'Completed') return;
  if (!openingBalance && !previous && record.kind === 'Withdrawal' && record.amount > available(book)) return;
  book.transfers.set(record.id, {...previous, ...record, at: previous?.at ?? at,
    ...(record.status === 'Completed' && {completedAt: at})});
  if (record.status !== 'Completed') return;
  const deposit = record.kind === 'Deposit';
  if (!openingBalance) book.balance = cash(book.balance + (deposit ? record.amount : -record.amount));
  if (!deposit) {
    progress(book, 'withdrawal', 1, rules.withdrawal, at);
    return;
  }
  progress(book, 'starter-deposit', record.amount, rules['starter-deposit'], at);
  progress(book, 'daily-deposit', record.amount, rules['daily-deposit'], at);
  const promo = getPromotion('deposit-bonus');
  const day = dayOf(at);
  if (day >= promo.period.start && day <= promo.period.end && record.amount >= promoRule.minimum) {
    const amount = Math.min(cash(record.amount * promoRule.rate), promoRule.maximum);
    award(book, 'promotion:' + promo.id, 'Promotion', promo.title, {...promoRule, amount}, at);
  }
}

function applyBet(book, bet, rules, at) {
  const previous = book.bets.get(bet.id);
  if (previous && previous.status !== 'Open') return;
  if (!previous && (bet.status === 'Void' || bet.stake > available(book))) return;
  book.bets.set(bet.id, {...previous, ...bet, at: previous?.at ?? at,
    ...(bet.status !== 'Open' && {settledAt: at})});
  if (!previous) book.balance = cash(book.balance - bet.stake);
  if (bet.status === 'Open') return;
  book.balance = cash(book.balance + (bet.status === 'Void' ? bet.stake : bet.payout));
  if (bet.status !== 'Settled' || !bet.valid) return;
  if (at <= book.asOf) settleVipBet(book.vip, bet, at);
  if (bet.category === 'Slots') {
    progress(book, 'slots', (book.progress.get('slots') || 0) + bet.stake, rules.slots, at);
  }
  if (bet.category === 'Sports') progress(book, 'sports', (book.progress.get('sports') || 0) + 1, rules.sports, at);
  if (rewardConfig.eligibleCategories.includes(bet.category)) {
    const dailyKey = instanceKey('daily-bet', at);
    progress(book, 'daily-bet', (book.progress.get(dailyKey) || 0) + 1, rules['daily-bet'], at);
  }
}

function apply(book, event) {
  const {at, rules} = event;
  switch (event.type) {
    case 'transfer':
      applyTransfer(book, event.record, rules, event.promo, at);
      break;
    case 'bet':
      applyBet(book, event.bet, rules, at);
      break;
    case 'verification':
      book.verification = event.status;
      if (event.status === 'approved') {
        book.verifiedAt = at;
        progress(book, 'kyc', 1, rules.kyc, at);
      }
      break;
    case 'check-in':
      progress(book, 'check-in', 1, rules['check-in'], at);
      break;
    case 'claim': {
      const reward = book.awards.get(event.id);
      if (reward?.status === 'pending' && reward.earnedAt <= at && at < reward.expiresAt) {
        reward.status = 'claimed';
        reward.claimedAt = at;
        book.balance = cash(book.balance + reward.amount);
      }
      break;
    }
    case 'expire': {
      const reward = book.awards.get(event.id);
      if (reward?.status === 'pending' && at >= reward.expiresAt) reward.status = 'expired';
      break;
    }
  }
}

// Freeze eligibility and terms at cutoff, including ineligible periods.
// Subsequent config changes may affect open periods but cannot reprice a receipt.
function freezeVipSettlements(book, at) {
  for (const [id, settlement] of book.vip.settlements) {
    if (settlement.at > at || book.vipLocks.has(id)) continue;
    const key = book.vipLockPrefix + id;
    const stored = read(key);
    const lock = stored || {id, at: settlement.at, record: settlement.record};
    if (!stored) write(key, lock);
    book.vipLocks.set(id, lock);
  }
}

// Replay released awards into the wallet before any balance-sensitive action.
function syncVipAwards(book, at) {
  advanceVip(book.vip, at);
  freezeVipSettlements(book, at);
  for (const lock of book.vipLocks.values()) {
    const terms = lock.record;
    if (!terms || at < lock.at) continue;
    let record = book.awards.get(terms.id);
    if (!record) {
      record = {...terms, sourceType: 'VIP', earnedAt: terms.availableAt,
        wageringRequired: cash(terms.amount * terms.multiplier), claimedAt: null, status: 'locked'};
      book.awards.set(record.id, record);
    }
    if (record.status !== 'locked' || at < record.availableAt) continue;
    if (record.mode === 'manual') {
      record.status = 'pending';
    } else {
      record.status = 'claimed';
      record.claimedAt = record.availableAt;
      book.balance = cash(book.balance + record.amount);
    }
  }
}

function readBook(state, at) {
  const base = opening(state, at);
  const vipLockPrefix = rewardAccountPrefix(state) + 'vip-cutoff:';
  const locks = keysIn(vipLockPrefix).map(read).filter(Boolean);
  const book = {
    balance: base.balance, verification: base.verification, transfers: new Map(), bets: new Map(),
    progress: new Map(), finished: new Set(), awards: new Map(), sequence: 0,
    vip: createVipModel(state.scenario, base.at), asOf: at,
    vipLockPrefix, vipLocks: new Map(locks.map(lock => [lock.id, lock])),
  };
  const examples = state.ledgerAccount && !base.examples.length ? rewardConfig.promotionExamples : base.examples;
  for (const sample of examples) {
    const promo = getPromotion(sample.promoId);
    award(book, 'example:' + promo.id, 'Promotion', promo.title, {...sample, claimDays:sample.claimDays ?? rewardConfig.claimDays}, base.at - sample.hoursAgo * 3600000, true);
  }
  for (const record of [...base.records].sort((a, b) => recordTime(a, base.at) - recordTime(b, base.at))) {
    applyTransfer(book, record, base.rules, base.promo, recordTime(record, base.at), true);
  }
  if (base.verification === 'approved') progress(book, 'kyc', 1, base.rules.kyc, base.at);
  for (const event of actionsIn(rewardAccountPrefix(state) + 'event:')) {
    // A legacy preview clock can rewind. Recover terminal journal actions
    // without letting a later event pull VIP funds or XP into the past.
    syncVipAwards(book, Math.min(event.at, at));
    apply(book, event);
    book.sequence = event.sequence;
  }
  syncVipAwards(book, at);
  return book;
}

function available(book) {
  let reserved = 0;
  for (const item of book.transfers.values()) {
    if (item.kind === 'Withdrawal' && item.status === 'Processing') reserved += item.amount;
  }
  return cash(book.balance - reserved);
}

function visibleBook(state, book, now) {
  const records = [...book.awards.values()];
  for (const record of records) {
    if (record.status !== 'pending' || now < record.expiresAt) continue;
    // A preview clock can be restored to an earlier time. Keep observed expiry
    // terminal, just like a claim, without crediting money or creating wagering.
    const key = 'expire:' + record.id;
    write(rewardAccountPrefix(state) + 'event:' + key, {key, type: 'expire', at: now, id: record.id, sequence: ++book.sequence});
    record.status = 'expired';
  }
  const rewards = new Map(records.map(record => [record.id, record]));
  const transfers = [...book.transfers.values()].sort((a, b) => b.at - a.at);
  const withdrawalInProgress = transfers.some(item => item.kind === 'Withdrawal' && item.status === 'Processing');
  const tasks = rewardConfig.tasks.map(def => {
    const key = instanceKey(def.id, now), rule = terms(def);
    const reward = rewards.get('task:' + key);
    let status = reward?.status || (book.finished.has(key) ? 'completed' : 'open');
    if (status === 'open' && def.id === 'kyc' && book.verification === 'review') status = 'review';
    if (status === 'open' && def.id === 'withdrawal' && withdrawalInProgress) status = 'processing';
    return {...def, ...rule, title: taskText(def.title, rule.target),
      condition: taskText(def.condition, rule.target),
      amount: reward?.amount ?? rule.amount, multiplier: reward?.multiplier ?? rule.multiplier,
      mode: reward?.mode ?? rule.mode, wageringRequired: reward?.wageringRequired ?? cash(rule.amount * rule.multiplier),
      progress: Math.min(def.target, book.progress.get(key) || 0), status, rewardId: reward?.id || null};
  });
  const pending = records.filter(record => record.status === 'pending');
  const requirements = records.filter(record => record.status === 'claimed' && record.wageringRequired > 0)
    .map(record => ({rewardId: record.id, amount: record.wageringRequired, createdAt: record.claimedAt}));
  const midnight = Date.parse(dayOf(now) + 'T00:00:00+08:00') + dayMs;
  state.balance = book.balance;
  state.records = transfers;
  state.processing = transfers.some(record => record.status === 'Processing');
  state.bets = [...book.bets.values()].sort((a, b) => b.at - a.at);
  state.verificationStatus = book.verification;
  state.verifiedAt = book.verifiedAt;
  state.pendingVerification = book.verification === 'review';
  state.vipView = vipSnapshot(book.vip);
  state.vipView.locked = records.filter(record => record.sourceType === 'VIP').sort((a, b) => b.availableAt - a.availableAt);
  state.rewardView = {
    tasks, records: records.sort((a, b) => (b.claimedAt ?? b.earnedAt) - (a.claimedAt ?? a.earnedAt)),
    pendingCount: pending.length,
    nextChangeAt: Math.min(midnight, ...pending.map(record => record.expiresAt),
      ...state.vipView.locked.filter(record => record.status === 'locked').map(record => record.availableAt)),
    wageringRequirements: requirements,
    wageringRequired: cash(requirements.reduce((sum, item) => sum + item.amount, 0)),
  };
  return state.rewardView;
}

export function syncRewards(state, now = rewardNow()) {
  if (state.loggedIn) return visibleBook(state, readBook(state, now), now);
  state.vipView = null;
  state.bets = [];
  state.rewardView = {tasks: [], records: [], pendingCount: 0, nextChangeAt: null, wageringRequired: 0, wageringRequirements: []};
  return state.rewardView;
}

// Each transition has its own stable key. Concurrent tabs claiming different
// awards append different entries; two claims for one award project one credit.
function append(state, book, event, key) {
  const storeKey = rewardAccountPrefix(state) + 'event:' + key;
  if (read(storeKey)) return false;
  write(storeKey, {...event, key, sequence: book.sequence + 1});
  syncRewards(state, event.at);
  return true;
}

export function checkIn(state, now = rewardNow()) {
  if (!state.loggedIn) return false;
  const book = readBook(state, now), key = instanceKey('check-in', now);
  if (book.finished.has(key)) return false;
  return append(state, book, {type: 'check-in', at: now, rules: rulesFor(['check-in'])}, key);
}

export function claimReward(state, id, now = rewardNow()) {
  if (!state.loggedIn) return false;
  const book = readBook(state, now), reward = book.awards.get(id);
  if (!reward || reward.status !== 'pending' || now < reward.earnedAt || now >= reward.expiresAt) {
    visibleBook(state, book, now);
    return false;
  }
  return append(state, book, {type: 'claim', id, at: now}, 'claim:' + id);
}

export function setVerification(state, status, now = rewardNow()) {
  if (!state.loggedIn || !['approved', 'review', 'unverified'].includes(status)) return false;
  const book = readBook(state, now);
  if (book.verification === status || book.verification === 'approved') return false;
  return append(state, book, {type: 'verification', status, at: now, rules: rulesFor(['kyc'])},
    'verification:' + (book.sequence + 1) + ':' + status);
}

export function recordTransfer(state, record, now = rewardNow()) {
  if (!state.loggedIn || !record?.id || !['Deposit', 'Withdrawal'].includes(record.kind) ||
      !['Processing', 'Completed'].includes(record.status) || !validMoney(record.amount) || record.amount <= 0) return false;
  const book = readBook(state, now), previous = book.transfers.get(record.id);
  if (previous && (previous.status !== 'Processing' || record.status !== 'Completed' ||
      previous.amount !== record.amount || previous.kind !== record.kind)) return false;
  if (!previous && (state.restricted || book.verification === 'review' ||
      (record.kind === 'Withdrawal' && record.amount > available(book)))) return false;
  const event = {type: 'transfer', record, at: now, rules: rulesFor(['withdrawal', 'starter-deposit', 'daily-deposit']), promo: depositTerms()};
  return append(state, book, event, 'transfer:' + record.id + ':' + record.status);
}

export function recordBet(state, bet, now = rewardNow()) {
  if (!state.loggedIn || !bet?.id || !bet.category || !['Open', 'Settled', 'Void'].includes(bet.status) ||
      !validMoney(bet.stake) || bet.stake <= 0 || (bet.status === 'Settled' && !validMoney(bet.payout))) return false;
  const book = readBook(state, now), previous = book.bets.get(bet.id);
  if (previous && (previous.status !== 'Open' || bet.status === 'Open' ||
      bet.category !== previous.category || bet.stake !== previous.stake)) return false;
  if (!previous && (bet.status === 'Void' || state.restricted || book.verification === 'review' || bet.stake > available(book))) return false;
  const event = {type: 'bet', bet, at: now, rules: rulesFor(['slots', 'sports', 'daily-bet'])};
  return append(state, book, event, 'bet:' + bet.id + ':' + bet.status);
}
