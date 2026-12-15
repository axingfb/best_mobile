// Run with node --test tests/invite-model.mjs. Use the same in-memory fallback
// as a private browser session, never a developer's existing local journal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {inviteSnapshot, inviteSample} from '../src/invite-model.js';
import {inviteConfig} from '../src/invite-config.js';
import {inviteCode} from '../src/invite-identity.js';
import {sendCode, verifyCode, demoCode} from '../src/auth-model.js';
import {
  syncRewards, claimReward, setVerification, recordTransfer, recordBet,
  approveInviteAffiliate, restoreInviteMember,
} from '../src/reward-ledger.js';

Object.defineProperty(globalThis, 'localStorage', {value:undefined, configurable:true});
const day = 86400000, hour = day / 24;
const monday = Date.parse('2026-12-14T00:00:00+08:00');
const now = monday + 15 * hour;
const noon = monday + 7 * day + 12 * hour;
const player = scenario => ({scenario, loggedIn:true, balance:1000});
const bet = (at, stake = 100, payout = 0) => ({at, stake, payout});
const friend = (id, registeredAt, verifiedAt = registeredAt) => ({
  id, name: 'A***a', registeredAt, verifiedAt,
  deposits: [{at:registeredAt, amount:60}, {at:registeredAt, amount:40}],
  bets: [bet(registeredAt, 75), bet(registeredAt, 25)],
});

test('sample states, masked records and weekly aggregation across both winning and losing friends', () => {
  for (const [id, total, qualified, eligible, estimate] of [
    ['empty',0,0,0,0], ['locked',3,2,0,0], ['unlocked',4,3,3,0], ['active',7,5,3,100], ['zero',7,5,3,0],
  ]) {
    const {view} = inviteSnapshot({...inviteSample('invite-' + id, now), now});
    assert.deepEqual([view.friends.length, view.qualifiedCount, view.eligibleCount, view.estimate],
      [total, qualified, eligible, estimate]);
    assert.equal(view.unlockedAt != null, qualified >= 3);
    for (const item of view.friends) {
      assert.ok(item.name.includes('***'));
      assert.ok(!('deposits' in item || 'bets' in item || 'payout' in item));
    }
  }
});

test('the 30-day deadline freezes missing criteria, 90-day expiry preserves qualification and unlock', () => {
  const members = [
    friend('a', monday - 88 * day), friend('b', monday - 9 * day), friend('c', monday - 8 * day),
    friend('d', monday - 30 * day, monday - 1), friend('e', monday - 30 * day, monday),
  ];
  members[0].bets.push(bet(monday + 2 * day - 1), bet(monday + 2 * day));
  const {view, awards} = inviteSnapshot({members, now:monday + 3 * day});
  assert.equal(view.estimate, 5);
  assert.equal(view.qualifiedCount, 4);
  assert.equal(view.eligibleCount, 3);
  assert.equal(view.friends.find(item => item.id === 'e').status, 'expired');
  assert.equal(awards.length, 4);
  const later = inviteSnapshot({members, now:monday + 100 * day}).view;
  assert.equal(later.unlockedAt, view.unlockedAt);
  assert.equal(later.eligibleCount, 0);
  assert.equal(later.qualifiedCount, 4);
});

test('exclude pre-unlock, pre-qualification and post-approval activity while settling the earlier week', () => {
  const members = [
    friend('a', monday - day), friend('b', monday - day), friend('c', monday, monday + hour),
    friend('d', monday, monday + 2 * hour), friend('e', monday, monday + 4 * hour),
  ];
  members[0].bets.push(bet(monday), bet(monday + hour + 1), bet(monday + 4 * hour));
  members[3].bets.push(bet(monday + hour + 1), bet(monday + 3 * hour));
  const agentAt = monday + 4 * hour;
  const read = at => inviteSnapshot({now:at, members, agentAt});
  assert.equal(read(now).view.estimate, 10);
  assert.equal(read(now).view.qualifiedCount, 4);
  assert.equal(read(noon - 1).awards.length, 4);
  const settlement = read(noon).awards.at(-1);
  assert.equal(settlement.amount, 10);
  assert.equal(settlement.periodStart, monday);
  assert.equal(settlement.periodEnd, monday + 7 * day);
  assert.equal(settlement.earnedAt, noon);
  assert.equal(settlement.eligibleCount, 4);
});

test('a negative week produces no receipt and cannot reduce the following week', () => {
  const sample = inviteSample('invite-zero', now);
  sample.members.find(item => item.id === 'b3').bets.push(bet(monday + 7 * day, 500));
  const {awards, view} = inviteSnapshot({...sample, now:noon});
  assert.equal(view.estimate, 25);
  assert.equal(awards.some(item => item.periodStart === monday), false);
});

test('one shared receipt credits the wallet at most once and carries the correct wagering requirement', () => {
  const first = player('invite-active'), second = player('invite-active');
  syncRewards(first, now);
  syncRewards(second, now);
  const items = first.inviteView.records;
  const pending = items.filter(item => item.status === 'pending');
  assert.equal(pending.length, 2);
  assert.ok(items.some(item => item.status === 'expired'));
  assert.ok(items.some(item => item.status === 'claimed'));
  assert.ok(items.every(item => first.rewardView.records.includes(item)));
  const wagering = first.rewardView.wageringRequired;
  for (const item of pending) {
    assert.equal(claimReward(first, item.id, now), true);
    assert.equal(claimReward(second, item.id, now), false);
  }
  assert.equal(first.balance, 1080);
  assert.equal(second.balance, first.balance);
  assert.equal(first.rewardView.wageringRequired, wagering + 10);
  syncRewards(first, noon);
  assert.equal(first.inviteView.records.find(item => item.periodStart === monday).amount, 100);
  assert.equal(first.balance, 1080);
  syncRewards(first, noon + 7 * day);
  assert.equal(first.inviteView.records.find(item => item.periodStart === monday).status, 'expired');
});

test('automatic mode releases exactly once at Monday noon PHT', () => {
  const state = player('invite-auto');
  syncRewards(state, now);
  assert.ok(state.inviteView.records.every(item => item.status === 'claimed'));
  const balance = state.balance;
  syncRewards(state, noon - 1);
  assert.equal(state.balance, balance);
  syncRewards(state, noon);
  syncRewards(state, noon + hour);
  assert.equal(state.balance, balance + 100);
});

test('a rate change reprices the open week only and leaves earlier receipts intact', () => {
  const state = player('recent');
  syncRewards(state, now);
  const released = state.inviteView.records;
  const original = inviteConfig.commission.rate;
  try {
    inviteConfig.commission.rate = 0.08;
    syncRewards(state, now + hour);
    assert.equal(state.inviteView.estimate, 160);
    assert.deepEqual(state.inviteView.records, released);
    syncRewards(state, noon);
    assert.equal(state.inviteView.records.find(item => item.periodStart === monday).amount, 160);
  } finally {
    inviteConfig.commission.rate = original;
  }
});

function login(phone, referralCode, registeredAt) {
  const otp = sendCode('login', phone);
  const {account} = verifyCode('login', phone, demoCode, otp.id, {referralCode, registeredAt});
  return {...player(account.scenario), ledgerAccount:account.memberId, verificationStatus:'unverified'};
}

test('OTP registrations count one level only, including when the inviter belongs to an affiliate', () => {
  const owner = player('invite-locked');
  syncRewards(owner, now);
  const code = inviteCode(owner);
  const direct = login('09050000333', code, now);
  login('09050000333', inviteCode(player('recent')), now + 1);
  setVerification(direct, 'approved', now + 2);
  recordTransfer(direct, {id:'cash', kind:'Deposit', amount:100, status:'Completed'}, now + 3);
  recordBet(direct, {id:'unsettled', category:'Sports', status:'Open', valid:true, stake:100}, now + 4);
  syncRewards(owner, now + 4);
  assert.equal(owner.inviteView.qualifiedCount, 2);
  recordBet(direct, {id:'settled', category:'Slots', status:'Settled', valid:true, stake:100, payout:0}, now + 5);
  syncRewards(owner, now + 5);
  assert.equal(owner.inviteView.unlockedAt, now + 5);
  assert.equal(owner.inviteView.records.length, 3);
  assert.equal(owner.inviteView.estimate, 0);
  assert.equal(approveInviteAffiliate(owner, now + 6), true);
  assert.equal(approveInviteAffiliate(owner, now + 7), false);
  assert.equal(owner.inviteView.agent.code, code);
  assert.equal(owner.inviteView.agent.convertedMemberIds.length, 4);
  login('09050000444', inviteCode(direct), now + 8);
  login('09050000888', code, now + 8);
  syncRewards(direct, now + 9);
  syncRewards(owner, now + 9);
  assert.equal(direct.inviteView.friends.length, 1);
  assert.equal(owner.inviteView.agent.memberIds.length, 5);
  assert.equal(owner.inviteView.friends.length, 4);
  const newest = owner.inviteView.records[0];
  assert.equal(claimReward(owner, newest.id, now + 10), true);
  assert.equal(restoreInviteMember(owner, now + 11), true);
  assert.equal(owner.inviteView.agent, null);
  assert.equal(claimReward(owner, newest.id, now + 12), false);
  assert.equal(owner.balance, 1010);
});

test('custom thresholds, contribution period, rate and Manila settlement schedule', () => {
  const rule = {...inviteConfig, unlockCount:1, qualifyDays:2, contributionDays:3, deposit:80, wager:90,
    settlementWeekday:2, settlementHour:9, settlementMinute:15,
    bonus:{amount:15, multiplier:2, mode:'auto'}, commission:{rate:0.08, multiplier:1, mode:'manual'}};
  const member = friend('config', monday);
  member.deposits[1].amount = 20;
  member.bets[1].stake = 15;
  member.bets.push(bet(monday + day, 300, 50), bet(monday + 3 * day, 1000, 0));
  const tuesday = monday + 8 * day + 9 * hour + 15 * 60000;
  const read = now => inviteSnapshot({members:[member], rule, now});
  assert.equal(read(tuesday - 1).view.nextSettlementAt, tuesday);
  assert.equal(read(tuesday - 1).awards.length, 1);
  const {view, awards:[bonus, commission]} = read(tuesday);
  assert.equal(view.eligibleCount, 0);
  assert.equal(view.qualifiedCount, 1);
  assert.deepEqual([bonus.amount, bonus.multiplier, bonus.mode], [15, 2, 'auto']);
  assert.deepEqual([commission.amount, commission.earnedAt, commission.multiplier], [20, tuesday, 1]);
});

test('manual receipts expire without a wallet credit or wagering requirement', () => {
  const state = player('invite-unlocked');
  syncRewards(state, now);
  const item = state.inviteView.records.find(r => r.status === 'pending');
  const {balance, rewardView:{wageringRequired}} = state;
  syncRewards(state, item.expiresAt);
  assert.equal(state.inviteView.records.find(r => r.id === item.id).status, 'expired');
  assert.equal(claimReward(state, item.id, item.expiresAt), false);
  assert.equal(state.balance, balance);
  assert.equal(state.rewardView.wageringRequired, wageringRequired);
});
