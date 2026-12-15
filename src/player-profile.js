import {playerConfig} from './player-config.js';
import {games, getGame} from './catalog.js';
import {newVerification} from './kyc-model.js';
import {wageringBalances} from './wagering-model.js';
import {inviteScenarios} from './invite-config.js';
import {vipScenarios, vipTierExamples} from './vip-config.js';

export const limitSteps = [100, 250, 500, 1000];
const fixtureGroups = [
  ['custom', 'Configured player', 'Use the profile from player-config.js'],
  ['guest', 'Guest', 'Signed out'],
  ['recent', 'Returning player', 'Recent games available'],
  ['new-player', 'New player', 'No previous transfers or bets'],
  ['kyc-rejected', 'KYC rejected', 'Verification can be retried'],
  ['unverified', 'Awaiting verification', 'Wallet verification in review'],
  ['vip', 'Existing VIP', 'Platinum member'],
  ['low-balance', 'Low balance', 'PHP 5 available to play'],
  ['restricted', 'Restricted account', 'Wallet activity paused'],
  ['processing', 'Order in progress', 'Withdrawal under review'],
];

export const scenarioOptions = fixtureGroups.map(([id, title, detail]) => ({id, title, detail}));
const gameHistory = games.slice(0, 4).map(game => game.id);
const vipGames = games.slice(0, 12).map(game => game.id);
export function createScenario(id = 'recent', historyIds = gameHistory) {
  const scenario = [...scenarioOptions, ...vipScenarios, ...inviteScenarios].some(option => option.id === id) ? id : 'recent';
  const loggedIn = scenario !== 'guest';
  const processing = scenario === 'processing';
  const newPlayer = scenario === 'new-player';
  const recentGames = scenario === 'vip' ? vipGames : historyIds;
  const records = loggedIn && !newPlayer ? [
    {id: 'SB-0412', kind: 'Deposit', amount: 500, status: 'Completed', stamp: '08 Dec 2026 · 14:20'},
    {id: 'SB-0408', kind: 'Withdrawal', amount: 250, status: 'Completed', stamp: '06 Dec 2026 · 09:42'},
  ] : [];
  if (processing) records.unshift({
    id: 'SB-0417', kind: 'Withdrawal', amount: 250, status: 'Processing', stamp: '09 Dec 2026 · 09:10',
  });
  return {
    memberId: 'SB-0216', maskedPhone: '+63 905****111',
    passwordsSet: {login:true, wallet:false},
    scenario, loggedIn, restricted: scenario === 'restricted',
    pendingVerification: scenario === 'unverified', processing,
    verificationStatus: newPlayer || !loggedIn || scenario === 'kyc-rejected' ? 'unverified' : scenario === 'unverified' ? 'review' : 'approved',
    displayName: scenario === 'vip-gold' ? 'Alexandria Santiago Villanueva' : loggedIn ? 'Axing' : 'Guest', supportMessages: [], supportDraft: '',
    balance: newPlayer ? 1000 : scenario === 'low-balance' ? 5 : loggedIn ? 2840.50 : 0, records, bets: [], limits: {daily: 500},
    historyIds: ['recent', 'vip', 'processing'].includes(scenario) ? [...new Set(recentGames)] : [],
    favorites: loggedIn && !newPlayer ? [...recentGames].reverse() : [],
  };
}

// A new configuration gets its own opening journal, PIN, receipts and game library.
// Ordinary reloads and other tabs keep the same identity. Never clear unrelated accounts.
export function profileVersion(config = playerConfig) {
  const key = 'sbet:preview:profile';
  const snapshot = JSON.stringify(config);
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.snapshot === snapshot && saved.id) return saved.id;
  } catch { /* No saved profile. */ }
  const id = 'demo-' + crypto.randomUUID();
  try { localStorage.setItem(key, JSON.stringify({snapshot, id})); } catch { /* Private session. */ }
  return id;
}

function gameIds(value, reverse = false) {
  if (Array.isArray(value)) return [...new Set(value.filter(id => getGame(id)))];
  const list = games.slice(0, Number.isInteger(value) && value >= 0 ? value : 4).map(game => game.id);
  return reverse ? list.reverse() : list;
}

function choice(key, value, allowed, fallback) {
  if (allowed.includes(value)) return value;
  console.warn('player-config.js — invalid ' + key, value, 'Using', fallback);
  return fallback;
}

export function configuredPlayer(ledgerAccount, config = playerConfig) {
  const wagering = choice('wagering', config.wagering, [...Object.keys(wageringBalances), 'empty'], 'active');
  const vip = {...config.vip};
  vip.tier = choice('vip.tier', vip.tier, [null, ...Object.keys(vipTierExamples)], 'none');
  const kyc = choice('kyc', config.kyc, ['basic','review','approved','rejected'], 'basic');
  const isAgent = choice('isAgent', config.isAgent ?? (config.referral === 'agent'), [true,false], false);
  const referral = !isAgent && config.referral === 'agent' ? 'active' : config.referral;
  const scenario = choice('referral', 'invite-' + referral, inviteScenarios.map(item => item.id), 'invite-active');
  const subAgentCount = isAgent && Number.isSafeInteger(config.subAgentCount) && config.subAgentCount > 0
    ? config.subAgentCount : 0;
  const balance = Number.isFinite(config.balance) && config.balance >= 0
    ? Math.round(config.balance * 100) / 100 : wageringBalances[wagering] ?? wageringBalances.active;
  const processing = !!config.processingWithdrawal && balance > 0;
  const player = createScenario(processing ? 'processing' : 'recent');
  if (config.sampleHistory === false) player.records = player.records.filter(record => record.status === 'Processing');
  if (processing) {
    // Show a first, pending withdrawal in Transactions and Starter Tasks.
    player.records = player.records.filter(record => record.kind !== 'Withdrawal' || record.status === 'Processing');
    const pending = player.records.find(record => record.status === 'Processing');
    pending.amount = Math.min(balance, pending.amount);
    delete pending.stamp;
  }
  return {
    ...player, identity:'custom', scenario, ledgerAccount, accountPhone:'', wageringDemo:null, balance,
    demoProfile:{...config, wagering, vip, kyc, referral, isAgent, subAgentCount},
    displayName:config.displayName, memberId:config.memberId, maskedPhone:config.maskedPhone,
    passwordsSet:{login:!!config.loginPasswordSet, wallet:!!config.walletPasswordSet},
    restricted:!!config.restricted, limits:{daily:choice('dailyLimit', config.dailyLimit, limitSteps, 500)},
    kyc:newVerification(scenario, kyc), verificationStatus:['basic','rejected'].includes(kyc) ? 'unverified' : kyc,
    pendingVerification:kyc === 'review',
    favorites:gameIds(config.favorites, true), historyIds:gameIds(config.recentGames),
  };
}
