// PHP amounts. An explicit mode overrides the wagering-based default.
export const rewardConfig = {
  claimDays: 7,
  eligibleCategories: ['Slots', 'Live Casino', 'Fishing', 'Sports'],
  depositPromotion: {minimum: 500, rate: 0.20, maximum: 1000, multiplier: 0, mode: 'manual'},
  tasks: [
    {id: 'kyc', group: 'starter', title: 'Verify your identity', condition: 'Pass identity verification.',
      target: 1, amount: 5, multiplier: 1},
    {id: 'starter-deposit', group: 'starter', title: 'Deposit ₱{target}', condition: 'Deposit ₱{target}+ in one transaction.',
      target: 100, amount: 5, multiplier: 3},
    {id: 'slots', group: 'starter', title: 'Play Slots', condition: 'Wager ₱{target} across settled Slots rounds.',
      target: 50, amount: 3, multiplier: 2},
    {id: 'sports', group: 'starter', title: 'Sports betting', condition: 'Settle {count} eligible sports {bets}, win or lose.',
      target: 1, amount: 3, multiplier: 0, mode: 'auto'},
    {id: 'withdrawal', group: 'starter', title: 'First withdrawal', condition: 'Complete your first withdrawal.',
      target: 1, amount: 0, multiplier: 0},
    {id: 'check-in', group: 'daily', title: 'Daily check-in', condition: 'Check in once today.',
      target: 1, amount: 1, multiplier: 0, mode: 'auto'},
    {id: 'daily-bet', group: 'daily', title: 'Daily betting', condition: 'Settle {count} eligible {bets} in Slots, Live Casino, Fishing or Sports today.',
      target: 1, amount: 1, multiplier: 0, mode: 'auto'},
    {id: 'daily-deposit', group: 'daily', title: 'Deposit ₱{target}', condition: 'Deposit ₱{target}+ in one transaction today.',
      target: 500, amount: 3, multiplier: 3, mode: 'manual'},
  ],
  // Opening examples are already-qualified awards. Their basis uses the published
  // Promos examples; payout mode and claim period are local prototype settings.
  promotionExamples: [
    {promoId: 'boosted-daily-rebate', amount: 20, multiplier: 0, mode: 'manual', hoursAgo: 2},
    {promoId: 'daily-loss-cashback', amount: 50, multiplier: 0, mode: 'auto', hoursAgo: 24},
    {promoId: 'first-sports-bet-cover', amount: 300, multiplier: 0, mode: 'manual', hoursAgo: 216},
  ],
};
