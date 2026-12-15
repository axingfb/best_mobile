import {affiliateWallet} from './affiliate-store.js';
import {newVerification} from './kyc-model.js';
import {rewardConfig} from './reward-config.js';
import {getPromotion, promoTimeZone} from './promo-data.js';
import {advanceVip, createVipModel, settleVipBet, vipSnapshot} from './vip-model.js';
import {vipPreviewNow, setVipPreviewTime} from './vip-clock.js';
import {vipScenarios} from './vip-config.js';
import {inviteCode, inviteMembers} from './invite-identity.js';
import {inviteSample, inviteSnapshot} from './invite-model.js';
import {bonusOrderId, transferOrderId} from './transaction-ids.js';
import {clearLowBalance, createWagering, creditWagering, settleWagering, wageringView} from './wagering-model.js';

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
const wageringPreviewPrefix = rewardStoragePrefix + 'wagering-demo-';
const clockKey = 'sbet:reward-clock';
const memory = new Map();
let clockOffset = 0;
let clockInMemory = false;

export function rewardNow() {
  return vipPreviewNow() ?? previewNow();
}

// The VIP simulator pins its own calendar. Shared team settlement must follow
// Manila time even when a VIP replay is open in another tab.
export function previewNow() {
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
  if (memory.has(key) || key.startsWith(wageringPreviewPrefix)) return memory.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, item) {
  // Reloading a preview URL restarts its scenario without affecting a player journal.
  if (key.startsWith(wageringPreviewPrefix)) return memory.set(key, item);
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
      // A second account can read this wallet when settling an affiliate payment.
      // Keep the same opening terms even when the active player has changed.
      profile: state.demoProfile && {wagering:state.demoProfile.wagering, vip:state.demoProfile.vip,
        checkedIn:state.demoProfile.checkedIn},
      rules: rulesFor([...byId.keys()]), promo: depositTerms(),
      examples: state.scenario === 'new-player' || state.demoProfile?.sampleHistory === false ? [] : rewardConfig.promotionExamples.map(example => ({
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

function creditReward(book, reward) {
  book.balance = cash(book.balance + reward.amount);
  creditWagering(book.wagering, {orderId:bonusOrderId(reward.id), type:'Bonus',
    amount:reward.amount, multiplier:reward.multiplier, createdAt:reward.claimedAt});
}

function checkBalance(book, at) {
  clearLowBalance(book.wagering, {balance:book.balance, unsettled:book.unsettled, at});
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
  if (automatic && !alreadyCredited) creditReward(book, record);
}

function progress(book, id, value, rule, at, alreadyCredited = false) {
  const key = instanceKey(id, at);
  if (book.finished.has(key)) return;
  const current = Math.max(book.progress.get(key) || 0, cash(value));
  book.progress.set(key, current);
  if (current < rule.target) return;
  book.finished.add(key);
  if (!rule.amount) return;
  const def = byId.get(id);
  const source = def.group === 'daily' ? 'Daily' : 'Starter';
  award(book, 'task:' + key, 'Task', source + ' · ' + taskText(def.title, rule.target), rule, at, alreadyCredited);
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
  if (!openingBalance) creditWagering(book.wagering, {orderId:transferOrderId(record.id), type:'Deposit',
    amount:record.amount, multiplier:book.transfers.get(record.id).multiplier, createdAt:at});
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
  if (bet.status === 'Open') {
    book.unsettled++;
    return;
  }
  if (previous) book.unsettled--;
  book.balance = cash(book.balance + (bet.status === 'Void' ? bet.stake : bet.payout));
  if (bet.status !== 'Settled' || !bet.valid) return;
  // Apply the final stake before cancellation, and before any new reward for this bet.
  settleWagering(book.wagering, {betId:bet.id, amount:bet.stake, settledAt:at});
  checkBalance(book, at);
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
        creditReward(book, reward);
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
      creditReward(book, record);
    }
  }
}

// Read only the direct member's qualifying activity. Reading their whole book
// would also load their own invitees, which never count toward this account.
function directMember({id, memberId, registeredAt}) {
  const member = {id, name: 'SB-***' + memberId.slice(-3), registeredAt, deposits: [], bets: []};
  const events = actionsIn(rewardAccountPrefix({ledgerAccount:memberId}) + 'event:').sort((a,b) => a.at - b.at);
  for (const {type, at, status, record, bet} of events) {
    if (type === 'verification' && status === 'approved') member.verifiedAt = at;
    if (type === 'transfer' && record.kind === 'Deposit' && record.status === 'Completed') {
      member.deposits.push({at, amount:record.amount});
    }
    if (type === 'bet' && bet.valid && bet.status === 'Settled') {
      member.bets.push({at, stake:bet.stake, payout:bet.payout});
    }
  }
  return member;
}

const canPreviewApproval = state => state.loggedIn && !state.demoProfile?.isAgent &&
  ['invite-active', 'invite-locked', 'invite-unlocked', 'invite-zero'].includes(state.scenario);
const approvalKey = state => rewardAccountPrefix(state) + 'invite-approval';

export function approveInviteAffiliate(state, now = rewardNow()) {
  if (!canPreviewApproval(state) || read(approvalKey(state)) != null) return false;
  write(approvalKey(state), now);
  syncRewards(state, now);
  return true;
}

// Preview-only undo. Keep the same member relationships and claim journal.
export function restoreInviteMember(state, now = rewardNow()) {
  if (!canPreviewApproval(state) || read(approvalKey(state)) == null) return false;
  write(approvalKey(state), null);
  syncRewards(state, now);
  return true;
}

function readInvites(state, now, approval) {
  // Older returning accounts may have been opened long before this demo.
  const key = rewardAccountPrefix(state) + 'invite-start';
  const saved = read(key);
  const anchor = saved ?? now;
  if (saved == null) write(key, anchor);
  const sample = inviteSample(state.scenario, anchor);
  const code = inviteCode(state);
  sample.members.push(...inviteMembers(code).map(directMember));
  const preview = canPreviewApproval(state);
  if (preview) sample.agentAt = read(approvalKey(state));
  if (state.demoProfile?.isAgent) sample.agentAt ??= anchor;
  if (approval) sample.agentAt = approval;
  const model = inviteSnapshot({...sample, now, code});
  model.view.canUpgrade = preview && sample.agentAt == null;
  model.view.canRestore = preview && !approval && sample.agentAt != null;

  // Only released awards get a receipt. Subsequent edits to the live rate,
  // payout mode or wagering terms cannot change a previously issued reward.
  const prefix = rewardAccountPrefix(state) + 'invite-receipt:';
  const receipts = new Map(keysIn(prefix).map(read).filter(Boolean).map(item => [item.id, item]));
  for (const item of model.awards) {
    if (receipts.has(item.id)) continue;
    write(prefix + item.id, item);
    receipts.set(item.id, item);
  }
  model.awards = [...receipts.values()];
  return model;
}

// Import only direct activity. Never traverse another account's reward book.
export function affiliateActivity(key) {
  return actionsIn(rewardAccountPrefix({ledgerAccount:key}) + 'event:');
}
export function referralSnapshot(user, now) {
  const state = {scenario:user.scenario, ledgerAccount:user.key, loggedIn:true};
  const anchor = read(rewardAccountPrefix(state) + 'invite-start') ?? now;
  return {view:readInvites(state, now, user.approvedAt).view, sample:inviteSample(user.scenario, anchor)};
}

function syncInviteAwards(book, at) {
  for (const item of book.invite.awards) {
    if (item.earnedAt > at || book.awards.has(item.id)) continue;
    const {openingClaim, ...terms} = item;
    // A configured balance and wagering history already account for earlier auto credits.
    const included = book.profileOpenedAt != null && terms.earnedAt <= book.profileOpenedAt;
    award(book, terms.id, 'Referral', terms.sourceName, terms, terms.earnedAt, included);
    const record = book.awards.get(terms.id);
    Object.assign(record, terms);
    // Like completed transfers, manual claims imported with the opening
    // sample already form part of its opening balance.
    if (openingClaim && record.mode === 'manual') {
      record.status = 'claimed';
      record.claimedAt = record.earnedAt;
    }
  }
}

function readBook(state, at) {
  const base = opening(state, at);
  const affiliate = affiliateWallet(state);
  const profile = base.profile ?? state.demoProfile;
  const wagering = profile?.wagering ?? state.wageringDemo ?? (state.scenario === 'recent' ? 'active' : 'empty');
  const vipLockPrefix = rewardAccountPrefix(state) + 'vip-cutoff:';
  const locks = keysIn(vipLockPrefix).map(read).filter(Boolean);
  const book = {
    balance: base.balance, verification: base.verification, transfers: new Map(), bets: new Map(),
    wagering: createWagering(wagering, base.at), profileOpenedAt:profile ? base.at : null,
    unsettled: 0,
    progress: new Map(), finished: new Set(), awards: new Map(), sequence: 0,
    vip: createVipModel(state.scenario, base.at, profile?.vip), invite: readInvites(state, at, affiliate.approvedAt), asOf: at,
    vipLockPrefix, vipLocks: new Map(locks.map(lock => [lock.id, lock])),
  };
  if (wagering === 'unsettled') {
    // The starting balance already reflects this pending stake.
    const id = '260615002010';
    book.bets.set(id, {id, category:'Sports', name:'Manila vs Cebu', pick:'Manila', odds:2,
      stake:10, status:'Open', valid:true, at:base.at});
    book.unsettled++;
  }
  for (const sample of base.examples) {
    const promo = getPromotion(sample.promoId);
    award(book, 'example:' + promo.id, 'Promotion', promo.title, {...sample, claimDays:sample.claimDays ?? rewardConfig.claimDays}, base.at - sample.hoursAgo * 3600000, true);
  }
  for (const record of [...base.records].sort((a, b) => recordTime(a, base.at) - recordTime(b, base.at))) {
    applyTransfer(book, record, base.rules, base.promo, recordTime(record, base.at), true);
  }
  if (base.verification === 'approved') progress(book, 'kyc', 1, base.rules.kyc, base.at);
  if (profile?.checkedIn) progress(book, 'check-in', 1, base.rules['check-in'], base.at, true);
  // A debit must not reduce funds that were available to a *past* bet or
  // withdrawal. Replay postings in journal order, between the wallet events.
  let cursor = 0;
  function applyPostingsBefore(event) {
    while (cursor < affiliate.postings.length) {
      const entry = affiliate.postings[cursor];
      if (event && (entry.afterSequence == null ? entry.at >= event.at : entry.afterSequence >= event.sequence)) break;
      book.balance = cash(book.balance + entry.amount);
      checkBalance(book, entry.at);
      cursor++;
    }
  }
  for (const event of actionsIn(rewardAccountPrefix(state) + 'event:')) {
    applyPostingsBefore(event);
    // A legacy preview clock can rewind. Recover terminal journal actions
    // without letting a later event pull VIP funds or XP into the past.
    syncVipAwards(book, Math.min(event.at, at));
    syncInviteAwards(book, Math.min(event.at, at));
    apply(book, event);
    checkBalance(book, event.at);
    book.sequence = event.sequence;
  }
  applyPostingsBefore();
  syncVipAwards(book, at);
  syncInviteAwards(book, at);
  checkBalance(book, at);
  return book;
}

// Read both wallets at commit time, even if the recipient's other tab has
// not refreshed Affiliate yet. Never create an account just to credit it.
export function walletCheckpoint(user, now) {
  const state = {scenario:user.scenario, ledgerAccount:user.key, loggedIn:true};
  if (!read(rewardAccountPrefix(state) + 'opening')) return {balance:user.balance, sequence:0};
  const {balance, sequence} = readBook(state, now);
  return {balance, sequence};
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
  state.wagering = wageringView(book.wagering, now);
  state.records = transfers;
  state.processing = transfers.some(record => record.status === 'Processing');
  state.bets = [...book.bets.values()].sort((a, b) => b.at - a.at);
  state.verificationStatus = book.verification;
  if (state.kyc && ['review','approved'].includes(book.verification) && state.kyc.review !== book.verification) {
    if (state.kyc.submission) state.kyc.review = book.verification;
    else state.kyc = newVerification(state.scenario, book.verification);
    state.accountRevision = (state.accountRevision ?? 0) + 1;
  }
  state.verifiedAt = book.verifiedAt;
  state.pendingVerification = book.verification === 'review';
  state.vipView = vipSnapshot(book.vip);
  state.vipView.locked = records.filter(record => record.sourceType === 'VIP').sort((a, b) => b.availableAt - a.availableAt);
  state.rewardView = {
    tasks, records: records.sort((a, b) => (b.claimedAt ?? b.earnedAt) - (a.claimedAt ?? a.earnedAt)),
    pendingCount: pending.length,
    nextChangeAt: Math.min(midnight, book.invite.view.nextChangeAt, ...pending.map(record => record.expiresAt),
      ...state.vipView.locked.filter(record => record.status === 'locked').map(record => record.availableAt)),
    wageringRequirements: requirements,
    wageringRequired: cash(requirements.reduce((sum, item) => sum + item.amount, 0)),
  };
  state.inviteView = {...book.invite.view, records: records.filter(record => record.sourceType === 'Referral')};
  return state.rewardView;
}

export function syncRewards(state, now = rewardNow()) {
  if (state.loggedIn) return visibleBook(state, readBook(state, now), now);
  state.vipView = null;
  state.wagering = null;
  state.inviteView = null;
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
  if (!previous) {
    if (state.restricted) return false;
    if (record.kind === 'Withdrawal' &&
        (book.verification !== 'approved' || record.amount > available(book) || wageringView(book.wagering, now).remaining > 0)) return false;
  }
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
