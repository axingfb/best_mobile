import {inviteConfig, inviteActivity} from './invite-config.js';
import {dayMs as day, manilaOffset} from './transaction-calendar.js';

const week = 7 * day;
const hour = day / 24;
const cents = value => Math.round(value * 100);
const date = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Manila', month:'short', day:'numeric'});

// Monday 00:00 PHT. Use half-open intervals so two weeks never share a wager.
function monday(at) {
  const local = at + manilaOffset;
  return Math.floor(local / day) * day - manilaOffset - (new Date(local).getUTCDay() + 6) % 7 * day;
}

const releaseOffset = rule => (rule.settlementWeekday - 1) * day + rule.settlementHour * hour + rule.settlementMinute * 60000;

function thresholdAt(events, amount, field, from, through) {
  let total = 0;
  for (const event of events) {
    if (event.at < from || event.at > through) continue;
    total += cents(event[field]);
    if (total >= cents(amount)) return event.at;
  }
  return null;
}

// Only qualification flags and masked names leave the model. A failed deadline
// freezes the checklist, while a qualified friend never loses that status.
function qualification(member, now, cutoff, rule) {
  const {id, name, registeredAt, verifiedAt, deposits, bets} = member;
  const deadline = registeredAt + rule.qualifyDays * day;
  const through = Math.min(now, deadline - 1, cutoff - 1);
  const kyc = verifiedAt != null && verifiedAt >= registeredAt && verifiedAt <= through;
  const depositAt = thresholdAt(deposits, rule.deposit, 'amount', registeredAt, through);
  const wagerAt = thresholdAt(bets, rule.wager, 'stake', registeredAt, through);
  const deposit = depositAt != null, wager = wagerAt != null;
  const qualifiedAt = kyc && deposit && wager ? Math.max(verifiedAt, depositAt, wagerAt) : null;
  return {
    id, name, registeredAt, deadline, kyc, deposit, wager, qualifiedAt,
    status: qualifiedAt != null ? 'qualified' : now >= deadline ? 'expired' : 'pending',
    commissionEnd: registeredAt + rule.contributionDays * day,
    rewardId: qualifiedAt != null ? 'referral:bonus:' + id : null,
  };
}

// Each input is one direct member, with completed deposits and valid settled
// wagers in time order. No referral tree traversal or downstream earnings.
export function inviteSnapshot({now, members, code, agentAt = null, paidWeek, rule = inviteConfig}) {
  const weekStart = monday(now), weekEnd = weekStart + week;
  const release = releaseOffset(rule);
  const nextSettlementAt = (now < weekStart + release ? weekStart : weekEnd) + release;
  const joined = members.filter(member => member.registeredAt <= now);
  const cutoff = agentAt != null && agentAt <= now ? agentAt : Infinity;
  const direct = joined.filter(member => member.registeredAt < cutoff);
  const friends = direct.map(member => qualification(member, now, cutoff, rule));
  const qualified = friends.filter(item => item.qualifiedAt != null).sort((a,b) => a.qualifiedAt - b.qualifiedAt);
  const unlockedAt = qualified[rule.unlockCount - 1]?.qualifiedAt ?? null;
  const awards = [], weeks = new Map();
  let nextChangeAt = agentAt > now ? Math.min(agentAt, nextSettlementAt) : nextSettlementAt;

  for (const [i, friend] of friends.entries()) {
    const {qualifiedAt, deadline, commissionEnd, rewardId} = friend;
    friend.eligible = qualifiedAt != null && unlockedAt != null && now < Math.min(cutoff, commissionEnd);
    // A countdown changes at the same local time the friend joined, even
    // if the page remains open across that boundary.
    const boundary = qualifiedAt == null ? deadline : commissionEnd;
    const days = Math.ceil((boundary - now) / day);
    if (days > 0) nextChangeAt = Math.min(nextChangeAt, boundary - (days - 1) * day);
    if (qualifiedAt == null) continue;
    awards.push({
      id: rewardId, sourceName: 'Referral Bonus', kind: 'bonus', friendName: friend.name,
      earnedAt: qualifiedAt, claimDays: rule.claimDays, ...rule.bonus, openingClaim: direct[i].paid,
    });
    if (unlockedAt == null) continue;
    const start = Math.max(unlockedAt, qualifiedAt);
    const end = Math.min(commissionEnd, cutoff);
    for (const {at, stake, payout} of direct[i].bets) {
      // The wager that completes qualification or unlocks commission cannot
      // itself contribute. Stop at the exact instant of expiry or approval.
      if (at <= start || at >= end || at > now) continue;
      const key = monday(at);
      weeks.set(key, (weeks.get(key) || 0) + cents(stake) - cents(payout));
    }
  }

  // Combine all members in cents before applying the floor and rate, once per week.
  const commission = net => Math.round(Math.max(0, net) * rule.commission.rate) / 100;
  for (const [periodStart, net] of weeks) {
    const periodEnd = periodStart + week, earnedAt = periodEnd + release;
    const amount = commission(net);
    if (earnedAt > now || !amount) continue;
    const eligibleCount = qualified.filter(friend =>
      Math.max(periodStart, unlockedAt, friend.qualifiedAt) < Math.min(periodEnd, cutoff, friend.commissionEnd)).length;
    awards.push({
      id: 'referral:commission:' + periodStart, sourceName: 'Referral Commission', kind: 'commission',
      periodStart, periodEnd, periodLabel: date.format(periodStart) + ' – ' + date.format(periodEnd - 1),
      eligibleCount, amount, earnedAt, claimDays: rule.claimDays, ...rule.commission, openingClaim: paidWeek === periodStart,
    });
  }

  const agent = cutoff === Infinity ? null : {
    code, memberIds: joined.map(member => member.id), convertedMemberIds: direct.map(member => member.id),
  };
  const view = {
    now, weekStart, weekEnd, nextChangeAt, nextSettlementAt, unlockedAt, agent, agentAt: agent ? cutoff : null,
    friends: friends.sort((a,b) => b.registeredAt - a.registeredAt),
    qualifiedCount: qualified.length, eligibleCount: friends.filter(friend => friend.eligible).length,
    estimate: commission(weeks.get(weekStart) || 0),
  };
  return {view, awards};
}

// Seed activity once relative to the first preview, never relative to the last
// reload. Advancing the shared preview clock will age friends and settle weeks.
export function inviteSample(scenario, anchor) {
  const rule = scenario === 'invite-auto' ? {
    ...inviteConfig, bonus: {...inviteConfig.bonus, mode:'auto'}, commission: {...inviteConfig.commission, mode:'auto'},
  } : inviteConfig;
  const members = [];
  const sample = {members, rule};
  if (!['recent','affiliate-member','affiliate-direct','affiliate-pending','invite-locked','invite-unlocked','invite-active','invite-zero','invite-auto','invite-agent'].includes(scenario)) return sample;
  function add(id, name, ago, paid = false) {
    const at = anchor - ago;
    const member = {
      id, name, paid, registeredAt: at - 2 * day, verifiedAt: at - day,
      deposits: [{at: at - hour, amount: rule.deposit}],
      bets: [{at, stake: rule.wager, payout: rule.wager}],
    };
    members.push(member);
    return member;
  }
  add('p1', 'Ma***a', day).bets = [];
  if (scenario === 'invite-locked' || scenario === 'invite-unlocked') {
    add('b1', 'Ca***e', 8 * day, true);
    add('b2', 'Jo***n', 3 * day);
    if (scenario === 'invite-unlocked') add('b3', 'Ry***o', 5 * 60000);
    return sample;
  }

  const start = monday(anchor);
  const previous = start - week;
  const lastSettled = anchor >= start + releaseOffset(rule) ? previous : previous - week;
  sample.paidWeek = lastSettled - week;
  add('p2', 'Ro***l', 35 * day).deposits = [];
  add('b1', 'Ca***e', 110 * day, true);
  add('b2', 'Jo***n', 95 * day, true);
  const third = add('b3', 'Ry***o', 28 * day);
  const fourth = add('b4', 'An***a', 9 * day, true);
  const fifth = add('b5', 'Le***o', 2 * hour);
  const {priorWeeks, current, afterApproval} = inviteActivity;
  for (const [index, totals] of priorWeeks.entries()) {
    const at = start - (priorWeeks.length - index) * week + 5 * day;
    if (at > third.bets[0].at) third.bets.push({at, ...totals});
  }

  // A winning friend offsets the others. This week totals ₱10,000 in stakes
  // and ₱8,000 in payouts (₱10,500 in the zero-commission scenario).
  const at = Math.max(start, anchor - hour);
  for (const [index, member] of [third, fourth, fifth].entries()) {
    const {stake, payout, winningPayout} = current[index];
    member.bets.push({at, stake, payout:scenario === 'invite-zero' ? winningPayout ?? payout : payout});
  }
  if (scenario === 'invite-agent') {
    sample.agentAt = anchor - 30 * 60000;
    fifth.bets.push({at: sample.agentAt, ...afterApproval});
  }
  return sample;
}
