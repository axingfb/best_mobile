import test from 'node:test';
import assert from 'node:assert/strict';
import {affiliateKey, readAffiliate} from '../src/affiliate-store.js';
import {affiliateProfile, availableCash, payCommission, syncAffiliate} from '../src/affiliate-model.js';
import {recordBet, recordTransfer, syncRewards} from '../src/reward-ledger.js';

// Pin every action to one millisecond. Each test has its own in-memory
// storage, including separate wallet journals for both ends of the transfer.
test.beforeEach(t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-14T18:00:00+08:00'));
  const entries = new Map();
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, value:{
    get length() { return entries.size; },
    key:i => [...entries.keys()][i],
    getItem:key => entries.get(key) ?? null,
    setItem:(key, value) => entries.set(key, value),
    removeItem:key => entries.delete(key),
  }});
});

function open(id) {
  const state = {...affiliateProfile('affiliate-' + id), loggedIn:true};
  syncRewards(state);
  syncAffiliate(state);
  return state;
}
function bet(state, id, stake, payout) {
  assert.ok(recordBet(state, {id, stake, payout, category:'Slots', status:'Settled', valid:true}));
}
const payable = id => readAffiliate().statements.find(row => row.agent === id && row.status === 'Pending Payment');
const postings = () => readAffiliate().postings.filter(entry => !entry.opening);

test('payment between bets at the same millisecond preserves prior wagers and funds subsequent ones', async () => {
  const a = open('a'), b = open('b');
  const bill = payable('B');
  bet(a,'before',5000,6000);
  // The recipient is in a game, without a fresh copy of the Affiliate page.
  bet(b,'other-tab',1000,0);
  const before = [a.balance,b.balance];
  await payCommission(a,bill.id);
  syncRewards(b);
  const after = [before[0] - bill.amount, before[1] + bill.amount];
  assert.deepEqual([a.balance,b.balance], after);
  assert.deepEqual(postings().map(p => p.before), before);
  assert.deepEqual(postings().map(p => p.after), after);
  assert.deepEqual(open('a').bets.map(item => item.id), ['before']);
  bet(b,'after',4000,3900);
  const replayed = open('b');
  assert.equal(replayed.balance, b.balance);
  assert.equal(replayed.bets.length, 2);
  assert.equal(replayed.balance, after[1] - 100);
  assert.equal(replayed.rewardView.records.some(r => r.id === bill.id), false);
  await assert.rejects(payCommission(a,bill.id), /already/);
  assert.equal(postings().length, 2);
  assert.equal(open('a').balance, after[0]);
});

test('pending withdrawals reserve funds, successful deposits let an unpaid bill be retried', async () => {
  const a = open('a'), bill = payable('B');
  const hold = {kind:'Withdrawal', amount:3000, id:'reserved', status:'Processing'};
  assert.ok(recordTransfer(a,hold));
  assert.ok(availableCash(a) < bill.amount && a.balance >= bill.amount);
  await assert.rejects(payCommission(a,bill.id), /Insufficient Balance/);
  assert.equal(payable('B').id, bill.id);
  assert.equal(postings().length, 0);
  assert.ok(recordTransfer(a,{id:'deposit', kind:'Deposit', status:'Completed', amount:1000}));
  const balance = a.balance;
  await payCommission(a,bill.id);
  assert.equal(open('a').balance, balance - bill.amount);
  assert.equal(open('b').balance, 5500);
  assert.equal(postings().length, 2);
});

test('a failed commit cannot publish a partial payment or an inbox receipt', async t => {
  const a = open('a'), bill = payable('B'), before = readAffiliate();
  const write = globalThis.localStorage.setItem;
  t.mock.method(globalThis.localStorage, 'setItem', (key, value) => {
    if (key === affiliateKey) throw new Error('Storage unavailable');
    write(key, value);
  });
  await assert.rejects(payCommission(a,bill.id), /Storage unavailable/);
  assert.deepEqual(readAffiliate(), before);
  assert.equal(a.balance, 5800.50);
});

test('two stale views confirming the same statement debit the wallet once', async () => {
  const first = open('a'), second = open('a'), bill = payable('B');
  const results = await Promise.allSettled([payCommission(first,bill.id),payCommission(second,bill.id)]);
  assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled','rejected']);
  assert.equal(postings().length, 2);
  assert.equal(open('a').balance, 2800.50);
  assert.equal(open('b').balance, 5500);
});

test('platform and two direct payments settle once, including a previously unopened recipient', async () => {
  const a = open('a');
  const review = readAffiliate().statements.find(row => row.agent === 'A' && row.status === 'Pending Review');
  await payCommission(a,review.id,true);
  await payCommission(a,payable('B').id);
  const b = open('b');
  await payCommission(b,payable('C').id);
  assert.deepEqual(['a','b','c'].map(id => open(id).balance), [6800.50,3500,3200]);
  assert.equal(postings().length, 5);
  for (const entry of postings().filter(p => p.amount > 0)) {
    const notices = readAffiliate().messages.filter(m => m.owner === entry.owner &&
      m.title === 'Commission received' && m.action.params.id === entry.statementId);
    assert.equal(notices.length, 1);
  }
});
