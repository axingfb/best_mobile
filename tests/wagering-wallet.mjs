import test from 'node:test';
import assert from 'node:assert/strict';
import {syncRewards, claimReward, recordTransfer, recordBet} from '../src/reward-ledger.js';
import {bonusOrderId} from '../src/transaction-ids.js';
import {wageringBalances} from '../src/wagering-model.js';

const now = Date.parse('2026-12-15T12:00:00+08:00');
function preview(wageringDemo) {
  const balance = wageringBalances[wageringDemo];
  const state = {loggedIn:true, scenario:'recent', wageringDemo, balance, ledgerAccount:'wagering-demo-' + wageringDemo};
  syncRewards(state, now);
  return state;
}

test('demo links use isolated, memory-only journals with consistent balances and totals', () => {
  const writes = [];
  globalThis.localStorage = {length:0, getItem:() => null, setItem:key => writes.push(key)};
  try {
    for (const [scenario, amount, remaining] of [
      ['active',2840.50,3000], ['partial',150,450], ['complete',150,0], ['cleared',0,0],
      ['redeposit',100,100], ['threshold',10,450], ['low',9.99,0],
    ]) {
      const state = preview(scenario);
      assert.equal(state.balance, amount);
      assert.equal(state.wagering.remaining, remaining);
    }
    const withdrawal = {kind:'Withdrawal', status:'Processing', amount:100, id:'SB-0123'};
    assert.equal(recordTransfer(preview('partial'), withdrawal, now), false);
    assert.equal(recordTransfer(preview('complete'), withdrawal, now), true);
    assert.equal(recordTransfer(preview('cleared'), withdrawal, now), false);
    assert.deepEqual(writes.filter(key => key.startsWith('sbet:reward-ledger:wagering-demo-')), []);
  } finally {
    delete globalThis.localStorage;
  }
});

test('KYC gates withdrawals only, while account restrictions block both transfer types', () => {
  const deposit = {kind:'Deposit', status:'Completed', amount:20, multiplier:1, id:'SB-2801'};
  const withdrawal = {kind:'Withdrawal', status:'Processing', amount:20, id:'SB-2802'};
  for (const [verificationStatus, restricted, canDeposit, canWithdraw] of [
    ['unverified',false,true,false],
    ['review',false,true,false],
    ['approved',false,true,true],
    ['approved',true,false,false],
  ]) {
    const account = 'wallet-kyc-' + verificationStatus + (restricted ? '-restricted' : '');
    const state = {loggedIn:true, scenario:'recent', demoProfile:{wagering:'empty'},
      balance:150, ledgerAccount:account, verificationStatus, restricted};
    syncRewards(state, now);
    assert.equal(state.wagering.remaining, 0, account);
    assert.equal(recordTransfer(state, withdrawal, now), canWithdraw, account);
    assert.equal(recordTransfer(state, deposit, now + 1), canDeposit, account);
    assert.equal(state.balance, canDeposit ? 170 : 150, account);
    assert.equal(state.wagering.remaining, canDeposit ? 20 : 0, account);
    assert.equal(recordTransfer(state, {...withdrawal, id:'SB-2803'}, now + 2), false, account);
  }
});

test('automatically credited awards only count when they have a positive multiplier', () => {
  const state = {loggedIn:true, scenario:'invite-auto', balance:500};
  syncRewards(state, now);
  const credits = state.rewardView.records.filter(r => r.status === 'claimed' && r.multiplier > 0);
  assert.ok(credits.length);
  assert.deepEqual(state.wagering.active.map(r => r.orderId).sort(), credits.map(r => bonusOrderId(r.id)).sort());
});

test('only completed deposits and credited awards create tasks with matching transaction IDs', () => {
  const state = {loggedIn:true, scenario:'new-player', balance:50};
  const deposit = {kind:'Deposit', amount:100, id:'SB-1234', status:'Processing'};
  assert.ok(recordTransfer(state, {...deposit, multiplier:1}, now));
  assert.equal(state.wagering.remaining, 0);
  assert.ok(recordTransfer(state, {...deposit, status:'Completed'}, now + 1));
  assert.ok(recordTransfer(state, {...deposit, status:'Completed', id:'SB-1235', multiplier:0}, now + 2));
  assert.ok(recordTransfer(state, {...deposit, status:'Completed', id:'SB-1236'}, now + 2));
  assert.equal(state.wagering.remaining, 100);
  const id = 'task:starter-deposit';
  assert.ok(claimReward(state, id, now + 3));
  assert.equal(claimReward(state, id, now + 4), false);
  syncRewards(state, now + 5);
  assert.deepEqual(state.wagering.active.map(r => [r.orderId, r.remaining, r.createdAt]), [
    ['SB-00001234', 100, now + 1], [bonusOrderId(id), 15, now + 3],
  ]);
  const bet = {id:'invalid', category:'Slots', stake:110, status:'Settled', payout:110, valid:false};
  assert.ok(recordBet(state, bet, now + 6));
  assert.equal(state.wagering.remaining, 115);
  assert.ok(recordBet(state, {...bet, id:'eligible', valid:true}, now + 7));
  syncRewards(state, now + 8);
  assert.equal(state.wagering.remaining, 5);
  assert.equal(state.wagering.history[0].orderId, 'SB-00001234');
});

test('an open stake protects the round until settlement, then only fresh credits count', () => {
  const state = preview('unsettled');
  assert.equal(state.wagering.remaining, 450);
  const [pending] = state.bets;
  assert.equal(pending.status, 'Open');
  assert.ok(recordBet(state, {...pending, status:'Settled', payout:0}, now + 1));
  assert.equal(state.wagering.remaining, 0);
  assert.equal(state.wagering.history[0].status, 'Cancelled');
  assert.equal(state.wagering.history[0].wagered, 50 + pending.stake);
  assert.ok(recordTransfer(state, {kind:'Deposit', status:'Completed', amount:100, id:'SB-4500', multiplier:1}, now + 2));
  assert.equal(state.wagering.required, 100);
  assert.equal(state.wagering.wagered, 0);
  assert.equal(state.wagering.remaining, 100);
});

test('profile wagering states work without preview links and distinguish empty from complete', () => {
  for (const [wagering, remaining, active, history] of [
    ['empty',0,0,0], ['active',3000,3,2], ['partial',450,1,1], ['complete',0,0,2],
    ['cleared',0,0,2], ['redeposit',100,1,2], ['threshold',450,1,1], ['unsettled',450,1,1], ['low',0,0,2],
  ]) {
    const state = {loggedIn:true, scenario:'recent', demoProfile:{wagering},
      balance:wageringBalances[wagering] ?? 150, ledgerAccount:'profile-test-' + wagering};
    syncRewards(state, now);
    const view = state.wagering;
    assert.deepEqual([view.remaining, view.active.length, view.history.length], [remaining, active, history], wagering);
    assert.equal(state.bets.some(bet => bet.status === 'Open'), wagering === 'unsettled');
    if (wagering === 'complete') assert.ok(view.history.every(task => task.status === 'Completed'));
  }
});
