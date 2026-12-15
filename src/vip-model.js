import {vipBenefits, vipConfig, vipPreviewAccounts, vipScenarios, vipTierExamples, vipTiers} from './vip-config.js';

const hour = 3600000;
const day = 24 * hour;
const manilaOffset = 8 * hour;
const cycles = ['cashback', 'daily', 'weekly', 'halfMonth', 'monthly'];
const byId = Object.fromEntries(vipTiers.map(tier => [tier.id, tier]));
const names = Object.fromEntries(vipBenefits.map(benefit => [benefit.id, benefit.name]));
const dateLabel = new Intl.DateTimeFormat('en-US', {timeZone: vipConfig.timeZone, month: 'short', day: 'numeric'});
const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
const tierIndex = id => vipTiers.findIndex(tier => tier.id === id);
const target = id => round((byId[id]?.threshold || 0) * vipConfig.retentionRate);
const periodId = (kind, start) => 'vip:' + kind + ':' + start;

// Membership and reward cutoffs are wall-clock boundaries in the Philippines (UTC+8).
function periodFor(kind, at) {
  const local = new Date(at + manilaOffset);
  const year = local.getUTCFullYear(), month = local.getUTCMonth(), date = local.getUTCDate();
  const midnight = Date.UTC(year, month, date) - manilaOffset;
  const monthDay = (offset, number) => Date.UTC(year, month + offset, number) - manilaOffset;
  let start = midnight, end = midnight + day;
  switch (kind === 'cashback' ? vipConfig.cashbackFrequency : kind) {
    case 'weekly':
      start = midnight - ((local.getUTCDay() + 6) % 7) * day;
      end = start + 7 * day;
      break;
    case 'halfMonth':
      start = date <= 15 ? monthDay(0, 1) : monthDay(0, 16);
      end = date <= 15 ? monthDay(0, 16) : monthDay(1, 1);
      break;
    case 'monthly':
      start = monthDay(0, 1);
      end = monthDay(1, 1);
      break;
  }
  return {start, end, base: 0};
}

function periodRow(kind, tierId, period) {
  const rule = byId[tierId]?.benefits[kind];
  if (!rule) return null;
  const {start, end, base} = period;
  const availableAt = end + vipConfig.releaseHour * hour;
  const periodLabel = end - start === day ? dateLabel.format(start)
    : dateLabel.format(start) + ' – ' + dateLabel.format(end - 1);
  return {
    id: periodId(kind, start), sourceType: 'VIP', sourceName: names[kind],
    kind, tier: tierId, periodStart: start, periodEnd: end, periodLabel, base,
    ...rule, amount: round(base * rule.rate), availableAt,
    expiresAt: rule.mode === 'auto' ? null : availableAt + vipConfig.claimDays * day,
  };
}

function settle(model, id, at, row) {
  const record = row?.amount > 0 ? row : null;
  model.settlements.set(id, {at, record});
  if (record) model.awards.set(id, record);
}

function lockPeriod(model, kind, period) {
  if (period.base <= 0) return;
  settle(model, periodId(kind, period.start), period.end, periodRow(kind, model.tier, period));
}

function giveUpgrade(model, tier, at) {
  const rule = tier.benefits.upgrade;
  const id = 'vip:upgrade:' + tier.id;
  settle(model, id, at, rule && {
    id, kind: 'upgrade', sourceName: tier.name + ' Upgrade Bonus', sourceType: 'VIP',
    tier: tier.id, periodLabel: 'First upgrade to ' + tier.name,
    periodStart: null, periodEnd: null, ...rule, availableAt: at,
    expiresAt: rule.mode === 'auto' ? null : at + vipConfig.claimDays * day,
  });
}

function monthReview(model, monthStart) {
  const index = tierIndex(model.tier);
  if (index > 0 && model.protectedMonth !== monthStart && model.monthlyXp < target(model.tier)) {
    model.tierChanges.push({from:model.tier, to:vipTiers[index - 1].id, at:model.periods.monthly.end});
    model.tier = vipTiers[index - 1].id;
  }
  model.monthlyXp = 0;
  model.protectedMonth = null;
}

// Empty periods need no close event. Skip them, but always apply any required
// monthly assessment before pricing the rewards that end at the same instant.
export function advanceVip(model, at) {
  if (!Number.isFinite(at) || at <= model.now) return;
  while (true) {
    const month = model.periods.monthly;
    const needsReview = model.monthlyXp > 0 || model.protectedMonth != null || tierIndex(model.tier) > 0;
    let boundary = needsReview ? month.end : Infinity;
    for (const period of Object.values(model.periods)) {
      if (period.base > 0) boundary = Math.min(boundary, period.end);
    }
    const next = Math.min(at, boundary);
    if (month.end <= next) monthReview(model, month.start);
    for (const kind of cycles) {
      const old = model.periods[kind];
      if (old.end > next) continue;
      lockPeriod(model, kind, old);
      model.periods[kind] = periodFor(kind, next);
    }
    model.now = next;
    if (next === at) return;
  }
}

export function settleVipBet(model, bet, at) {
  if (!Number.isFinite(at)) return;
  advanceVip(model, at);
  const group = vipConfig.casinoCategories.includes(bet?.category) ? 'Casino' : bet?.category;
  const factor = vipConfig.xpMultipliers[group];
  if (!bet?.id || model.betIds.has(bet.id) || bet.status !== 'Settled' || !bet.valid ||
    !Number.isFinite(factor) || !Number.isFinite(bet.stake) || bet.stake <= 0 || at < model.now) return;
  model.betIds.add(bet.id);

  // The transaction that unlocks Bronze earns XP only. Later bets count at
  // face value in every open period, even before the current tier offers it.
  if (model.tier !== 'none') {
    for (const period of Object.values(model.periods)) period.base = round(period.base + bet.stake);
  }
  const xp = round(bet.stake * factor);
  model.lifetimeXp = round(model.lifetimeXp + xp);
  model.monthlyXp = round(model.monthlyXp + xp);

  const from = model.tier;
  const previousHigh = tierIndex(model.highestTier);
  for (const tier of vipTiers.slice(previousHigh + 1)) {
    if (model.lifetimeXp < tier.threshold) break;
    model.tier = tier.id;
    model.highestTier = tier.id;
    model.protectedMonth = model.periods.monthly.start;
    giveUpgrade(model, tier, at);
  }
  const current = tierIndex(model.tier), highest = tierIndex(model.highestTier);
  for (const tier of vipTiers.slice(current + 1, highest + 1)) {
    if (model.monthlyXp < target(tier.id)) break;
    model.tier = tier.id;
  }
  if (from !== model.tier) model.tierChanges.push({from, to:model.tier, at});
}

export function vipSnapshot(model) {
  const current = tierIndex(model.tier), highest = tierIndex(model.highestTier);
  const restoreTier = highest > current ? vipTiers[current + 1].id : null;
  const estimates = {};
  for (const kind of cycles) {
    const row = periodRow(kind, model.tier, model.periods[kind]);
    if (row) estimates[kind] = row;
  }
  const month = model.periods.monthly;
  const protectedNow = model.protectedMonth === month.start;
  const locked = [...model.awards.values()].sort((a, b) => b.availableAt - a.availableAt);
  let nextChangeAt = periodFor('daily', model.now).end;
  for (const row of locked) {
    if (row.availableAt > model.now) nextChangeAt = Math.min(nextChangeAt, row.availableAt);
  }
  return {
    tier: model.tier, tierChanges:model.tierChanges, highestTier: model.highestTier, nextTier: vipTiers[highest + 1]?.id || null,
    restoreTier, restoreTarget: target(restoreTier), maintenanceTarget: target(model.tier),
    lifetimeXp: model.lifetimeXp, monthlyXp: model.monthlyXp, protected: protectedNow,
    assessmentAt: (protectedNow ? periodFor('monthly', month.end).end : month.end) - 1,
    now: model.now, nextChangeAt, estimates, locked,
  };
}

// Member cards, rewards and initial inbox messages must agree on the opening tier.
export function openingMember(scenario, vipOverride) {
  const id = vipOverride?.tier;
  const selected = Object.hasOwn(vipTierExamples, id) ? vipTierExamples[id] : null;
  const {lifetimeWagers = 0, monthlyWagers = 0} = selected ?? vipPreviewAccounts[scenario] ?? {};
  const lifetime = Number.isFinite(vipOverride?.lifetimeXp) ? round(vipOverride.lifetimeXp) : lifetimeWagers;
  const monthly = Number.isFinite(vipOverride?.monthlyXp) ? round(vipOverride.monthlyXp) : monthlyWagers;
  // An explicit tier takes precedence over stale XP when switching profiles.
  const minimum = selected ? byId[id]?.threshold ?? 0 : 0;
  const next = selected && vipTiers[tierIndex(id) + 1];
  const lifetimeXp = Math.max(minimum, Math.min(lifetime, next ? round(next.threshold - 0.01) : Infinity));
  const tier = vipTiers.findLast(item => lifetimeXp >= item.threshold)?.id || 'none';
  return {tier, lifetimeXp, monthlyXp:Math.max(0, Math.min(monthly, lifetimeXp))};
}

export function createVipModel(scenario, openedAt, vipOverride) {
  const demo = vipScenarios.find(sample => sample.id === scenario);
  const initialAt = demo?.at ?? openedAt;
  // A custom member has their own monthly activity, independent of demo fixtures.
  const fixture = vipOverride?.tier != null || vipOverride?.lifetimeXp != null || vipOverride?.monthlyXp != null
    ? null : scenario;
  // Start the noon fixture just before cutoff so the ordinary settlement path
  // locks its three completed periods using the previous day's account data.
  const at = fixture === 'vip-release' ? periodFor('daily', initialAt).start - 1 : initialAt;
  const account = openingMember(scenario, vipOverride);
  const model = {
    ...account, highestTier: account.tier, protectedMonth: null, now: at,
    periods: Object.fromEntries(cycles.map(kind => [kind, periodFor(kind, at)])),
    awards: new Map(), settlements: new Map(), betIds: new Set(), tierChanges: [],
  };
  if (fixture === 'vip-release') {
    const bases = {cashback: 600, daily: 200, weekly: 600, halfMonth: 1400, monthly: 3200};
    for (const kind of cycles) model.periods[kind].base = bases[kind];
  } else if (fixture === 'vip-restore') {
    for (const kind of cycles) model.periods[kind].base = 200;
  } else if (fixture === 'vip-gold') {
    // Imported completed weeks give this existing account a pending and an
    // expired manual award without inventing a claim in the shared ledger.
    const recent = periodFor('weekly', model.periods.weekly.start - 1);
    lockPeriod(model, 'weekly', {...recent, base: 180});
    const older = periodFor('weekly', recent.start - 1);
    lockPeriod(model, 'weekly', {...older, base: 150});
    for (const kind of cycles) model.periods[kind].base = 40;
    model.periods.halfMonth.base = model.periods.monthly.base = 220;
  } else if (account.tier !== 'none') {
    // Other existing members' opening month activity is a single same-day
    // block of valid casino wagers. Its XP and active period bases agree.
    for (const kind of cycles) model.periods[kind].base = account.monthlyXp;
  }
  advanceVip(model, initialAt);
  return model;
}
