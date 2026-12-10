import {rewardConfig} from './reward-config.js';

// December is the sample account's demo season. Periods are local calendar dates in Manila.
export const promoTimeZone = 'Asia/Manila';
const december = { start: '2026-12-01', end: '2026-12-31' };
const christmas = { start: '2026-12-01', end: '2026-12-25' };

const depositRule = rewardConfig.depositPromotion;
const peso = amount => '₱' + amount.toLocaleString('en-PH');
const deposit = {
  rate: (depositRule.rate * 100) + '%', minimum: peso(depositRule.minimum),
  maximum: peso(depositRule.maximum), exampleBonus: peso(depositRule.minimum * depositRule.rate),
};
const spins = { count: 10 };
const rebate = { rate: '1%', exampleWagers: '₱2,000', exampleRebate: '₱20', maximum: '₱500' };
const cashback = { rate: '10%', exampleLoss: '₱500', exampleCashback: '₱50', maximum: '₱300' };
const payday = { boost: '₱50,000' };
const sports = { maximum: '₱500', minimumOdds: '1.50', firstExample: '₱300', secondExample: '₱800' };
const eligibleGames = { label: 'View Eligible Games', name: 'promo-games' };

export const promotions = [
  {
    id: 'deposit-bonus',
    title: 'Deposit Bonus',
    summary: `Get a ${deposit.rate} deposit bonus, up to ${deposit.maximum}.`,
    period: december,
    rules: [
      `Get a ${deposit.rate} bonus on one qualifying deposit during the promotion.`,
      `Deposit at least ${deposit.minimum} in a single transaction. The maximum bonus is ${deposit.maximum}.`,
      `For example, a ${deposit.minimum} deposit earns a ${deposit.exampleBonus} bonus.`,
    ],
    action: { label: 'Deposit Now', name: 'ac-transfer', value: 'Deposit' },
  },
  {
    id: 'christmas-free-spins',
    title: 'Christmas Free Spins',
    summary: `Unwrap ${spins.count} free spins each day this Christmas.`,
    period: christmas,
    rules: [
      `Claim ${spins.count} free spins each day during the Christmas event.`,
      'After claiming your spins, choose a slot from the participating games.',
      'Use your spins before midnight, Philippine time. A new gift opens the next day while the event is running.',
    ],
    action: { label: 'Claim Free Spins', name: 'promo-claim' },
    claimedAction: eligibleGames,
    claimedMessage: `${spins.count} free spins claimed.`,
    gameIds: [
      'stake-pragmatic-play-xmas-party',
      'stake-pragmatic-play-moonlight-princess-xmas',
      'duel-dir-hacksaw-gaming-xmas-drop',
      'duel-dir-big-time-gaming-monopoly-wild-christmas',
      'duel-dir-red-tiger-santas-rage',
      'duel-dir-hacksaw-gaming-le-gift-grabber',
    ],
  },
  {
    id: 'boosted-daily-rebate',
    title: 'Boosted Daily Rebate',
    summary: `Earn a ${rebate.rate} rebate on qualifying wagers.`,
    period: december,
    rules: [
      `Earn a boosted ${rebate.rate} rebate on qualifying wagers in participating games.`,
      `Both winning and losing wagers count once they settle. For example, ${rebate.exampleWagers} in qualifying wagers earns ${rebate.exampleRebate}.`,
      `Wagers are counted by calendar day, Philippine time. The daily rebate is capped at ${rebate.maximum}.`,
    ],
    action: eligibleGames,
    gameIds: [
      'stake-pragmatic-play-sweet-bonanza-1000',
      'duel-le-bandit',
      'stake-pragmatic-play-gates-of-olympus-1000',
      'stake-hacksaw-wanted-dead-or-a-wild',
      'duel-big-time-gaming-bonanza',
      'stake-valkyrie-odins-vault',
    ],
  },
  {
    id: 'daily-loss-cashback',
    title: 'Daily Loss Cashback',
    summary: `Get back ${cashback.rate} of your daily net loss, up to ${cashback.maximum}.`,
    period: december,
    rules: [
      `Get ${cashback.rate} cashback when you finish the day with a net loss on participating games.`,
      'Your daily net loss is your total settled stakes minus total payouts, including any returned stake.',
      `A ${cashback.exampleLoss} net loss earns ${cashback.exampleCashback} cashback. The daily limit is ${cashback.maximum}.`,
    ],
    action: eligibleGames,
    gameIds: [
      'duel-relax-gaming-iron-bank-2',
      'duel-fury-of-anubis',
      'duel-dir-netent-starburst',
      'duel-dir-pgsoft-mahjong-ways-2',
      'duel-print-studios-cash-defense',
      'duel-red-tiger-gonzos-quest-megaways',
    ],
  },
  {
    id: 'payday-jackpot-boost',
    title: 'Payday Jackpot Boost',
    summary: `An extra ${payday.boost} goes into the featured payday jackpot.`,
    period: december,
    rules: [
      `On selected paydays, S Bet adds an extra ${payday.boost} to the featured jackpot pool.`,
      'Open the featured slot to see the current jackpot and the symbols that trigger it.',
      'The extra prize money goes to the player who triggers the jackpot during the event.',
    ],
    action: { label: 'View Featured Slot', name: 'promo-featured' },
    featuredGameId: 'duel-penguin-king-the-fortune-eye-hold-win',
    jackpot: { amount: 150000, trigger: 'Land three eye symbols.' },
  },
  {
    id: 'first-sports-bet-cover',
    title: 'First Sports Bet Cover',
    summary: `Get up to ${sports.maximum} back if your first sports bet loses.`,
    period: december,
    rules: [
      `Get up to ${sports.maximum} back if your first sports bet settles as a loss.`,
      `Your first bet must be a pre-match single at decimal odds of ${sports.minimumOdds} or higher.`,
      `If a ${sports.firstExample} bet loses, the covered amount is ${sports.firstExample}. If an ${sports.secondExample} bet loses, the covered amount is ${sports.maximum}.`,
    ],
    action: { label: 'Explore Sports', name: 'page-section', value: 'sports' },
  },
];

export const getPromotion = id => promotions.find(promo => promo.id === id);

const promoCalendar = new Intl.DateTimeFormat('sv-SE', {timeZone: promoTimeZone});
export function openPromotions(now = new Date()) {
  const today = promoCalendar.format(now);
  return promotions.filter(({period}) => period.start <= today && today <= period.end);
}
