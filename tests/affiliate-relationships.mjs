import test from 'node:test';
import assert from 'node:assert/strict';
import {activateVipClock} from '../src/vip-clock.js';
import {playerConfig} from '../src/player-config.js';
import {configuredPlayer} from '../src/player-profile.js';
import {bindInvite, inviteCode, isInviteCode} from '../src/invite-identity.js';
import {setVerification, syncRewards, recordBet, recordTransfer} from '../src/reward-ledger.js';
import {stats,period} from '../src/affiliate-math.js';
import {affiliateProfile, syncAffiliate, saveLink, toggleLink, submitApplication, platformDecision,
  inviteAgent, respondInvite, reviewApplication, changeRate, allowedRange} from '../src/affiliate-model.js';

let now;
const application = {method:'Telegram',account:'@test',channels:['Website'],referrals:'11–50',url:'',notes:''};
test.beforeEach(t => {
  now = Date.parse('2026-12-14T15:00:00+08:00');
  t.mock.method(Date,'now',()=>now);
  activateVipClock('recent');
  const store = new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length() { return store.size; },key:i => [...store.keys()][i],
    getItem:k => store.get(k) ?? null, setItem:(k,v) => store.set(k,v), removeItem:k => store.delete(k),
  }});
});
function account(id,extra = {}) {
  const state={...affiliateProfile('affiliate-'+id),loggedIn:true,kyc:{review:'approved'},...extra};
  syncRewards(state);
  syncAffiliate(state);
  return state;
}
const totals = (state,id = 'A') => stats(state.af.db,id,period('This Month',now));
const wager = (s,id) => assert.ok(recordBet(s,{id,stake:100,payout:0,category:'Slots',valid:true,status:'Settled'}));

function custom(key,overrides) {
  const state = configuredPlayer('demo-' + key,{...playerConfig,referral:'active',kyc:'approved',sampleHistory:true,...overrides});
  syncRewards(state);
  syncAffiliate(state);
  return state;
}
const children = ({af}) => Object.values(af.db.users).filter(u => u.parent === af.me.id && u.approvedAt);

test('custom role controls affiliate access independently of the referral history', () => {
  const member = custom('member',{referral:'agent',isAgent:false,subAgentCount:5});
  assert.equal(member.inviteView.agentAt,null);
  assert.equal(member.af.me.status,'None');
  assert.equal(children(member).length,0);
  const legacy = custom('legacy',{referral:'agent',isAgent:undefined,subAgentCount:0});
  assert.ok(legacy.inviteView.agentAt);
  assert.equal(legacy.af.me.status,'Approved');
  const empty = custom('empty',{referral:'empty',isAgent:true,subAgentCount:0});
  assert.equal(empty.af.me.status,'Approved');
  assert.equal(empty.inviteView.friends.length,0);
  assert.equal(children(empty).length,0);
  for (const subAgentCount of [-1,2.5,undefined]) {
    assert.equal(children(custom('bad-' + subAgentCount,{isAgent:true,subAgentCount})).length,0);
  }
});

test('configured direct agents have independent IDs, activity and persisted rates', () => {
  const config = {isAgent:true,subAgentCount:3};
  const first = custom('first',config), team = children(first);
  assert.equal(first.inviteView.canRestore,false);
  assert.equal(first.inviteView.friends.length,7);
  assert.equal(first.af.me.approvedAt,first.inviteView.agentAt);
  assert.doesNotMatch(first.af.me.id,/demo-/);
  assert.equal(new Set(team.map(u => u.id)).size,3);
  assert.ok(team.every(u => u.status === 'Approved' && totals(first,u.id).active === 1));
  changeRate(first,team[0].id,18);
  const next = custom('second',{...config,subAgentCount:1,sampleHistory:false});
  assert.equal(children(next).length,1);
  assert.equal(totals(next,children(next)[0].id).active,0);
  assert.equal(children(account('a')).length,2);
  const restored = children(custom('first',config));
  assert.deepEqual(restored.map(u => u.id),team.map(u => u.id));
  assert.equal(restored[0].rates.at(-1).rate,18);
});

test('direct invitation and referral migration have a single earning boundary', () => {
  const a=account('a'), before=totals(a);
  const id='SB-7151';
  inviteAgent(a,id);
  assert.throws(()=>inviteAgent(a,id));
  const member=account('direct');
  const code=inviteCode(member);
  respondInvite(member,true);
  assert.ok(bindInvite('SB-OTP',code,now));
  const friend=account(null,{scenario:'new-player',memberId:'SB-OTP',ledgerAccount:'SB-OTP',displayName:'Test',balance:1000,verificationStatus:'unverified'});
  now++;
  setVerification(friend,'approved');
  recordTransfer(friend,{kind:'Deposit',amount:100,id:'first',status:'Completed'});
  wager(friend,'prior');
  assert.deepEqual(totals(account('a')),before);
  submitApplication(friend,application);
  submitApplication(member,application);
  assert.throws(()=>platformDecision(member,true,40));
  assert.throws(()=>reviewApplication(a,id,true,41));
  reviewApplication(a,id,true,30);
  const prior=account('direct').inviteView;
  now++;
  platformDecision(member,true);
  const active=account('direct'), af=active.af;
  assert.equal(af.me.links[0].code,code);
  assert.equal(active.inviteView.friends.length,8);
  assert.deepEqual(active.inviteView.records,prior.records);
  assert.equal(af.db.members.filter(m=>m.parent===id).length,8);
  assert(af.db.members.some(m=>m.parent===id && m.registeredAt < now - 90*86400000));
  const migrated=af.db.members.find(m=>m.id==='SB-OTP');
  assert(migrated.deposit && migrated.valid);
  assert.equal(af.db.users['SB-OTP'].status,'Pending Agent Review');
  assert.equal(totals(active,id).net,0);
  wager(friend,'after');
  wager(active,'own-play');
  const updated=account('a');
  assert.equal(totals(updated,id).net,100);
  assert.equal(totals(updated).net,before.net + 100);
  assert.equal(account('direct').inviteView.estimate,prior.estimate);
  assert.throws(()=>inviteAgent(updated,id));
});

test('channel codes, disabled registration, profile switching and KYC', () => {
  const a=account('a');
  const code=saveLink(a,'Channel');
  assert(bindInvite('SB-NEW',code,now));
  toggleLink(a,code,false);
  assert(!isInviteCode(code));
  assert(!bindInvite('SB-FAIL',code,now));
  const refreshed=account('a');
  assert.equal(totals(refreshed).registered,totals(a).registered + 1);
  const linked=account('sb-new');
  assert.equal(linked.verificationStatus,'unverified');
  assert.throws(()=>submitApplication(linked,application));
  toggleLink(a,code,true);
  assert(isInviteCode(code));
  assert(!bindInvite('SB-NEW',code,now));
});

test('future parent rate caps initial rates and preserves historical bills', () => {
  const a=account('a'), b=account('b');
  const bills=a.af.db.statements.filter(s=>s.status!=='Estimated');
  assert.deepEqual(allowedRange(a.af.db,'B'),[20,40]);
  assert.throws(()=>changeRate(a,'B',19));
  changeRate(a,'B',22);
  assert.equal(account('b').af.me.rate,30);
  assert.throws(()=>changeRate(b,'C',23));
  changeRate(b,'C',22);
  now=Date.parse('2027-01-01T00:00:00+08:00');
  const next=account('b');
  assert.equal(next.af.me.rate,22);
  assert.equal(next.af.db.users.C.rate,22);
  for(const bill of bills) assert.deepEqual(next.af.db.statements.find(s=>s.id===bill.id),bill);
});

test('a future VIP sample cannot lock the current affiliate month', () => {
  activateVipClock('vip-restore');
  const first=account('a');
  assert.equal(first.af.db.statements[0].month,'2026-12');
  assert.equal(first.af.db.statements[0].status,'Estimated');
  activateVipClock('recent');
});
