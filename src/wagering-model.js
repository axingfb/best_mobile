import {dayMs, manilaOffset} from './transaction-calendar.js';

export const wageringBalances = {
  active:2840.50, partial:150, complete:150, cleared:0, redeposit:100,
  threshold:10, unsettled:9.99, low:9.99,
};

const cents = amount => Math.round(amount * 100);
const open = book => book.tasks.filter(task => task.endedAt == null)
  .sort((a, b) => a.createdAt - b.createdAt);

// Call only after a credit has posted (including manually claimed rewards).
export function creditWagering(book, {orderId, type, amount, multiplier, createdAt = Date.now()}) {
  const required = Math.round(cents(amount) * multiplier) / 100;
  if (!(amount > 0 && required > 0) || !Number.isFinite(required) ||
      !orderId || book.tasks.some(task => task.orderId === orderId)) return;
  if (!open(book).length) book.round++;
  book.tasks.push({orderId, type, amount, multiplier, required, createdAt,
    round:book.round, wagered:0, endedAt:null});
}

// A settled stake is consumed once, even if part of it cannot be allocated.
export function settleWagering(book, {betId, amount, settledAt, eligible = true}) {
  if (!eligible || !betId || !Number.isFinite(settledAt) || !Number.isFinite(amount) ||
      amount <= 0 || book.settled.includes(betId)) return;
  book.settled.push(betId);
  let available = cents(amount);
  for (const task of open(book)) {
    if (!available || task.createdAt > settledAt) break;
    const applied = Math.min(available, cents(task.required) - cents(task.wagered));
    task.wagered = (cents(task.wagered) + applied) / 100;
    if (task.wagered === task.required) task.endedAt = settledAt;
    available -= applied;
  }
}

export function clearLowBalance(book, {balance, unsettled, at = Date.now()}) {
  if (!Number.isFinite(balance) || cents(balance) >= 1000 || unsettled !== 0) return;
  for (const task of open(book)) {
    if (task.createdAt <= at) task.endedAt = at;
  }
}

function historyStart(now) {
  // Three Manila calendar months, clamped for dates such as May 31 → Feb 28.
  const date = new Date(now + manilaOffset);
  const year = date.getUTCFullYear(), month = date.getUTCMonth() - 3;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  date.setUTCMonth(month, Math.min(lastDay, date.getUTCDate()));
  return date.getTime() - manilaOffset;
}

function taskView({round, ...task}) {
  const {endedAt, wagered, required} = task;
  const status = endedAt == null
    ? (wagered ? 'In Progress' : 'Not Started')
    : (wagered === required ? 'Completed' : 'Cancelled');
  const remaining = endedAt == null ? (cents(required) - cents(wagered)) / 100 : 0;
  return {...task, status, remaining};
}

export function wageringView(book, now = Date.now()) {
  const active = open(book).map(taskView);
  const cutoff = historyStart(now);
  const history = book.tasks.filter(task => task.endedAt != null && task.endedAt >= cutoff)
    .sort((a, b) => b.endedAt - a.endedAt || b.createdAt - a.createdAt).map(taskView);
  // The history display window must not affect totals for a long-running round.
  const current = active.length ? book.tasks.filter(task => task.round === book.round &&
    (task.endedAt == null || task.required === task.wagered)) : [];
  const required = current.reduce((sum, task) => sum + cents(task.required), 0);
  const wagered = current.reduce((sum, task) => sum + cents(task.wagered), 0);
  return {remaining:(required - wagered) / 100, wagered:wagered / 100, required:required / 100,
    active, history};
}

export function createWagering(scenario = 'active', now = Date.now()) {
  const book = {tasks:[], settled:[], round:0};
  if (scenario === 'empty') return book;
  const ago = days => now - days * dayMs;
  const credit = (orderId, type, amount, multiplier, days) =>
    creditWagering(book, {orderId, type, amount, multiplier, createdAt:ago(days)});
  const settle = (betId, amount, days) =>
    settleWagering(book, {betId, amount, settledAt:ago(days)});
  if (scenario === 'active') {
    // Match the amounts, times and order IDs in Transactions.
    credit('SB-F0000005', 'Deposit', 1600, 1, 15);
    settle('old-deposit', 1600, 14);
    credit('SB-F0000012', 'Bonus', 80, 3, 4);
    settle('old-bonus', 240, 3);
    credit('SB-F0000015', 'Manual Adjustment', 500, 5, 0.35);
    credit('SB-F0000010', 'Bonus', 200, 5, 0.16);
    credit('SB-F0000001', 'Deposit', 500, 1, 0.15);
    settle('current', 1000, 0.1);
    return book;
  }
  credit('SB-D0000001', 'Deposit', 100, 1, 2);
  credit('SB-D0000002', 'Bonus', 50, 10, 1);
  settle('first', 150, 0.5);
  if (scenario === 'complete') settle('final', 450, 0.25);
  if (['cleared', 'redeposit', 'threshold', 'unsettled', 'low'].includes(scenario)) {
    const balance = scenario === 'redeposit' ? 0 : wageringBalances[scenario];
    clearLowBalance(book, {balance, unsettled:scenario === 'unsettled' ? 1 : 0, at:ago(0.5)});
  }
  if (scenario === 'redeposit') credit('SB-D0000003', 'Deposit', 100, 1, 1 / 24);
  return book;
}
