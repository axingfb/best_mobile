import {readAffiliate, saveAffiliate, ownerKey} from './affiliate-store.js';
import {inviteBindings, inviteCode, isInviteCode} from './invite-identity.js';
import {affiliateActivity, referralSnapshot, previewNow, syncRewards, walletCheckpoint} from './reward-ledger.js';
import {monthKey, monthStart, pay, rateAt, seedHistory, settle} from './affiliate-math.js';
import {formatPesos} from './html.js';

const day = 86400000;
const pendingAgent = 'Pending Agent Review', pendingPlatform = 'Pending Platform Review';
const samples = [
  // key, agent or member ID, account name, parent, opening cash, rate, status
  ['a','A','Alonzo',null,5800.50,40],
  ['b','B','Bea','A',2500,30],
  ['c','C','Carlo','B',1200,20],
  ['d','D','Dani','A',3500,25],
  ['member','SB-7150','Mika',null,1000],
  ['direct','SB-7151','Jessa','A',1200],
  ['basic','SB-7152','Lou',null,1000],
  ['pending','SB-7153','Rafael','A',1300,null,pendingAgent],
  ['platform','SB-7154','Nico',null,1400,null,pendingPlatform],
  ['rejected','SB-7155','Maya','A',1250,null,'Rejected'],
  ['suspended','SB-7156','Sofia',null,1100,35,'Suspended'],
];
function user(id, key, name, parent, balance, memberId = id, scenario = key) {
  return {id, key, name, memberId, scenario, parent, balance, opening:balance, status:'None',
    approvedAt:null, links:[], rates:[], rate:0, application:null, invited:false};
}
const direct = (db, parent, id) => db.members.find(m => m.parent === parent && m.id === id && !m.endedAt);
const byKey = (db, key) => Object.values(db.users).find(u => u.key === key);
const mask = name => name.slice(0,1) + '***' + name.slice(-1);
const nextMonth = now => monthStart(monthKey(monthStart(monthKey(now)) + 32 * day));
const codeFor = u => inviteCode({ledgerAccount:u.key});
function requireThat(ok, message = 'This action is no longer available.') {
  if (!ok) throw new Error(message);
}
function notify(db, owner, at, title, body, page = 'affiliate', params = {}, label = 'View Affiliate', id = crypto.randomUUID()) {
  const entry = {id:'af:' + id, owner, at, title, body, category:'System', action:{page, params, label}};
  db.messages.unshift(entry);
}
function uniqueCode(db) {
  let code;
  do { code = 'SB' + crypto.randomUUID().slice(0,8).toUpperCase(); }
  while (isInviteCode(code) || Object.values(db.users).some(u => u.links.some(l => l.code === code)));
  return code;
}
function addLink(db, u, name, at, code = uniqueCode(db)) {
  u.links.push({name, code, enabled:true, createdAt:at});
}
function openAgent(db,u,rate,at) {
  Object.assign(u,{approvedAt:at,rate,rates:[{rate,at}]});
  const code = codeFor(u);
  addLink(db,u,'Default',at,code);
  return code;
}
function seed(now) {
  const db = {users:{}, members:[], events:[], statements:[], postings:[], messages:[], createdAt:now};
  const at = monthStart(monthKey(now - 225 * day));
  for (const [i, [key,id,name,parent,balance,rate,status]] of samples.entries()) {
    const u = user(id,'affiliate-' + key,name,parent,balance, id.length === 1 ? 'SB-710' + i : id);
    db.users[id] = u;
    u.status = status || (rate ? 'Approved' : 'None');
    if (u.status !== 'None') {
      u.application = {method:'Telegram',account:'@' + name.toLowerCase() + '_team',
        channels:['Social Media','Community'],referrals:'51–100',url:'',notes:'I run a local sports community.',
        at:rate ? at - day : now - (i - 6) * 3600000};
    }
    if (rate) {
      openAgent(db,u,rate,at);
      ['Facebook','Telegram','TikTok'].forEach(name => addLink(db,u,name,at));
    }
    if (u.status === 'Rejected') {
      u.application.reason = 'We couldn’t verify your channel. Add a public promotion URL and apply again.';
      notify(db,id,now - 600000,'Application declined by your agent',u.application.reason);
    }
    if (u.status === 'Suspended') notify(db,id,now - 600000,'Affiliate access suspended','Contact support to review your account.');
    if (u.status === pendingAgent) applicationNotice(db,u);
  }
  for (const u of Object.values(db.users)) {
    if (!u.parent || u.approvedAt) continue;
    const registeredAt = now - 18 * day;
    db.members.push({id:u.id,parent:u.parent,name:mask(u.name),code:db.users[u.parent].links[0].code,
      registeredAt,joinedAt:registeredAt,deposit:true,valid:true});
  }
  seedHistory(db,now);
  return db;
}

export function affiliateProfile(scenario) {
  if (!scenario?.startsWith('affiliate-')) return null;
  let db = readAffiliate();
  if (!db) { db = seed(previewNow()); saveAffiliate(db); }
  const u = Object.values(db.users).find(item => item.scenario === scenario);
  if (!u) return null;
  return {scenario, memberId:u.memberId, displayName:u.name, balance:u.opening,
    verificationStatus:scenario === 'affiliate-basic' || u.key !== scenario ? 'unverified' : 'approved',
    ledgerAccount:u.key !== scenario ? u.key : null, records:[], historyIds:[], favorites:[]};
}
function memberAccount(db,m) {
  return db.users[m.id] ??= user(m.id,'affiliate-' + m.id.toLowerCase(),m.name,m.parent,1000);
}
// Keep the private profile key separate from IDs in links, lists and statements.
function demoAgentId(db) {
  db.lastAgentId = (db.lastAgentId ?? 1000) + 1;
  return 'AG-' + db.lastAgentId;
}
function current(db,state) {
  const key = ownerKey(state);
  let u = byKey(db,key);
  if (!u) {
    const id = state.demoProfile ? demoAgentId(db)
      : state.ledgerAccount || (state.scenario === 'recent' ? state.memberId : state.scenario);
    u = user(id,key,state.displayName,null,state.balance,state.memberId,state.scenario);
    db.users[id] = u;
  }
  u.name = state.displayName;
  return u;
}

// Create the opening team once. Later rate changes and new approvals stay in the journal.
function seedSubAgents(db,me,profile) {
  const names = ['Mara','Luis','Cheska','Ramon','Inez','Noel','Alyssa','Marco'];
  const at = me.approvedAt;
  for (let i = 0; i < profile.subAgentCount; i++) {
    const id = demoAgentId(db);
    const name = names[i % names.length] + (i < names.length ? '' : ' ' + (Math.floor(i / names.length) + 1));
    const child = user(id,me.key + ':sub:' + id,name,me.id,1000);
    db.users[id] = child;
    child.status = 'Approved';
    const code = openAgent(db,child,30 - (i % 4) * 5,at);
    if (profile.sampleHistory === false) continue;
    const memberId = 'SB-' + id + '-1';
    db.members.push({id:memberId,parent:id,name:'Lu***o',code,registeredAt:at,joinedAt:at,deposit:true,valid:true});
    db.events.push({id:memberId,at,deposit:1000,wager:800,payout:[320,650,990,800][i % 4]});
  }
}

// Original friend IDs are local to a fixture. Scope them to its account while
// preserving real local registrations and the original referral code.
function attach(db,u,binding,friend) {
  const {memberId:id,registeredAt,code} = binding;
  if (db.members.some(m => m.id === id) || db.users[id]?.approvedAt) return;
  const joinedAt = Math.max(registeredAt,u.approvedAt);
  const prior = affiliateActivity(id).find(e => e.at < joinedAt && e.record?.kind === 'Deposit' && e.record.status === 'Completed');
  db.members.push({id,parent:u.id,code,registeredAt,joinedAt,
    name:'SB-***' + id.slice(-3),deposit:!!prior,valid:friend?.status === 'qualified'});
  const child = db.users[id] ??= user(id,id,'Player ' + id.slice(-4),u.id,1000,id,'affiliate-' + id.toLowerCase());
  child.parent = u.id;
  if (child.scenario === 'new-player') child.scenario = 'affiliate-' + id.toLowerCase();
  if (child.status === pendingPlatform && child.application.rate == null) {
    child.status = pendingAgent;
    applicationNotice(db,child,joinedAt);
    notify(db,id,joinedAt,'Agent review required','Your new direct agent will review your application before the platform.');
  }
}
function convert(db,u,rate,now) {
  const prior = direct(db,u.parent,u.id);
  if (prior) prior.endedAt = now;
  u.status = 'Approved';
  u.invited = false;
  const code = openAgent(db,u,rate,now);
  const {sample,view} = referralSnapshot(u,now);
  const bound = inviteBindings().filter(item => item.code === code);
  for (const item of bound) attach(db,u,item,view.friends.find(f => f.id === item.id));
  for (const friend of view.friends) {
    if (bound.some(item => item.id === friend.id)) continue;
    const id = 'SB-' + u.id + '-' + friend.id.toUpperCase();
    db.members.push({id,name:friend.name,registeredAt:friend.registeredAt,parent:u.id,joinedAt:now,
      code,deposit:friend.deposit,valid:friend.status === 'qualified'});
    for (const event of sample.members.find(m => m.id === friend.id)?.bets || []) {
      if (event.at >= now) db.events.push({id,at:event.at,wager:event.stake,payout:event.payout});
    }
  }
}
function importActivity(db) {
  for (const binding of inviteBindings()) {
    const owner = Object.values(db.users).find(u => u.links.some(l => l.code === binding.code));
    if (owner) attach(db,owner,binding);
  }
  const seen = new Set(db.events.map(event => event.source));
  for (const m of db.members) {
    const account = db.users[m.id];
    if (!account) continue;
    for (const event of affiliateActivity(account.key)) {
      const {at,bet,record,key} = event;
      if (at < m.joinedAt || at >= (m.endedAt ?? Infinity)) continue;
      const source = account.key + ':' + key;
      if (seen.has(source)) continue;
      if (bet?.valid && bet.status === 'Settled') {
        db.events.push({source,id:m.id,at,wager:bet.stake,payout:bet.payout});
      } else if (record?.status === 'Completed') {
        const deposit = record.kind === 'Deposit';
        if (deposit && !m.deposit) { m.deposit = true; m.depositAt = at; }
        db.events.push({source,id:m.id,at,[deposit ? 'deposit' : 'withdrawal']:record.amount});
      }
    }
  }
}
function reconcile(db,now) {
  for (const u of Object.values(db.users)) if (u.approvedAt) u.rate = rateAt(u,now);
  settle(db,now);
  for (const bill of db.statements) {
    if (!bill.createdAt || bill.createdAt > now || bill.notified) continue;
    bill.notified = true;
    const {agent,month,id,status,createdAt} = bill;
    if (!db.messages.some(m => m.id === 'af:bill-' + id)) {
      notify(db,agent,createdAt,'Commission statement ready',month + ' · ' + formatPesos(bill.amount),
        'af-statement',{id},'View Statement','bill-' + id);
      if (status === 'Pending Payment' && db.users[agent].parent) {
        notify(db,db.users[agent].parent,createdAt,'Sub-agent payment due',
          month + ' · ' + db.users[agent].name + ' · ' + formatPesos(bill.amount),
          'af-statement',{id},'View Payment','due-' + id);
      }
    }
  }
}
export function syncAffiliate(state,now = previewNow()) {
  if (!state.loggedIn) { state.af = null; return; }
  let db = readAffiliate();
  const before = JSON.stringify(db);
  db ??= seed(now);
  importActivity(db);
  const me = current(db,state);
  if (state.inviteView?.agentAt && !me.approvedAt) {
    me.previewApproval = !state.demoProfile?.isAgent;
    convert(db,me,40,state.inviteView.agentAt);
    if (state.demoProfile?.isAgent) seedSubAgents(db,me,state.demoProfile);
  } else if (me.previewApproval && !state.inviteView?.agentAt) {
    db.members = db.members.filter(m => m.parent !== me.id);
    db.statements = db.statements.filter(b => b.agent !== me.id);
    Object.assign(me,{status:'None',approvedAt:null,rate:0,links:[],rates:[],previewApproval:false});
  }
  me.balance = state.balance;
  if (me.scenario === 'affiliate-basic') me.kycApproved = state.kyc?.review === 'approved';
  reconcile(db,now);
  if (JSON.stringify(db) !== before) saveAffiliate(db);
  state.af = {db,me,now};
}
function mutate(state,operation) {
  const db = readAffiliate(), now = previewNow();
  const me = byKey(db,ownerKey(state));
  requireThat(state.loggedIn && me && me.id === state.af?.me.id);
  reconcile(db,now);
  const result = operation(db,me,now);
  reconcile(db,now);
  saveAffiliate(db);
  state.af = {db,me,now};
  return result;
}
function applicationNotice(db,u,at = u.application.at) {
  notify(db,u.parent,at,'New affiliate application',u.memberId + ' applied to join your team.',
    'af-review',{id:u.id},'Review Application');
}
export function submitApplication(state,form) {
  mutate(state,(db,u,now) => {
    requireThat(state.kyc.review === 'approved' && (!state.ledgerAccount || state.verificationStatus === 'approved'),'Verify your identity first.');
    requireThat(['None','Rejected'].includes(u.status));
    requireThat(form.method && form.account?.trim() && form.channels?.length && form.referrals,'Complete all required fields.');
    u.application = {...form,at:now,reason:'',rate:null};
    u.status = u.parent ? pendingAgent : pendingPlatform;
    u.invited = false;
    if (u.parent) applicationNotice(db,u);
  });
}
export function inviteAgent(state,id) {
  mutate(state,(db,me,now) => {
    const m = direct(db,me.id,id);
    requireThat(me.status === 'Approved' && m);
    const u = memberAccount(db,m);
    requireThat(!u.invited && !u.accepted && ['None','Rejected'].includes(u.status));
    u.invited = true;
    notify(db,id,now,'Affiliate invitation',me.name + ' invited you to become a sub-agent.','affiliate',{},'View Invitation');
  });
}
export function respondInvite(state,accept) {
  mutate(state,(db,me) => {
    requireThat(me.invited && !me.approvedAt);
    me.accepted = accept;
    me.invited = false;
    if (accept) me.status = 'None';
  });
}
function checkRate(value,[min,max]) {
  requireThat(value !== '' && value != null && Number.isFinite(+value) && Math.round(+value * 100) / 100 === +value && +value >= min && +value <= max,
    'Enter a rate from ' + min + '% to ' + max + '%.');
  return Number(value);
}
function reject(u,reason) {
  requireThat(reason?.trim(),'Enter a rejection reason.');
  u.application.reason = reason.trim();
  u.status = 'Rejected';
  u.accepted = false;
}
export function reviewApplication(state,id,approve,rate,reason) {
  mutate(state,(db,me,now) => {
    const u = db.users[id];
    requireThat(me.status === 'Approved' && u?.parent === me.id && u.status === pendingAgent && direct(db,me.id,id));
    if (approve) {
      u.application.rate = checkRate(rate,allowedRange(db,id));
      u.status = pendingPlatform;
      notify(db,id,now,'Agent review passed','Your application is with the platform for final review.');
    } else {
      reject(u,reason);
      notify(db,id,now,'Application declined by your agent',u.application.reason);
    }
  });
}
// Only the prototype controls can act as the platform.
export function platformDecision(state,approve,rate,reason) {
  mutate(state,(db,u,now) => {
    requireThat(u.status === pendingPlatform);
    if (!approve) {
      reject(u,reason);
      notify(db,u.id,now,'Platform review declined',u.application.reason);
      return;
    }
    const initial = u.parent ? checkRate(u.application.rate,allowedRange(db,u.id)) : checkRate(rate,[0,100]);
    convert(db,u,initial,now);
    notify(db,u.id,now,'Platform review passed','Your affiliate application was approved.');
    notify(db,u.id,now,'Affiliate access enabled','Your default link is ready. Your commission rate is ' + initial + '%.');
    if (u.parent) notify(db,u.parent,now,'New sub-agent',u.name + ' joined your team.','af-agent',{id:u.id},'View Sub-agent');
  });
}
export function suspendAffiliate(state) {
  mutate(state,(db,u,now) => {
    requireThat(u.approvedAt);
    const suspended = u.status !== 'Suspended';
    u.status = suspended ? 'Suspended' : 'Approved';
    notify(db,u.id,now,suspended ? 'Affiliate access suspended' : 'Affiliate access enabled',
      suspended ? 'Contact support to review your account.' : 'Your affiliate access has been restored.');
  });
}
export function allowedRange(db,id) {
  const child = db.users[id], parent = db.users[child.parent];
  const children = Object.values(db.users).filter(u => u.parent === id);
  const lower = Math.max(0,...children.map(u => u.approvedAt ? Math.max(u.rate,u.rates.at(-1).rate) :
    u.status === pendingPlatform ? u.application.rate : 0));
  return [lower,Math.min(parent.rate,parent.rates.at(-1).rate)];
}
export function changeRate(state,id,rate) {
  mutate(state,(db,me,now) => {
    const child = db.users[id];
    requireThat(me.status === 'Approved' && child?.parent === me.id && child.approvedAt);
    const value = checkRate(rate,allowedRange(db,id)), at = nextMonth(now);
    const pending = child.rates.find(item => item.at === at);
    if (pending) (child.superseded ??= []).push({...pending,replacedAt:now});
    child.rates = child.rates.filter(item => item.at < at);
    child.rates.push({rate:value,at,changedAt:now});
    notify(db,id,now,'Commission rate updated','Your rate changes to ' + value + '% on ' + monthKey(at) + '-01.');
  });
}
export function saveLink(state,name,code) {
  return mutate(state,(db,u,now) => {
    requireThat(u.status === 'Approved');
    const label = name.trim();
    requireThat(label && label.length <= 40,'Enter a link name of up to 40 characters.');
    requireThat(!u.links.some(l => l.code !== code && l.name.toLowerCase() === label.toLowerCase()),'Use a different link name.');
    const item = u.links.find(l => l.code === code);
    if (code) { requireThat(item); item.name = label; }
    else addLink(db,u,label,now);
    return code || u.links.at(-1).code;
  });
}
export function toggleLink(state,code,enabled) {
  mutate(state,(db,u) => {
    const link = u.links.find(l => l.code === code);
    requireThat(u.status === 'Approved' && link);
    link.enabled = enabled;
  });
}
export function availableCash(s) {
  if (s.restricted || s.pendingVerification) return 0;
  const held = s.records.filter(r => r.kind === 'Withdrawal' && r.status === 'Processing').reduce((a,r) => a + r.amount,0);
  const limited = (s.rewardView?.records || []).filter(r => r.status === 'claimed' && r.wageringRequired > 0)
    .reduce((a,r) => a + r.amount,0);
  return Math.max(0, Math.round((s.balance - held - limited) * 100) / 100);
}
export async function payCommission(state,id,platform = false) {
  const owner = ownerKey(state);
  // Always return a promise to Web Locks, including on a failed confirmation.
  const transfer = async () => {
    requireThat(owner === ownerKey(state));
    syncRewards(state);
    mutate(state,(db,me,now) => {
      requireThat(me.status === 'Approved');
      const bill = db.statements.find(b => b.id === id);
      requireThat(bill && (platform ? bill.agent === me.id && !me.parent : db.users[bill.agent].parent === me.id));
      const positions = new Map();
      for (const account of new Set([me,db.users[bill.agent]])) {
        const {balance,sequence} = walletCheckpoint(account,now);
        account.balance = balance;
        positions.set(account.id,sequence);
      }
      const prior = db.postings.length;
      const receipt = pay(db,platform ? null : me.id,id,now,availableCash(state));
      for (const entry of db.postings.slice(prior)) entry.afterSequence = positions.get(entry.owner);
      notify(db,receipt.agent,now,'Commission received',formatPesos(receipt.amount) + ' was added to your cash balance.',
        'af-statement',{id},'View Statement');
    });
    syncRewards(state);
  };
  // Serialize confirmations across tabs and recheck against the latest journal.
  if (globalThis.navigator?.locks) return navigator.locks.request('sbet:affiliate-payment',transfer);
  return transfer();
}
