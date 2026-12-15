import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearLowBalance, createWagering, creditWagering, settleWagering, wageringView,
} from '../src/wagering-model.js';

const now = Date.parse('2026-12-15T12:00:00+08:00');
const preview = scenario => wageringView(createWagering(scenario, now), now);
const totals = view => [view.wagered, view.required, view.remaining];

test('new player starts without tasks and receives a first requirement only on a posted credit', () => {
  const book = createWagering('empty', now);
  assert.deepEqual(wageringView(book, now), {wagered:0, required:0, remaining:0, active:[], history:[]});
  creditWagering(book, {orderId:'first-reward', type:'Bonus', amount:50, multiplier:10, createdAt:now});
  const view = wageringView(book, now);
  assert.deepEqual(totals(view), [0, 500, 500]);
  assert.equal(view.active[0].status, 'Not Started');
});

test('default scenario matches Transactions, in FIFO order with newest history first', () => {
  const view = preview('active');
  assert.deepEqual(totals(view), [1000, 4000, 3000]);
  assert.deepEqual(view.active.map(t => [t.type, t.orderId, t.status, t.remaining]), [
    ['Manual Adjustment', 'SB-F0000015', 'In Progress', 1500],
    ['Bonus', 'SB-F0000010', 'Not Started', 1000],
    ['Deposit', 'SB-F0000001', 'Not Started', 500],
  ]);
  assert.deepEqual(view.history.map(t => t.orderId), ['SB-F0000012', 'SB-F0000005']);
});

test('partially completed round counts the full deposit and 10% of the bonus', () => {
  const view = preview('partial');
  assert.deepEqual(totals(view), [150, 600, 450]);
  assert.equal(view.wagered / view.required, 0.25);
  assert.deepEqual(view.active.map(t => [t.type, t.wagered, t.required]), [['Bonus', 50, 500]]);
  assert.deepEqual(view.history.map(t => [t.type, t.status, t.remaining]), [['Deposit', 'Completed', 0]]);
  const complete = preview('complete');
  assert.deepEqual(totals(complete), [0, 0, 0]);
  assert.deepEqual(complete.history.map(t => t.status), ['Completed', 'Completed']);
});

test('low balance needs both conditions and preserves progress without carrying cancelled amounts forward', () => {
  for (const key of ['threshold', 'unsettled']) assert.equal(preview(key).remaining, 450);
  for (const key of ['cleared', 'low']) {
    const view = preview(key);
    assert.deepEqual(totals(view), [0, 0, 0]);
    assert.deepEqual(view.history.map(t => [t.type, t.status, t.wagered, t.remaining]), [
      ['Bonus', 'Cancelled', 50, 0], ['Deposit', 'Completed', 100, 0],
    ]);
  }
  const fresh = preview('redeposit');
  assert.deepEqual(totals(fresh), [0, 100, 100]);
  assert.deepEqual(fresh.history, preview('cleared').history);
});

test('zero balance with an open bet waits, then applies the settled stake before cancellation', () => {
  const book = createWagering('active', now);
  clearLowBalance(book, {balance:0, unsettled:1, at:now});
  assert.equal(wageringView(book, now).active.length, 3);
  settleWagering(book, {betId:'last', amount:1750, settledAt:now});
  clearLowBalance(book, {balance:0, unsettled:0, at:now});
  const view = wageringView(book, now);
  assert.equal(view.remaining, 0);
  assert.deepEqual(view.history.filter(t => t.status === 'Cancelled').map(t => t.wagered), [0, 250]);
});

test('ignore unconfigured, zero, negative or duplicate credits, and consume each eligible settlement only once', () => {
  const book = createWagering('complete', now);
  const deposit = {type:'Deposit', amount:0.10, orderId:'early', createdAt:now, multiplier:1};
  for (const multiplier of [undefined, 0, -1]) creditWagering(book, {...deposit, multiplier});
  creditWagering(book, {...deposit, amount:-1});
  assert.equal(wageringView(book, now).remaining, 0);
  const bonus = {orderId:'later', type:'Bonus', amount:0.20, multiplier:2, createdAt:now + 1};
  creditWagering(book, bonus);
  creditWagering(book, deposit);
  creditWagering(book, bonus);
  const bet = {betId:'valid', amount:0.30, settledAt:now + 2};
  settleWagering(book, {...bet, betId:'pending', settledAt:null});
  settleWagering(book, {...bet, betId:'void', eligible:false});
  assert.deepEqual(totals(wageringView(book, now + 2)), [0, 0.50, 0.50]);
  settleWagering(book, bet);
  settleWagering(book, bet);
  const view = wageringView(book, now + 2);
  assert.deepEqual(totals(view), [0.30, 0.50, 0.20]);
  assert.equal(view.active[0].orderId, 'later');
  settleWagering(book, {...bet, betId:'large', amount:100});
  creditWagering(book, {...deposit, orderId:'new', createdAt:now + 3});
  assert.deepEqual(totals(wageringView(book, now + 3)), [0, 0.10, 0.10]);
});

test('history uses three calendar months in Manila and never expires active tasks or changes the round', () => {
  const end = Date.parse('2024-05-31T01:00:00+08:00');
  const cutoff = Date.parse('2024-02-29T01:00:00+08:00');
  const book = createWagering('partial', cutoff + 12 * 3600000);
  assert.equal(wageringView(book, end).history.length, 1);
  const later = wageringView(book, end + 1);
  assert.equal(later.history.length, 0);
  assert.equal(later.active.length, 1);
  assert.deepEqual(totals(later), [150, 600, 450]);
});
