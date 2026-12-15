import {dayMs, manilaOffset} from './transaction-calendar.js';

const hour = dayMs / 24;
const cents = value => Math.round((value ?? 0) * 100);
const fields = ['deposit','withdrawal','wager','payout','bonus','vip','cashback','fee'];
const zeroes = () => Object.fromEntries(fields.map(field => [field, 0]));
const midnight = at => Math.floor((at + manilaOffset) / dayMs) * dayMs - manilaOffset;
const dateStart = date => Date.parse(date + 'T00:00:00+08:00');
export const monthKey = at => new Date(at + manilaOffset).toISOString().slice(0, 7);
export const monthStart = key => dateStart(key + '-01');

function shiftMonth(at, offset) {
  const date = new Date(at + manilaOffset);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) - manilaOffset;
}

// Report ranges are half-open, including the current millisecond. No period
// shares a transaction on its boundary with the preceding period.
export function period(label, now, from, to) {
  const today = midnight(now);
  switch (label) {
    case 'Today': return [today, now + 1];
    case 'Yesterday': return [today - dayMs, today];
    case 'This Week': return [today - ((new Date(today + manilaOffset).getUTCDay() + 6) % 7) * dayMs, now + 1];
    case 'Last 7 Days': return [today - 6 * dayMs, now + 1];
    case 'Last Month': return [shiftMonth(now, -1), shiftMonth(now, 0)];
    case 'Custom': return [dateStart(from), dateStart(to) + dayMs];
    default: return [shiftMonth(now, 0), now + 1];
  }
}

export function rateAt(user, at) {
  let active;
  for (const row of user.rates || []) {
    if (row.at <= at && (!active || row.at >= active.at)) active = row;
  }
  return active?.rate ?? user.rate;
}

// Work in centavos and basis points. Each node gets its own carry, with one
// rounding operation after combining all positive and negative contributions.
const profit = t => t.wager - t.payout - t.bonus - t.vip - t.cashback - t.fee;
function commission(netCents, previous, rate) {
  const eligible = netCents - cents(previous);
  const commissionable = Math.max(0, eligible);
  return {
    previous, commissionable:commissionable / 100,
    amount:Math.round(commissionable * Math.round(rate * 100) / 10000) / 100,
    next:Math.max(0, -eligible) / 100,
  };
}

// Aggregate arbitrary depth iteratively. Only totals leave this function.
// Channel and member filters are local to the requesting agent.
function team(db, id, end, direct) {
  const scope = new Map();
  const root = db.users[id];
  if (root?.approvedAt == null || root.approvedAt >= end) return scope;
  scope.set(id, root.approvedAt);
  if (direct) return scope;
  const children = new Map();
  for (const user of Object.values(db.users)) {
    if (user.parent == null || user.approvedAt == null || user.approvedAt >= end) continue;
    if (!children.has(user.parent)) children.set(user.parent, []);
    children.get(user.parent).push(user);
  }
  // Map iteration visits newly appended entries. Visiting each ID once
  // prevents duplicate contributions even if a demo reference is malformed.
  for (const [parent, from] of scope) {
    for (const user of children.get(parent) || []) {
      if (!scope.has(user.id)) scope.set(user.id, Math.max(from, user.approvedAt));
    }
  }
  return scope;
}

function performance(db, id, [start, end], {direct, code, member} = {}, monthly) {
  const scope = team(db, id, end, direct || code || member);
  const people = new Map();
  let registered = 0, newMembers = 0, depositing = 0, valid = 0, active = 0;
  for (const row of db.members) {
    if (!scope.has(row.parent) || (code && row.code !== code) || (member && row.id !== member)) continue;
    const joined = Math.max(scope.get(row.parent), row.joinedAt ?? row.registeredAt);
    const left = row.endedAt ?? Infinity;
    if (joined >= end || left <= start || left <= joined) continue;
    // A conversion removes the person from today's roster. Earlier activity
    // stays in the original agent's period and ends exactly at approval.
    const current = left >= end;
    people.set(row.id, {from:Math.max(joined, start), until:Math.min(end, left), current, active:false});
    if (!current) continue;
    registered++;
    if (joined >= start) newMembers++;
    if (row.deposit && (row.depositAt ?? joined) < end) depositing++;
    if (row.valid && (row.validAt ?? joined) < end) valid++;
  }
  const totals = zeroes();
  for (const event of db.events) {
    const person = people.get(event.id);
    if (!person || event.at < person.from || event.at >= person.until) continue;
    if (event.wager > 0 && person.current && !person.active) {
      person.active = true;
      active++;
    }
    const before = profit(totals);
    for (const field of fields) totals[field] += cents(event[field]);
    if (monthly) {
      const month = monthKey(event.at);
      monthly.set(month, (monthly.get(month) || 0) + profit(totals) - before);
    }
  }
  const net = profit(totals) / 100;
  for (const field of fields) totals[field] /= 100;
  return {registered, newMembers, depositing, valid, active, ...totals, net};
}

// Custom ranges are read-only estimates. Split at month boundaries for rate
// changes. Carry applies to the agent's whole team, never to each channel.
export function stats(db, id, range, options = {}) {
  const monthly = new Map();
  const result = performance(db, id, range, options, monthly);
  const whole = !(options.direct || options.member || options.code);
  let amount = 0;
  for (const [month, net] of monthly) {
    const row = db.statements.find(item => item.agent === id && item.month === month);
    const rate = row?.rate ?? rateAt(db.users[id], Math.min(range[1], shiftMonth(monthStart(month), 1)) - 1);
    amount += cents(commission(net, whole ? row?.previous || 0 : 0, rate).amount);
  }
  return {...result, amount:amount / 100};
}

// Lock each calendar month at noon PHT on the first. Old bills, including
// zero-amount months, are immutable. Only estimates can be rebuilt.
export function settle(db, now) {
  const key = (agent, month) => agent + '/' + month;
  const bills = new Map(db.statements.map(row => [key(row.agent, row.month), row]));
  const updated = [];
  for (const agent of Object.values(db.users)) {
    if (agent.approvedAt == null || agent.approvedAt > now) continue;
    let previous = 0;
    for (let start = shiftMonth(agent.approvedAt, 0); start <= now; start = shiftMonth(start, 1)) {
      const month = monthKey(start);
      const locked = bills.get(key(agent.id, month));
      if (locked && locked.status !== 'Estimated') {
        previous = locked.next;
        continue;
      }
      const end = shiftMonth(start, 1), due = end + 12 * hour;
      const range = [start, Math.min(now + 1, end)];
      const totals = performance(db, agent.id, range);
      const rate = rateAt(agent, range[1] - 1);
      const result = commission(cents(totals.net), previous, rate);
      const status = now < due ? 'Estimated' : !result.amount ? 'No Commission'
        : agent.parent ? 'Pending Payment' : 'Pending Review';
      const row = {
        id:'AF-' + month.replace('-', '') + '-' + agent.id, agent:agent.id, month,
        status, createdAt:now < due ? null : due, paidAt:null, rate, ...totals, ...result,
      };
      bills.set(key(agent.id, month), row);
      updated.push(row);
      previous = row.next;
    }
  }
  const owed = new Map();
  for (const row of bills.values()) {
    const parent = db.users[row.agent]?.parent;
    if (!parent) continue;
    const id = key(parent, row.month);
    owed.set(id, (owed.get(id) || 0) + cents(row.amount));
  }
  for (const row of updated) {
    row.netAmount = (cents(row.amount) - (owed.get(key(row.agent, row.month)) || 0)) / 100;
  }
  db.statements = [...bills.values()].sort((a, b) => b.month.localeCompare(a.month));
  return db.statements;
}

// Called after wallet verification with freshly read available cash. Both
// transfers, their receipt and the status change share one DB commit.
export function pay(db, payerId, statementId, now, available) {
  const row = db.statements.find(item => item.id === statementId);
  const payee = db.users[row?.agent];
  const payer = db.users[payerId];
  const platform = payerId === null;
  if (!row || !payee || (payee.parent ?? null) !== payerId ||
      (!platform && (!payer || payer.approvedAt == null || payer.approvedAt > now || payerId === row.agent
        || (payer.status && payer.status !== 'Approved')))) {
    throw new Error('Only direct sub-agent payments are allowed.');
  }
  if (row.status === 'Paid' || db.postings.some(item => item.statementId === row.id)) {
    throw new Error('This statement has already been paid.');
  }
  if (row.status !== (platform ? 'Pending Review' : 'Pending Payment') ||
      row.createdAt == null || row.createdAt > now || !Number.isFinite(row.amount) || row.amount <= 0) {
    throw new Error('This statement is not payable.');
  }
  if (!platform && (!Number.isFinite(available) || !Number.isFinite(payer.balance) ||
      cents(Math.min(available, payer.balance)) < cents(row.amount))) {
    throw new Error('Insufficient Balance');
  }
  if (!Number.isFinite(payee.balance)) throw new Error('Wallet unavailable.');
  const posting = (user, other, amount) => ({
    id:row.id + (amount > 0 ? '-IN' : '-OUT'), statementId:row.id,
    owner:user.id, other, at:now, amount, before:user.balance, after:(cents(user.balance) + cents(amount)) / 100,
  });
  const entries = [posting(payee, payerId ?? 'Platform', row.amount)];
  if (!platform) entries.unshift(posting(payer, payee.id, -row.amount));
  for (const entry of entries) db.users[entry.owner].balance = entry.after;
  db.postings.push(...entries);
  row.status = 'Paid';
  row.paidAt = now;
  return row;
}

// All example statements come from member activity, using the same code as
// subsequent settlements. The first preview fixes the time anchor.
export function seedHistory(db, now) {
  const month = shiftMonth(now, 0);
  const groups = {
    A:['Mi***a','Lo***z','Ka***o','Em***a','Je***y','La***o','Ha***i','No***n'],
    B:['Ed***i','Ca***a','Sa***n','Lu***s','Ni***k','Be***a','Ma***o'],
    C:['Pi***o','Za***h','Jo***a','Le***a','Mo***n'],
    D:['An***a','Ra***n','We***y','Fr***k','Do***a','Da***e'],
  };
  function event(id, at, values) {
    db.events.push({id, at, ...zeroes(), ...values});
  }
  const oldest = {};
  for (const [index, [parent, names]] of Object.entries(groups).entries()) {
    const {links, approvedAt} = db.users[parent];
    names.forEach((name, i) => {
      const id = 'SB-' + (7301 + 100 * index + i);
      const link = links[i % links.length];
      const joinedAt = Math.max(approvedAt, i < 3 ? shiftMonth(month, -6 + i) + (i + 2) * dayMs
        : i === 3 ? shiftMonth(month, -1) + (7 + index) * dayMs
        : i === 4 ? Math.max(midnight(now), now - (index + 1) * hour)
        : Math.max(month, now - (i - 4 + index) * dayMs));
      const deposit = i !== 4;
      db.members.push({id, parent, name, code:link.code, registeredAt:joinedAt, joinedAt, deposit, valid:i < 3 || i === 5});
      if (!i) oldest[parent] = id;
      if (deposit) event(id, joinedAt, {deposit:500 * (1 + i)});
      // Mix active and inactive, valid and unqualified members. Invalid
      // qualification does not exclude a valid wager from net profit.
      if (i === 1 || !deposit) return;
      for (let day = midnight(now), ago = 0; day >= month; day -= dayMs, ago++) {
        const at = Math.min(now, day + (10 + i + index) * hour);
        if (at < joinedAt || (ago + 3 * i + index) % 4 === 1) continue;
        const seed = (13 * i + 17 * index + 7 * ago) % 29;
        event(id, at, {
          wager:1000 + seed * 75, payout:540 + seed * 85 + (seed % 5 === 0 ? 800 : 0),
          bonus:seed % 3 ? 0 : 50, vip:i === 0 ? 25 : 0, cashback:15, fee:25 + seed,
          withdrawal:seed % 7 ? 0 : 500,
        });
      }
    });
  }
  const earning = (agent, offset, activity) =>
    event(oldest[agent], shiftMonth(month, offset) + 14 * dayMs + 13 * hour, activity);
  earning('A', -6, {wager:10000, payout:8000, bonus:500, vip:100, cashback:100, fee:300});
  // Team A: -100,000 → +60,000 → +80,000, with D's own carry independent.
  earning('A', -5, {wager:100000, payout:400000});
  earning('D', -5, {wager:250000, payout:50000});
  earning('A', -4, {wager:100000, payout:40000});
  earning('A', -3, {wager:120000, payout:44000});
  earning('D', -3, {wager:6000, payout:2000});
  // A earns 2,800 and owes B 3,000. A's personal result stays negative.
  earning('A', -2, {wager:5000, payout:8000});
  earning('C', -2, {wager:20000, payout:10000});
  // Open for payment in the latest completed month: 4,000 → 3,000 → 2,000.
  earning('C', -1, {wager:15000, payout:5000});
  settle(db, now);

  // Prior receipts are already in each account's opening cash. Play them
  // through historical balances so today's wallet is never credited twice.
  const history = {...db, users:Object.fromEntries(Object.entries(db.users).map(([id, user]) => [id, {...user}]))};
  const last = monthKey(shiftMonth(month, -1));
  for (const row of [...db.statements].sort((a, b) => a.month.localeCompare(b.month))) {
    if (row.month >= last || !row.amount || !oldest[row.agent]) continue;
    if (row.agent === 'D' && row.month === monthKey(shiftMonth(month, -5))) continue;
    const parent = history.users[row.agent].parent ?? null;
    const at = row.createdAt + (1 + ['A','B','C','D'].indexOf(row.agent)) * hour;
    pay(history, parent, row.id, at, history.users[parent]?.balance);
  }
  for (const entry of history.postings) entry.opening = true;
}
