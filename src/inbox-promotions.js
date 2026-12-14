import {getPromotion} from './promo-data.js';
import {vipPreviewAccounts, vipTiers} from './vip-config.js';

const hour = 3600000;
// Campaigns without a recipient list go to all existing members.
const campaigns = [
  {
    id:'christmas', promoId:'christmas-free-spins', age:0.75 * hour, read:false,
    title:'Christmas Free Spins',
    body:'Claim **10 free spins a day** through December 25. Choose a participating slot after you claim.\nUse your spins before midnight, Philippine time. Unused spins don’t carry over.',
  },
  {
    id:'payday-vip', promoId:'payday-jackpot-boost', age:5 * hour, read:false,
    tiers:['gold', 'platinum', 'diamond'],
    title:'VIP invite to Payday Jackpot Boost',
    body:'As a VIP, you’re invited to Payday Jackpot Boost. We add **PHP 50,000** to the featured jackpot on selected paydays.\nOpen the featured slot to see which symbols trigger the jackpot.',
  },
  {
    id:'rebate-invite', promoId:'boosted-daily-rebate', age:31 * hour, read:false,
    members:['SB-0216'],
    title:'Your daily rebate invitation',
    body:'You’re invited to earn a **1% rebate** on qualifying wagers. Both wins and losses count once the wagers settle.\nThe daily limit is **PHP 500**. Each day starts at midnight, Philippine time.',
  },
  {
    id:'cashback-guide', promoId:'daily-loss-cashback', age:82 * hour, read:true,
    title:'How we calculate daily cashback',
    body:'We subtract payouts, including any returned stakes, from your settled stakes on eligible games.\nIf your net loss is **PHP 500**, you get **PHP 50** back. Cashback is capped at PHP 300 per day.',
    label:'View Cashback Rules',
  },
  {
    id:'deposit-launch', promoId:'deposit-bonus', age:181 * hour, read:true,
    title:'December Deposit Bonus is live',
    body:'The December offer adds **20%** to one qualifying deposit of PHP 500 or more.\nThe maximum bonus is **PHP 1,000** per account.',
  },
];

export function promotionMessages(state, seedAt) {
  if (!state.loggedIn || state.scenario === 'new-player') return [];
  // Use the tier when the sample history began. A later downgrade keeps delivered mail.
  const openingXp = vipPreviewAccounts[state.scenario]?.lifetimeWagers || 0;
  const tier = vipTiers.findLast(item => openingXp >= item.threshold)?.id;
  return campaigns
    .filter(item => (!item.tiers || item.tiers.includes(tier)) &&
      (!item.members || item.members.includes(state.memberId)))
    .map(({id, promoId, age, title, body, read, image, label = 'View Promotion'}) => {
      const promo = getPromotion(promoId);
      const end = Date.parse(promo.period.end + 'T23:59:59+08:00');
      return {
        id:'promo:' + id, category:'Promotions', at:Math.min(seedAt, end) - age,
        title, body, read, image:image ?? `assets/banners/${promoId}.webp`, imageAlt:promo.title,
        action:{label, page:'promo-detail', params:{promoId}},
      };
    });
}
