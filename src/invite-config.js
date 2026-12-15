import {rewardConfig} from './reward-config.js';

// PHP amounts and Philippine local time. Each reward can use 'auto' or 'manual'.
export const inviteConfig = {
  qualifyDays: 30,
  contributionDays: 90,
  deposit: 100,
  wager: 100,
  unlockCount: 3,
  claimDays: rewardConfig.claimDays,
  bonus: {amount: 10, multiplier: 1, mode: 'manual'},
  commission: {rate: 0.05, multiplier: 0, mode: 'manual'},
  settlementWeekday: 1, // ISO weekday, 1 = Monday after the earning week
  settlementHour: 12,
  settlementMinute: 0,
};

// Example valid wagers, in PHP. The two outcomes use the same stakes.
export const inviteActivity = {
  current: [
    {stake:5000, payout:3000},
    {stake:3000, payout:4000},
    {stake:2000, payout:1000, winningPayout:3500},
  ],
  priorWeeks: [
    {stake:2000, payout:1400}, {stake:2000, payout:1100},
    {stake:2000, payout:900}, {stake:2000, payout:600},
  ],
  afterApproval: {stake:500, payout:0},
};

export const inviteScenarios = [
  {id: 'invite-empty', title: 'No friends yet', detail: 'New invitation link and empty history'},
  {id: 'invite-locked', title: 'Commission locked', detail: 'Two qualified friends and one in progress'},
  {id: 'invite-unlocked', title: 'Commission unlocked', detail: 'The third friend just qualified'},
  {id: 'invite-active', title: 'Weekly commission', detail: 'Five qualified friends, three still eligible'},
  {id: 'invite-zero', title: 'No commission this week', detail: 'Combined payouts exceed wagers'},
  {id: 'invite-agent', title: 'Approved affiliate', detail: 'Earlier referral rewards remain available'},
  {id: 'invite-auto', title: 'Automatic credit', detail: 'Bonuses and commissions go straight to the wallet'},
];
