// All thresholds, rates, release modes and wagering terms are local demo values.
export const vipConfig = {
  timeZone: 'Asia/Manila',
  xpMultipliers: {Slots: 1, Casino: 1, Sports: 3},
  casinoCategories: ['Casino', 'Live Casino', 'Originals', 'Table Games', 'Fishing', 'Game Shows'],
  retentionRate: 0.30,
  claimDays: 7,
  releaseHour: 12,
  cashbackFrequency: 'weekly',
};

export const vipBenefits = [
  {id: 'cashback', name: 'Cashback', unlockTier: 'bronze'},
  {id: 'weekly', name: 'Weekly Bonus', unlockTier: 'silver'},
  {id: 'upgrade', name: 'First Upgrade Bonus', unlockTier: 'silver'},
  {id: 'halfMonth', name: 'Half-month Bonus', unlockTier: 'gold'},
  {id: 'monthly', name: 'Monthly Bonus', unlockTier: 'gold'},
  {id: 'daily', name: 'Daily Bonus', unlockTier: 'platinum'},
  {id: 'support', name: 'VIP Support', unlockTier: 'platinum'},
];

const auto = rate => ({rate, mode: 'auto', multiplier: 0});
const manual = (rate, multiplier) => ({rate, mode: 'manual', multiplier});
const gift = amount => ({amount, mode: 'manual', multiplier: 2});

export const vipTiers = [
  {id: 'bronze', name: 'Bronze', threshold: 300, benefits: {
    cashback: auto(0.003),
  }},
  {id: 'silver', name: 'Silver', threshold: 600, benefits: {
    cashback: auto(0.004), weekly: manual(0.015, 2), upgrade: gift(25),
  }},
  {id: 'gold', name: 'Gold', threshold: 1000, benefits: {
    cashback: auto(0.006), weekly: manual(0.03, 2), upgrade: gift(50),
    halfMonth: manual(0.012, 2), monthly: manual(0.02, 3),
  }},
  {id: 'platinum', name: 'Platinum', threshold: 3000, benefits: {
    cashback: auto(0.008), weekly: manual(0.035, 2), upgrade: gift(100),
    halfMonth: manual(0.016, 2), monthly: manual(0.025, 3),
    daily: auto(0.01), support: {},
  }},
  {id: 'diamond', name: 'Diamond', threshold: 10000, benefits: {
    cashback: auto(0.012), weekly: manual(0.04, 2), upgrade: gift(250),
    halfMonth: manual(0.02, 2), monthly: auto(0.03),
    daily: auto(0.015), support: {},
  }},
];

// Starting XP for each tier, shared with the replayable preview scenarios.
// Sports weighting is already included in these totals.
export const vipTierExamples = {
  none:     {lifetimeWagers: 10,    monthlyWagers: 10},
  bronze:   {lifetimeWagers: 420,   monthlyWagers: 60},
  silver:   {lifetimeWagers: 690,   monthlyWagers: 90},
  gold:     {lifetimeWagers: 1220,  monthlyWagers: 220},
  platinum: {lifetimeWagers: 4400,  monthlyWagers: 920},
  diamond:  {lifetimeWagers: 13500, monthlyWagers: 2050},
};

export const vipPreviewAccounts = {
  recent:        vipTierExamples.none,
  'vip-silver':  vipTierExamples.silver,
  'vip-gold':    vipTierExamples.gold,
  vip:           vipTierExamples.platinum,
  'vip-diamond': vipTierExamples.diamond,
  'vip-join':    {lifetimeWagers: 299,   monthlyWagers: 299},
  'vip-week':    {lifetimeWagers: 650,   monthlyWagers: 0},
  'vip-restore': {lifetimeWagers: 1400,  monthlyWagers: 200},
  'vip-release': {lifetimeWagers: 7400,  monthlyWagers: 3200},
};

const manila = date => Date.parse(date + '+08:00');
const december = manila('2026-12-11T14:00:00');

export const vipScenarios = [
  {id: 'vip-gold', title: 'Gold · sidebar & rewards', detail: 'Long nickname and weekly reward history', at: december},
  {id: 'vip-join', title: 'First membership', detail: '299 XP · one peso to Bronze', at: december},
  {id: 'vip-silver', title: 'Silver · tier preview', detail: 'Browse Platinum benefits as a Silver member', at: december},
  {id: 'vip-week', title: 'Whole-week bonus', detail: 'Two wagers across a Gold upgrade', at: december},
  {id: 'vip-restore', title: 'Month-end review', detail: 'Gold · 200 of 300 monthly XP', at: manila('2027-01-31T23:59:00')},
  {id: 'vip-release', title: 'Noon release', detail: 'Platinum · three bonuses due together', at: manila('2027-01-01T11:59:00')},
  {id: 'vip-diamond', title: 'Diamond · maintenance', detail: 'Highest tier and VIP Support', at: december},
];
