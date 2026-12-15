import {linkStatus} from './affiliate-store.js';
// The preview accounts have the same links in a fresh browser. Additional
// accounts and their direct relationships live alongside the local OTP data.
const demoCodes = new Map([
  ['recent', 'SB8F2K6M'],
  ['SB-0222', 'SB9Q3L2X'],
  ['invite-empty', 'SB4H8T2V'],
  ['invite-locked', 'SB3K7N5C'],
  ['invite-unlocked', 'SB5M3W9P'],
  ['invite-active', 'SB2V8D4R'],
  ['invite-zero', 'SB6X9J2F'],
  ['invite-agent', 'SB7T2Q6G'],
  ['invite-auto', 'SB9Y4H8L'],
]);
const codePrefix = 'sbet:invite:code:';
const memberPrefix = 'sbet:invite:member:';
const fallback = new Map();

function read(key) {
  if (fallback.has(key)) return fallback.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { fallback.set(key, value); }
}

function entries(prefix) {
  const keys = new Set(fallback.keys());
  try {
    for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i));
  } catch { /* Private preview. */ }
  return [...keys].filter(key => key?.startsWith(prefix)).map(read).filter(Boolean);
}

export function isInviteCode(code) {
  return linkStatus(code) ?? ([...demoCodes.values()].includes(code) || entries(codePrefix).includes(code));
}

export function inviteCode(state) {
  const owner = state.ledgerAccount || state.scenario;
  if (!owner || owner === 'guest') return '';
  const key = codePrefix + owner;
  const issued = demoCodes.get(owner) || read(key);
  if (issued) return issued;
  let code;
  do { code = 'SB' + crypto.randomUUID().slice(0, 8).toUpperCase(); } while (isInviteCode(code));
  write(key, code);
  return code;
}

// Called only by first-time OTP registration. No upstream relationships are
// copied or traversed. A member has exactly one immutable parent slot.
export function bindInvite(memberId, code, registeredAt) {
  const key = memberPrefix + memberId;
  if (!isInviteCode(code) || read(key) || code === inviteCode({ledgerAccount:memberId})) return false;
  write(key, {id:crypto.randomUUID(), memberId, code, registeredAt});
  return true;
}

export function inviteBindings() { return entries(memberPrefix); }

export function inviteMembers(code) {
  return entries(memberPrefix).filter(item => item.code === code);
}
