import {escapeText} from './html.js';
import {duelProviders} from './duel-providers.js';
import {duelDirectoryGames} from './duel-directory-games.js';

export const oseaUrl = 'https://osea.pagcor.ph/';
export const categoryNames = ['Slots', 'Live Casino', 'Originals', 'Table Games', 'Fishing'];
export const gameRailLimit = 10;

const titles = [
  ["duel-le-bandit", "Le Bandit", "Hacksaw Gaming", "Slots", 330, 440],
  ["stake-evolution-crazy-time", "Crazy Time", "Evolution", "Live Casino", 408, 546],
  ["stake-plinko", "Plinko", "Stake Originals", "Originals", 600, 803],
  ["stake-pragmatic-play-sweet-bonanza-1000", "Sweet Bonanza 1000", "Pragmatic Play", "Slots", 408, 546],
  ["stake-pragmatic-play-gates-of-olympus-1000", "Gates of Olympus 1000", "Pragmatic Play", "Slots", 209, 273],
  ["duel-duel-at-dawn", "Duel at Dawn", "Hacksaw Gaming", "Slots", 330, 440],
  ["duel-fury-of-anubis", "Fury of Anubis", "Pragmatic Play", "Slots", 330, 440],
  ["stake-hacksaw-wanted-dead-or-a-wild", "Wanted Dead or a Wild", "Hacksaw Gaming", "Slots", 408, 546],
  ["duel-sweet-bonanza-2500", "Sweet Bonanza 2500", "Pragmatic Play", "Slots", 330, 440],
  ["stake-valkyrie-waylanders-forge", "Waylanders Forge", "Valkyrie", "Slots", 408, 546],
  ["duel-duel-blackjack-beta", "Duel Blackjack Beta", "CreedRoomz", "Live Casino", 255, 340],
  ["stake-pragmatic-play-live-dragon-tiger", "Dragon Tiger Live", "Pragmatic Play", "Live Casino", 408, 546],
  ["duel-lightning-roulette", "Lightning Roulette", "Evolution Gaming", "Live Casino", 330, 440],
  ["stake-evolution-bac-bo", "Bac Bo", "Evolution", "Live Casino", 408, 546],
  ["duel-super-sic-bo", "Super Sic Bo", "Evolution Gaming", "Live Casino", 330, 440],
  ["duel-plinko", "Plinko", "Duel Originals", "Originals", 430, 568],
  ["stake-mines", "Mines", "Stake Originals", "Originals", 600, 803],
  ["duel-crash", "Crash", "Duel Originals", "Originals", 406, 576],
  ["stake-blackjack", "Blackjack", "Stake Originals", "Originals", 600, 803],
  ["duel-mines", "Mines", "Duel Originals", "Originals", 412, 536],
  ["stake-onetouch-roulette", "Stake Roulette", "OneTouch", "Table Games", 408, 546],
  ["stake-bgaming-fishing-club-2", "Fishing Club 2", "BGaming", "Fishing", 204, 273]
];

const additionalTitles = [
  ["stake-dice", "Dice", "Stake Originals", "Originals", 540, 723],
  ["stake-keno", "Keno", "Stake Originals", "Originals", 540, 723],
  ["stake-limbo", "Limbo", "Stake Originals", "Originals", 540, 723],
  ["stake-pragmatic-play-sugar-rush-1000", "Sugar Rush 1000", "Pragmatic Play", "Slots", 408, 546],
  ["stake-pragmatic-play-gates-of-olympus-super-scatter", "Gates of Olympus Super Scatter", "Pragmatic Play", "Slots", 408, 546],
  ["stake-valkyrie-odins-vault", "Odin's Vault", "Valkyrie", "Slots", 407, 546],
  ["stake-evolution-casino-holdem", "Casino Hold'em", "Evolution", "Live Casino", 408, 546],
  ["stake-evolution-game-night", "Game Night", "Evolution", "Live Casino", 408, 546],
  ["stake-pragmatic-play-guess-the-number", "Guess the Number", "Pragmatic Play", "Live Casino", 408, 546],
  ["stake-pragmatic-play-live-amazing-baccarat", "Amazing Baccarat", "Pragmatic Play", "Live Casino", 408, 546],
  ["stake-evolution-lucky-baccarat", "Lucky Baccarat", "Evolution", "Live Casino", 408, 546],
  ["stake-evolution-ice-fishing", "Ice Fishing", "Evolution", "Live Casino", 408, 546],
  ["stake-pragmatic-play-xmas-party", "Xmas Party", "Pragmatic Play", "Slots", 408, 546],
  ["stake-hacksaw-le-darkchaun", "Le Darkchaun", "Hacksaw Gaming", "Slots", 408, 546],
  ["stake-pragmatic-play-slushie-party-2", "Slushie Party 2", "Pragmatic Play", "Slots", 408, 546],
  ["stake-pragmatic-play-sweet-rush-fiesta", "Sweet Rush Fiesta", "Pragmatic Play", "Slots", 408, 546],
  ["stake-pragmatic-play-moonlight-princess-xmas", "Moonlight Princess Xmas", "Pragmatic Play", "Slots", 408, 546],
  ["stake-hacksaw-denny-and-benny", "Denny and Benny", "Hacksaw Gaming", "Slots", 408, 546],
  ["stake-pragmatic-play-sugar-megarush", "Sugar Megarush", "Pragmatic Play", "Slots", 408, 546],
  ["duel-avatarux-pots-of-power-mummys-treasure", "Pots of Power: Mummy's Treasure", "AvatarUX", "Slots", 330, 440],
  ["duel-avatarux-duck-hunt-500", "Duck Hunt 500", "AvatarUX", "Slots", 330, 440],
  ["duel-backseat-gaming-shark-goes-wild", "Shark Goes Wild", "Backseat Gaming", "Slots", 330, 440],
  ["duel-backseat-gaming-diamond-mole", "Diamond Mole", "Backseat Gaming", "Slots", 330, 440],
  ["duel-big-time-gaming-bonanza", "Bonanza", "Big Time Gaming", "Slots", 330, 440],
  ["duel-big-time-gaming-extra-chilli-more-chilli", "Extra Chilli More Chilli", "Big Time Gaming", "Slots", 330, 440],
  ["duel-bullshark-games-ancient-paws", "Ancient Paws", "Bullshark Games", "Slots", 330, 440],
  ["duel-bullshark-games-arctic-duel", "Arctic Duel", "Bullshark Games", "Slots", 330, 440],
  ["duel-evolution-gaming-first-person-baccarat", "First Person Baccarat", "Evolution First Person", "Live Casino", 330, 440],
  ["duel-evolution-gaming-first-person-mega-ball", "First Person Mega Ball", "Evolution First Person", "Live Casino", 330, 440],
  ["duel-exco-game-studio-ministry-of-like", "Ministry of Like", "EXCO Game Studio", "Slots", 330, 440],
  ["duel-hacksaw-gaming-rotten", "Rotten", "Hacksaw Gaming", "Slots", 330, 440],
  ["duel-hacksaw-gaming-epic-sixsixsix", "Epic SixSixSix", "Hacksaw Gaming", "Slots", 330, 440],
  ["duel-netent-dead-or-alive-3-wanted", "Dead or Alive 3: Wanted", "NetEnt", "Slots", 330, 440],
  ["duel-netent-koi-princess", "Koi Princess", "NetEnt", "Slots", 330, 440],
  ["duel-nolimit-city-seamen", "Seamen", "Nolimit City", "Slots", 330, 440],
  ["duel-nolimit-city-outsourced-2-balkan-engineering", "Outsourced 2 - Balkan Engineering", "Nolimit City", "Slots", 330, 440],
  ["duel-nownow-gaming-street-knockout", "Street Knockout", "NowNow Gaming", "Slots", 330, 440],
  ["duel-nownow-gaming-space-mutants", "Space Mutants", "NowNow Gaming", "Slots", 330, 440],
  ["duel-penguin-king-the-fortune-eye-hold-win", "The Fortune Eye: Hold & Win", "Penguin King", "Slots", 330, 440],
  ["duel-penguin-king-chonky-kong-hold-win", "Chonky Kong: Hold & Win", "Penguin King", "Slots", 330, 440],
  ["duel-peter-sons-barbarossa-revenge", "Barbarossa Revenge", "Peter & Sons", "Slots", 330, 440],
  ["duel-peter-sons-inks-pints", "Inks & Pints", "Peter & Sons", "Slots", 330, 440],
  ["duel-pgsoft-hawaiian-tiki", "Hawaiian Tiki", "PGSoft", "Slots", 330, 440],
  ["duel-pgsoft-dreams-of-macau", "Dreams of Macau", "PGSoft", "Slots", 330, 440],
  ["duel-pragmatic-play-live-sweet-bonanza-candyland", "Sweet Bonanza Candyland", "Pragmatic Play Live", "Live Casino", 330, 440],
  ["duel-pragmatic-play-live-money-time", "Money Time", "Pragmatic Play Live", "Live Casino", 330, 440],
  ["duel-print-studios-big-stack-lumberjack", "Big Stack Lumberjack", "Print Studios", "Slots", 330, 440],
  ["duel-print-studios-cash-defense", "Cash Defense", "Print Studios", "Slots", 330, 440],
  ["duel-red-tiger-dice-dice-dice", "Dice Dice Dice", "Red Tiger", "Slots", 330, 440],
  ["duel-red-tiger-gonzos-quest-megaways", "Gonzo's Quest Megaways", "Red Tiger", "Slots", 330, 440],
  ["duel-relax-gaming-iron-bank-2", "Iron Bank 2", "Relax Gaming", "Slots", 330, 440],
  ["duel-relax-gaming-money-train-4", "Money Train 4", "Relax Gaming", "Slots", 330, 440],
  ["duel-thunderkick-the-wildos-2", "The Wildos 2", "Thunderkick", "Slots", 330, 440],
  ["duel-thunderkick-big-fin-bay", "Big Fin Bay", "Thunderkick", "Slots", 330, 440],
];

const providerInfo = [
  ['Hacksaw Gaming', 'HG', '#fdbe80', 'Character-led slots, including Le Bandit and Duel at Dawn.'],
  ['Pragmatic Play', 'PP', '#ffa865', 'Slots and live tables, from Sweet Bonanza to Dragon Tiger Live.'],
  ['Evolution', 'E', '#b6de84', 'Live dealer tables and studio game shows such as Crazy Time.'],
  ['Stake Originals', 'S', '#91e4b3', 'Original arcade and table games, including Plinko and Mines.'],
  ['Duel Originals', 'D', '#b4c9ff', 'Arcade and instant games, including Crash, Plinko and Mines.'],
  ['Valkyrie', 'V', '#b8c9ed', 'Fantasy-themed slots, including Waylanders Forge.'],
  ['CreedRoomz', 'CR', '#f4c784', 'Live dealer games, including Duel Blackjack Beta.'],
  ['OneTouch', '1T', '#8ed5f3', 'Mobile table games, including Stake Roulette.'],
  ['BGaming', 'BG', '#b3da90', 'Arcade fishing games, including Fishing Club 2.'],
];
const providers = new Map(providerInfo.map(([name, mark, color, description]) => [name, {name, mark, color, description}]));
for (const provider of duelProviders) {
  const studioInfo = providers.get(provider.name);
  const featured = duelDirectoryGames.filter(game => game[2] === provider.name).slice(0, 2).map(game => game[1]);
  providers.set(provider.name, {
    description: featured.length ? 'Featured titles include ' + featured.join(' and ') + '.' : '',
    ...studioInfo, ...provider,
  });
}
export const getProvider = name => providers.get(name === 'Evolution Gaming' ? 'Evolution' : name);
export function providerMark(nameOrProvider) {
  const provider = typeof nameOrProvider === 'string' ? getProvider(nameOrProvider) : nameOrProvider;
  if (provider?.logo) return `<img class="provider-logo" src="${provider.logo}" width="52" height="36" alt="">`;
  return provider ? `<span class="provider-mark" aria-hidden="true" style="--provider-color:${provider.color}">${escapeText(provider.mark)}</span>` : '';
}

// Editorial labels can overlap. The highest priority is the one shown on the cover.
const coverLabels = {
  'duel-le-bandit': [
    {text: 'Hot', style: 'hot', priority: 20},
    {text: 'New', style: 'new', priority: 10},
  ],
  'stake-pragmatic-play-sweet-bonanza-1000': [{text: 'Staff Pick', style: 'pick', priority: 10}],
  'duel-duel-blackjack-beta': [{text: 'Exclusive', style: 'exclusive', priority: 20}],
  'duel-lightning-roulette': [{text: 'VIP', style: 'vip', priority: 10}],
  'stake-valkyrie-waylanders-forge': [{text: 'New', style: 'new', priority: 10}],
};

export const games = [
  ...titles,
  ...additionalTitles,
  ...duelDirectoryGames,
].map(([id, name, provider, category, width, height], index) => {
  const root = 'assets/games';
  return Object.freeze({
    id, name, provider: getProvider(provider).name, category, width, height,
    cover: `${root}/${id}.webp`,
    thumbnail: `${root}/thumb/${id}.webp`,
    thumbnailWidth: Math.min(144, width),
    popularRank: index + 1,
    coverLabels: coverLabels[id] || [],
    demoRtp: [96.2, 96.5, 97.0][index % 3].toFixed(2),
    demoVolatility: ['High', 'Mid', 'Low'][index % 3],
    // Fixed local release sequence and editorial selection keep sorting repeatable.
    releaseOrder: (index * 37 + 17) % 83,
    gameShow: category === 'Live Casino' && /crazy-time|game-night|ice-fishing|candyland|money-time|mega-ball|dream-catcher|guess-the-number/.test(id),
  });
});
const byId = new Map(games.map(game => [game.id, game]));
export const getGame = id => byId.get(id);
export const enabledGames = state => games.filter(game => state.categories.includes(game.category));

export const recommendedIds = [
  'duel-fury-of-anubis', 'stake-hacksaw-wanted-dead-or-a-wild', 'stake-pragmatic-play-gates-of-olympus-1000',
  'duel-lightning-roulette', 'duel-duel-at-dawn', 'stake-mines', 'duel-sweet-bonanza-2500',
  'stake-evolution-bac-bo', 'stake-valkyrie-waylanders-forge', 'duel-crash',
  'duel-red-tiger-dice-dice-dice', 'duel-red-tiger-gonzos-quest-megaways', 'duel-relax-gaming-iron-bank-2', 'duel-relax-gaming-money-train-4', 'duel-thunderkick-the-wildos-2', 'duel-thunderkick-big-fin-bay',
];
