import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredPlayer, profileVersion} from '../src/player-profile.js';
import {playerConfig} from '../src/player-config.js';
import {syncRewards, setVerification, claimReward, recordTransfer} from '../src/reward-ledger.js';
import {hasWalletPassword, verifyWalletPassword} from '../src/auth-model.js';
import {openingMember} from '../src/vip-model.js';
import {promotionMessages} from '../src/inbox-promotions.js';

const now = Date.parse('2026-12-15T12:00:00+08:00');
const task = (user, id) => user.rewardView.tasks.find(t => t.id === id);
const fixture = {...playerConfig, preset:'custom', balance:null, restricted:false, checkedIn:false,
  processingWithdrawal:false, sampleHistory:true, referral:'active', vip:{tier:'none'}, kyc:'basic', wagering:'active'};
function player(patch, id = crypto.randomUUID()) {
  const user = configuredPlayer(id, {...fixture, ...patch});
  syncRewards(user, now);
  return user;
}

test('all KYC states agree with Starter Tasks, document access and review locks', () => {
  for (const [kyc, status, documents] of [
    ['basic','open',false],['rejected','open',true],['review','review',false],['approved','pending',true],
  ]) {
    const u = player({kyc});
    assert.equal(u.kyc.review, kyc);
    assert.equal(!!u.kyc.submission, documents);
    assert.equal(u.pendingVerification, kyc === 'review');
    assert.equal(task(u,'kyc').status, status);
    assert.equal(u.verificationStatus, ['basic','rejected'].includes(kyc) ? 'unverified' : kyc);
  }
});

test('review and approval survive reload and a fresh profile starts separately', () => {
  const u = player({kyc:'basic'});
  assert.ok(setVerification(u,'review',now));
  assert.equal(u.kyc.review, 'review');
  assert.ok(setVerification(u,'approved',now));
  assert.ok(u.kyc.submission.photos.front);
  const restored = player({kyc:'basic'},u.ledgerAccount);
  assert.equal(restored.kyc.review, 'approved');
  assert.equal(task(restored,'kyc').status, 'pending');
  assert.equal(player({kyc:'basic'}).kyc.review, 'basic');
});

test('VIP levels set XP and targeted messages, explicit XP respects tier boundaries', () => {
  for (const [tier, expected] of Object.entries({none:10, bronze:420, silver:690, gold:1220, platinum:4400, diamond:13500})) {
    const u = player({vip:{tier}});
    assert.equal(u.vipView.tier,tier);
    assert.equal(u.vipView.lifetimeXp,expected);
    assert.equal(promotionMessages(u,now).some(m => m.id === 'promo:payday-vip'), expected >= 1000);
  }
  assert.deepEqual(openingMember('recent',{lifetimeXp:645,monthlyXp:700}), {tier:'silver',lifetimeXp:645,monthlyXp:645});
  assert.equal(openingMember('recent',{tier:'bronze',lifetimeXp:1000}).tier,'bronze');
  assert.equal(openingMember('recent',{tier:'diamond',lifetimeXp:400}).lifetimeXp,10000);
});

test('opening auto credits respect the configured snapshot, subsequent claims create new tasks', () => {
  for (const referral of ['empty','locked','unlocked','active','zero','agent','auto']) {
    const u = player({referral, kyc:'approved', checkedIn:true, wagering:'complete', balance:405.25});
    assert.equal(task(u,'check-in').status,'claimed');
    assert.equal(u.balance,405.25);
    assert.equal(u.wagering.remaining,0);
    assert.ok(claimReward(u,'task:kyc',now + 1));
    assert.equal(u.balance,410.25);
    assert.equal(u.wagering.remaining,5);
  }
});

test('empty history, pending withdrawals, zero balance and wallet restrictions', () => {
  const u = player({sampleHistory:false, referral:'empty', wagering:'empty', balance:0});
  assert.equal(u.records.length + u.bets.length + u.rewardView.records.length,0);
  assert.equal(u.wagering.active.length + u.wagering.history.length,0);
  assert.equal(u.balance,0);
  const pending = player({processingWithdrawal:true, balance:125, wagering:'complete'});
  assert.equal(task(pending,'withdrawal').status,'processing');
  assert.equal(pending.records.find(r => r.status === 'Processing').amount,125);
  const blocked = player({restricted:true});
  assert.equal(recordTransfer(blocked,{id:'SB-1444',kind:'Deposit',amount:100,status:'Completed'},now),false);
});

test('game IDs, password setup and betting limit use the selected profile', async () => {
  const u = player({recentGames:0,favorites:['stake-plinko','unknown','stake-plinko'],walletPasswordSet:true,
    loginPasswordSet:false,dailyLimit:100});
  assert.deepEqual(u.historyIds,[]);
  assert.deepEqual(u.favorites,['stake-plinko']);
  assert.equal(u.limits.daily,100);
  assert.equal(u.passwordsSet.login,false);
  assert.equal(hasWalletPassword(u),true);
  await verifyWalletPassword(u,'123456');
  assert.equal(hasWalletPassword(player({walletPasswordSet:false})),false);
});

test('configuration changes and reversions get fresh identities without erasing unrelated data', () => {
  const storage = new Map([['other','keep']]);
  globalThis.localStorage = {getItem:key => storage.get(key),setItem:(key,v) => storage.set(key,v)};
  try {
    const id = profileVersion(fixture);
    assert.equal(profileVersion({...fixture}),id);
    assert.notEqual(profileVersion({...fixture,kyc:'approved'}),id);
    assert.notEqual(profileVersion(fixture),id);
    assert.equal(storage.get('other'),'keep');
  } finally { delete globalThis.localStorage; }
});
