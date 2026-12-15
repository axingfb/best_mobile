import {rewardNow} from './reward-ledger.js';
import {bonusOrderId, transactionParams} from './transactions.js';
import {dayMs} from './transaction-calendar.js';
import {walletMessages} from './inbox-wallet.js';
import {promotionMessages} from './inbox-promotions.js';
import {vipTiers} from './vip-config.js';
import {openingMember} from './vip-model.js';
import {inviteConfig} from './invite-config.js';
import {formatPesos} from './html.js';

const hour = dayMs / 24;
const retention = 90 * dayMs;
const support = {label:'Contact Support', page:'support'};
const vip = {label:'View VIP Club', page:'vip'};
const memory = new Map();
export const inboxKey = account => 'sbet:inbox:v1:' + (account.ledgerAccount || account.scenario);

function load(key) {
  if (memory.has(key)) return memory.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function store(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { memory.set(key, data); }
}

// Only keep the account's time anchor, read receipts and events that have no
// ledger of their own. No credentials or copies of wallet records are stored.
function mailbox(key, now) {
  const box = load(key);
  if (box) return box;
  const fresh = {seedAt:now, read:{}, passwordChanges:[]};
  store(key, fresh);
  return fresh;
}

export function passwordChanged(account, kind, now = rewardNow()) {
  const key = inboxKey(account);
  const box = mailbox(key, now);
  box.passwordChanges.push({id:crypto.randomUUID(), at:now, kind});
  store(key, box);
}

function rewardMessage(record, seedAt) {
  const {id, sourceName, sourceType, amount, status, earnedAt, claimedAt, mode} = record;
  const automatic = mode === 'auto';
  const at = automatic ? claimedAt : earnedAt;
  const action = status === 'claimed'
    ? {label:'View Transaction', page:'records', params:transactionParams(bonusOrderId(id))}
    : {label:'View Rewards', page:'rewards', params:{tab:status}};
  const message = {
    id:'reward:' + id, category:'Rewards', at, read:at < seedAt - dayMs, action,
    status:automatic ? '' : {pending:'To claim', claimed:'Claimed', expired:'Expired'}[status],
  };
  if (sourceType === 'Referral') {
    const bonus = record.kind === 'bonus';
    const earned = bonus
      ? `You earned a ${formatPesos(amount)} referral bonus for inviting ${record.friendName}.`
      : `You earned ${formatPesos(amount)} in commission for ${record.periodLabel}.`;
    const reminder = {pending:'Claim it in Rewards.', claimed:'We added it to your wallet.', expired:'The claim period has ended.'};
    return {...message, title:bonus ? 'Friend qualified' : 'Weekly commission settled', body:earned + ' ' + reminder[status]};
  }
  const money = 'PHP ' + amount.toLocaleString('en-PH', {minimumFractionDigits:2, maximumFractionDigits:2});
  const name = sourceName.replace(/^(Daily|Starter) · /, '');
  const title = sourceType === 'Task' ? (sourceName.startsWith('Daily') ? 'Daily task reward' : 'Starter task reward') : name;
  const body = automatic ? `We added ${money} to your wallet for ${name}.`
    : sourceType === 'Task' ? `You earned ${money} for completing “${name}”.`
    : sourceType === 'VIP' ? `You earned ${money} in VIP Club${record.periodStart ? ' for ' + record.periodLabel : ''}.`
    : `You earned ${money} from this promotion.`;
  return {...message, title:automatic ? 'Bonus credited' : title, body};
}

function passwordMessage({kind, id, at}, read = false) {
  const type = kind === 'login' ? 'Login' : 'Wallet';
  return {id:'password:' + id, at, read, title:type + ' password changed',
    body:kind === 'login'
      ? 'Your new password is active. If you didn’t make this change, contact support right away.'
      : 'Your wallet password has been updated. Use the new password for your next withdrawal.',
    action:support};
}

function systemMessages(state, box) {
  const {seedAt, passwordChanges} = box;
  const messages = passwordChanges.map(item => passwordMessage(item));
  const existing = state.scenario !== 'new-player';
  if (existing) {
    messages.push(
      {id:'login', at:seedAt - 80 * 60000, title:'New sign-in detected',
        body:'Your account was accessed from Chrome on Android near Cebu City. If this wasn’t you, change your login password and contact support.', action:support},
      {id:'payments', at:seedAt - 14 * hour, title:'Maya maintenance',
        body:'Maya deposits and withdrawals will pause from 02:00 to 03:00 PHT during scheduled maintenance. GCash will remain available.', read:true},
      passwordMessage({id:'wallet', kind:'wallet', at:seedAt - 4 * dayMs}, true),
      passwordMessage({id:'login', kind:'login', at:seedAt - 10 * dayMs}, true),
      {id:'maintenance', at:seedAt - 16 * dayMs, title:'Platform maintenance',
        body:'S Bet will be offline from 04:00 to 04:30 PHT tomorrow. Your wallet balance and game history will be available when you sign back in.', read:true},
      {id:'rules', at:seedAt - 36 * dayMs, title:'VIP rules updated',
        body:'Settled sports wagers now earn 3 XP per peso. Other eligible casino wagers earn 1 XP per peso. Voided bets don’t count.', action:vip, read:true},
      {id:'announcement', at:seedAt - 82 * dayMs, title:'Official support channels',
        body:'S Bet support will never ask for your password or verification code. Report suspicious messages through Live Support.', action:support, read:true},
    );
    const initial = openingMember(state.scenario, state.demoProfile?.vip);
    const tier = vipTiers.find(item => item.id === initial.tier);
    if (tier) messages.push({id:'vip-welcome', at:seedAt - 12 * dayMs, title:`Welcome to ${tier.name}`,
      body:`You’ve reached ${tier.name} in VIP Club. You can now review your benefits and monthly XP target.`, action:vip, read:true});
  }
  const review = state.kyc.review;
  if (review === 'rejected' || state.demoProfile?.kyc === 'rejected' || state.scenario === 'kyc-rejected') {
    const retry = review === 'rejected';
    messages.push({id:'kyc-rejected', at:seedAt - 6 * hour, title:'Identity check declined',
      body:'We couldn’t verify your updated ID. The front was blurry. Please resubmit a clear photo with all four corners visible.',
      action:retry ? {label:'Verify Now', page:'account'} : null, read:!retry});
  }
  if (review === 'approved' || state.verifiedAt) {
    messages.push({id:'kyc-approved', at:state.verifiedAt ?? seedAt - 2 * hour, title:'Identity verified',
      body:'Your ID and personal details passed our review. Your account is now fully verified.'});
  }
  for (const {from,to,at} of [...state.vipView.tierChanges].reverse()) {
    const tier = vipTiers.find(item => item.id === to);
    const previous = vipTiers.find(item => item.id === from);
    const down = previous && tier.threshold < previous.threshold;
    messages.push({id:`vip:${at}:${from}:${to}`, at, action:vip,
      title:down ? 'VIP tier adjusted' : `Upgraded to ${tier.name}`,
      body:down ? `Your monthly XP fell below the ${previous.name} target. You’re now at ${tier.name}. Check VIP Club for the XP needed to restore your tier.`
        : `You’ve reached ${tier.name}. Visit VIP Club to see your new benefits and monthly XP target.`});
  }
  return messages.map(item => ({...item, id:'system:' + item.id, category:'System'}));
}

export function syncInbox(state, now = rewardNow()) {
  state.inbox = [];
  state.inboxSeedAt = null;
  if (!state.loggedIn) return Infinity;
  const key = inboxKey(state);
  const box = mailbox(key, now);
  const cutoff = now - retention;
  let changed = false;
  for (const [id, at] of Object.entries(box.read)) {
    if (at < cutoff) { delete box.read[id]; changed = true; }
  }
  const recent = box.passwordChanges.filter(item => item.at >= cutoff);
  if (changed || recent.length !== box.passwordChanges.length) {
    box.passwordChanges = recent;
    store(key, box);
  }
  state.inboxSeedAt = box.seedAt;
  // The same manual award keeps its original ID and delivery time after claim
  // or expiry. Automatic awards only produce a receipt once money is credited.
  const rewards = state.rewardView.records
    .filter(item => item.mode === 'auto' ? item.status === 'claimed' : item.status !== 'locked')
    .map(item => rewardMessage(item, box.seedAt));
  const {unlockedAt, agentAt} = state.inviteView || {};
  if (unlockedAt != null) {
    const {unlockCount, commission} = inviteConfig;
    const rate = commission.rate.toLocaleString('en-PH', {style:'percent', maximumFractionDigits:2});
    rewards.push({
      id:'invite:unlocked', category:'Rewards', at:unlockedAt, read:unlockedAt < box.seedAt - dayMs,
      title:'Weekly commission unlocked',
      body:`You unlocked ${rate} weekly commission when ${unlockCount} ${unlockCount === 1 ? 'friend' : 'friends'} qualified.`,
      action:agentAt != null ? {label:'View Reward History', page:'invite-history'} : {label:'View Earnings', page:'invite'},
    });
  }
  const messages = [
    ...(state.af?.db.messages.filter(m => m.owner === state.af.me.id) || []),
    ...rewards, ...walletMessages(state, now, box.seedAt),
    ...promotionMessages(state, box.seedAt), ...systemMessages(state, box),
  ];
  const mode = state.demoProfile?.inbox;
  state.inbox = messages.filter(item => item.at >= cutoff && item.at <= now && (mode !== 'empty' || item.at > box.seedAt))
    .map(item => {
      const initial = item.at <= box.seedAt && ['read','unread'].includes(mode) ? mode === 'read' : !!item.read;
      return {...item, read:initial || Object.hasOwn(box.read, item.id)};
    })
    // Claiming one of several simultaneous awards must not reorder the mail.
    .sort((a,b) => b.at - a.at || (a.category === 'Rewards' && b.category === 'Rewards' ? a.id.localeCompare(b.id) : 0));
  const oldest = state.inbox.at(-1);
  return oldest ? oldest.at + retention + 1 : Infinity;
}

export function markRead(state, id) {
  const key = inboxKey(state);
  const box = mailbox(key, rewardNow());
  for (const message of state.inbox) {
    if (message.read || (id && message.id !== id)) continue;
    box.read[message.id] = message.at;
    message.read = true;
  }
  store(key, box);
}
