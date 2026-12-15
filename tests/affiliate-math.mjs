// node --test tests/affiliate-math.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {monthKey, monthStart, period, stats, rateAt, seedHistory, settle, pay} from '../src/affiliate-math.js';

const now = Date.parse('2026-12-14T18:00:00+08:00');
const day = 86400000;
const empty = () => ({users:{}, members:[], events:[], statements:[], postings:[]});
const agent = (id, parent, rate, balance, approvedAt = monthStart('2026-05')) => ({
  id, parent, rate, balance, approvedAt, status:'Approved', rates:[{at:approvedAt, rate}],
  links:[0,1,2,3].map(i => ({code:id + i})),
});
const dbFixture = () => {
  const db = empty();
  db.users = {
    A:agent('A', null, 40, 5800.50), B:agent('B', 'A', 30, 2500),
    C:agent('C', 'B', 20, 500), D:agent('D', 'A', 25, 1100),
  };
  seedHistory(db, now);
  return db;
};
const bill = (db, id, month) => db.statements.find(r => r.agent === id && r.month === month);

test('Manila local ranges include both selected dates, Monday and the year boundary', () => {
  const monday = now - day * .75;
  assert.equal(monthKey(monthStart('2027-01') - 1), '2026-12');
  assert.equal(monthStart('2027-01'), Date.parse('2026-12-31T16:00:00Z'));
  assert.deepEqual(period('Today', now), [monday, now + 1]);
  assert.deepEqual(period('Yesterday', now), [monday - day, monday]);
  assert.deepEqual(period('This Week', now), [monday, now + 1]);
  assert.deepEqual(period('Last 7 Days', now), [monday - 6 * day, now + 1]);
  assert.deepEqual(period('Last Month', now), [monthStart('2026-11'), monthStart('2026-12')]);
  assert.deepEqual(period('Custom', now, '2026-12-13', '2026-12-14'), [monday - day, monday + day]);
});

test('wagers minus payouts, bonuses, VIP, cashback and one combined fee', () => {
  const db = dbFixture();
  const row = bill(db, 'A', '2026-06');
  assert.deepEqual([row.wager, row.payout, row.bonus, row.vip, row.cashback, row.fee],
    [10000, 8000, 500, 100, 100, 300]);
  assert.equal(row.net, 1000);
  assert.equal(row.amount, 400);
  const start = db.statements.length;
  const report = stats(db, 'A', period('Custom', now, '2026-06-01', '2026-06-30'));
  assert.equal(report.amount, row.amount);
  assert.equal(db.statements.length, start);
});

test('irreducible commissions, monthly loss carry and negative parent take-home', () => {
  const db = dbFixture();
  const amounts = ['07','08','09'].map(label => {
    const r = bill(db, 'A', '2026-' + label);
    return [r.net, r.previous, r.commissionable, r.amount, r.next, r.status];
  });
  assert.deepEqual(amounts, [
    [-100000, 0, 0, 0, 100000, 'No Commission'],
    [60000, 100000, 0, 0, 40000, 'No Commission'],
    [80000, 40000, 40000, 16000, 0, 'Paid'],
  ]);
  const report = stats(db, 'A', period('Custom', now, '2026-07-01', '2026-09-30'));
  assert.equal(report.amount, 16000);
  const oct = bill(db, 'A', '2026-10');
  assert.deepEqual([oct.net, oct.amount, oct.netAmount], [7000, 2800, -200]);
  assert.equal(bill(db, 'B', '2026-10').amount, 3000);
  assert.equal(bill(db, 'D', '2026-07').amount, 50000);
});

test('own bets excluded, approval cutoff exact, direct filters never expose deeper members', () => {
  const db = empty(), start = monthStart('2026-12');
  db.users.A = agent('A', null, 40, 1);
  db.users.B = agent('B', 'A', 30, 1, now);
  db.members = [
    {parent:'A', id:'memberB', code:'A0', joinedAt:start, endedAt:now},
    {parent:'B', id:'memberC', code:'B0', registeredAt:start - 365 * day, joinedAt:now},
  ];
  db.events = [
    {id:'A', at:now - 1, wager:3000},
    {id:'memberB', at:now - 1, wager:100},
    {id:'memberB', at:now, wager:5000},
    {id:'memberC', at:now - 1, wager:2000},
    {id:'memberC', at:now, wager:300},
  ];
  const current = period('This Month', now);
  const before = stats(db, 'A', [start, now]);
  assert.equal(before.registered, 1);
  assert.equal(before.net, 100);
  const team = stats(db, 'A', current);
  assert.equal(team.registered, 1);
  assert.equal(team.valid, 0);
  assert.equal(team.net, 400);
  assert.equal(team.amount, 160);
  assert.equal(stats(db, 'A', current, {direct:true}).net, 100);
  assert.equal(stats(db, 'A', current, {member:'memberC'}).net, 0);
  assert.equal(stats(db, 'A', current, {code:'B0'}).net, 0);
  assert.equal(stats(db, 'B', current, {member:'memberC'}).net, 300);
});

test('roll up deep teams once, preserving centavos and equal parent/child rates', () => {
  const db = empty();
  for (let i = 0; i < 2048; i++) {
    const id = 'u' + i;
    db.users[id] = agent(id, i ? 'u' + (i - 1) : null, 37.5, 0, now - day);
  }
  db.members.push({parent:'u2047', id:'m', joinedAt:now - 1});
  db.events.push({at:now, id:'m', wager:100.03, payout:0.01, fee:0.01});
  const range = period('Today', now);
  const {registered, net, amount} = stats(db, 'u0', range);
  assert.deepEqual([registered, net, amount], [1,100.01,37.50]);
  assert.equal(stats(db, 'u0', range, {direct:true}).registered, 0);
  assert.equal(stats(db, 'u1', range).amount, amount);
});

test('rate changes apply from the next month, settlement locks at noon PHT', () => {
  const db = dbFixture(), jan = monthStart('2027-01');
  const oct = structuredClone(bill(db, 'B', '2026-10'));
  const dec = structuredClone(bill(db, 'B', '2026-12'));
  db.users.B.rates.push({at:jan, rate:40});
  db.events.push({id:'SB-7401', at:jan, wager:100});
  assert.equal(rateAt(db.users.B, jan - 1), 30);
  assert.equal(rateAt(db.users.B, jan), 40);
  const noon = jan + day / 2;
  settle(db, noon - 1);
  assert.equal(bill(db, 'B', '2026-12').status, 'Estimated');
  settle(db, noon);
  const locked = bill(db, 'B', '2026-12');
  assert.equal(locked.status, 'Pending Payment');
  assert.equal(locked.createdAt, noon);
  assert.equal(locked.amount, dec.amount);
  assert.equal(bill(db, 'B', '2027-01').amount, 40);
  assert.deepEqual(bill(db, 'B', '2026-10'), oct);
  const length = db.statements.length;
  settle(db, noon + 1);
  assert.equal(db.statements.length, length);
  assert.equal(bill(db, 'B', '2026-12'), locked);
});

test('A and B can pay before receiving, then platform receipt reconciles all wallets', () => {
  const db = dbFixture();
  const [a,b,c] = ['A','B','C'].map(id => bill(db,id,'2026-11'));
  assert.deepEqual([a.amount, b.amount, c.amount], [4000,3000,2000]);
  assert.deepEqual([a.netAmount, b.netAmount, c.netAmount], [1000,1000,2000]);
  assert.ok(db.postings.every(entry => entry.opening));
  pay(db, 'B', c.id, now, 2500);
  pay(db, 'A', b.id, now + 1, 5800.50);
  assert.equal(a.status, 'Pending Review');
  assert.equal(db.users.A.balance, 2800.50);
  pay(db, null, a.id, now + 2);
  assert.deepEqual(['A','B','C'].map(id => db.users[id].balance), [6800.50,3500,2500]);
  assert.equal(db.postings.filter(item => !item.opening).length, 5);
  for (const row of [b,c]) {
    const pair = db.postings.filter(entry => entry.statementId === row.id);
    assert.equal(row.status, 'Paid');
    assert.equal(pair.length, 2);
    assert.equal(pair[0].other, pair[1].owner);
    assert.equal(pair[1].other, pair[0].owner);
    assert.equal(pair[0].amount, -pair[1].amount);
    assert.equal(pair[0].at, row.paidAt);
    for (const tx of pair) assert.equal(tx.before + tx.amount, tx.after);
  }
  const after = structuredClone(db);
  assert.throws(() => pay(db, 'A', b.id, now + 3, 6800.50), /already/);
  assert.deepEqual(db, after);
});

test('wrong payer, frozen funds, low cash and non-payable statements are inert', () => {
  const db = dbFixture();
  const before = structuredClone(db);
  const id = (agent, month='11') => bill(db,agent,'2026-' + month).id;
  for (const [payer, statement, available] of [
    ['A',id('D','07'),5800.50], ['A',id('D','07'),999999],
    ['A',id('B'),2999.99], ['A',id('B'),undefined],
    ['A',id('C'),5800.50], ['A',id('A'),5800.50], [null,id('B')],
    ['A',id('B','12'),5800.50], ['A',id('B','08'),5800.50],
    ['B',id('C','10'),2500], ['B','unknown',2500],
  ]) assert.throws(() => pay(db, payer, statement, now, available));
  assert.deepEqual(db, before);
});
