import {bindInvite} from './invite-identity.js';

// Local prototype only. Accounts survive a refresh and each OTP belongs to one phone and purpose.
export const returningPhone = '+639050000111';
export const demoCode = '111111';
export const passwordHint = 'Use at least 8 characters, including uppercase and lowercase letters and a number.';
const otpOnlyPhone = '+639050000222';
const resendDelay = 60_000;
const codeLifetime = 300_000;
const prefix = 'sbet:auth:v1:';
const fallback = {localStorage: new Map(), sessionStorage: new Map()};
const resetProofs = new Map();

const returningAccount = {
  phone: returningPhone, memberId: 'SB-0216', displayName: 'Axing', scenario: 'recent',
  credential: {
    salt: '42f595d8737f9bd5056c639351f56f9a',
    hash: '7169003ad71a05c470aae8b954d96971a80b705a99395ac139d5b3e94399e603',
  },
};
const previousSeedHash = 'f5f3b0a659dc4149d7e8dd5e252fc9b684fc227ca3dcc93b483cf1c94448f564';
const otpOnlyAccount = {
  phone: otpOnlyPhone, memberId: 'SB-0222', displayName: 'Player 0222', scenario: 'new-player',
};

function read(key, storage = 'localStorage') {
  if (fallback[storage].has(key)) return fallback[storage].get(key);
  try { return JSON.parse(globalThis[storage].getItem(prefix + key)); }
  catch { return null; }
}

function write(key, value, storage = 'localStorage') {
  try {
    if (value === null) globalThis[storage].removeItem(prefix + key);
    else globalThis[storage].setItem(prefix + key, JSON.stringify(value));
    fallback[storage].delete(key);
  } catch {
    fallback[storage].set(key, value);
  }
}

export function normalizePhone(input) {
  const number = String(input ?? '').trim().replace(/[\s()-]/g, '');
  const match = /^(?:\+?63|0)?(9\d{9})$/.exec(number);
  return match ? '+63' + match[1] : '';
}

export function maskPhone(input) {
  const phone = normalizePhone(input);
  return phone ? '+63 ' + phone.slice(3, 6) + ' •••• ' + phone.slice(-3) : '';
}

function accountRecord(phone) {
  const saved = read('account:' + phone);
  // Nickname edits can persist a copy of the original seed credential.
  if (phone === returningPhone && saved?.credential?.hash === previousSeedHash
      && saved.credential.salt === returningAccount.credential.salt) {
    const updated = {...saved, credential: returningAccount.credential};
    write('account:' + phone, updated);
    return updated;
  }
  if (saved) return saved;
  if (phone === returningPhone) return returningAccount;
  if (phone === otpOnlyPhone) return otpOnlyAccount;
  return null;
}

function publicAccount(record) {
  const {phone, memberId, displayName, scenario} = record;
  return {phone, memberId, displayName, scenario, hasPassword: Boolean(record.credential)};
}

export function getAccount(input) {
  const phone = normalizePhone(input);
  const record = phone && accountRecord(phone);
  return record ? publicAccount(record) : null;
}

export function setAccountNickname(input, nickname) {
  const phone = normalizePhone(input);
  const record = accountRecord(phone);
  const displayName = String(nickname ?? '').trim();
  if (!record) throw new Error('Log in to update your nickname.');
  if (!displayName) throw new Error('Enter a nickname.');
  const updated = {...record, displayName};
  write('account:' + phone, updated);
  return publicAccount(updated);
}

function createAccount(phone, {referralCode, registeredAt = Date.now()} = {}) {
  const memberId = 'SB-' + Number(phone.slice(3)).toString(36).toUpperCase();
  const invitation = referralCode?.trim().toUpperCase();
  if (invitation && !bindInvite(memberId, invitation, registeredAt)) {
    throw Object.assign(new Error('Check the referral code or leave it blank.'), {field:'referral'});
  }
  const record = {phone, memberId, displayName: 'Player ' + phone.slice(-4), scenario: 'new-player'};
  write('account:' + phone, record);
  return publicAccount(record);
}

function challengeKey(purpose, phone) {
  if (purpose !== 'login' && purpose !== 'reset') throw new Error('Choose a verification method.');
  return 'code:' + purpose + ':' + phone;
}

function publicChallenge(challenge) {
  const {id, phone, resendAt, expiresAt} = challenge;
  return {id, phone, resendAt, expiresAt};
}

export function getChallenge(purpose, input) {
  const phone = normalizePhone(input);
  const challenge = phone && read(challengeKey(purpose, phone));
  // Challenges saved by the old rotating-code prototype have no issuance ID.
  return challenge?.id ? publicChallenge(challenge) : null;
}

// These three fixtures reproduce an SMS failure, a rate limit, and a late delivery once per tab.
function deliveryFixture(purpose, phone) {
  const fixture = {
    '+639050000555': 'failed',
    '+639050000666': 'limited',
    '+639050000777': 'expired',
  }[phone];
  if (!fixture) return '';
  const key = 'delivery:' + purpose + ':' + phone;
  if (read(key, 'sessionStorage')) return '';
  write(key, true, 'sessionStorage');
  return fixture;
}

export function sendCode(purpose, input) {
  const phone = normalizePhone(input);
  if (!phone) throw new Error('Enter a valid mobile number.');
  const key = challengeKey(purpose, phone);
  const previous = getChallenge(purpose, phone);
  const now = Date.now();
  const rateMessage = 'Too many requests. Please try again shortly.';
  if (previous && now < previous.resendAt) throw new Error(rateMessage);
  const fixture = deliveryFixture(purpose, phone);
  if (fixture === 'failed') throw new Error('Couldn’t send the code. Try again.');
  if (fixture === 'limited') throw new Error(rateMessage);

  const issuedAt = fixture === 'expired' ? now - codeLifetime : now;
  const challenge = {
    id: crypto.randomUUID(), phone,
    resendAt: issuedAt + resendDelay, expiresAt: issuedAt + codeLifetime,
    memberId: purpose === 'reset' ? getAccount(phone)?.memberId : undefined,
  };
  write(key, challenge);
  if (purpose === 'reset') resetProofs.delete(phone);
  return publicChallenge(challenge);
}

export function verifyCode(purpose, input, code, challengeId, invitation) {
  const phone = normalizePhone(input);
  const key = challengeKey(purpose, phone);
  const challenge = read(key);
  if (!challenge?.id || Date.now() >= challenge.expiresAt) {
    throw new Error('Your code has expired. Request a new code.');
  }
  if (challenge.id !== challengeId) throw new Error('This request was replaced. Use the latest code request.');
  const account = getAccount(phone);
  if (code !== demoCode || (purpose === 'reset' && (!account || account.memberId !== challenge.memberId))) {
    throw new Error('Incorrect code. Check the number and try again.');
  }
  if (purpose === 'reset') {
    write(key, null);
    const proof = Object.freeze({phone});
    resetProofs.set(phone, proof);
    return {proof};
  }
  // Validate a new referral before consuming the OTP so a typo is recoverable.
  const signedIn = account || createAccount(phone, invitation);
  write(key, null);
  return {account:signedIn, isNew:!account};
}

export function passwordError(password) {
  if (password === demoCode) return '';
  const valid = typeof password === 'string' && password.length >= 8
    && /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password);
  return valid ? '' : passwordHint;
}

function hex(bytes) {
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

async function passwordHash(password, salt) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Open the preview on localhost or HTTPS to use passwords.');
  const bytes = Uint8Array.from(salt.match(/../g), value => parseInt(value, 16));
  const key = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: bytes, iterations: 120000}, key, 256);
  return hex(new Uint8Array(bits));
}

// Wallet credentials belong to the same local account as its cash ledger.
// A changed PIN always supersedes the fixture, including after a profile switch.
const walletKey = state => 'wallet:' + (state.ledgerAccount || state.scenario);
const walletFixture = state => state.demoProfile?.walletPasswordSet ?? ['affiliate-a', 'affiliate-b'].includes(state.scenario);
export function hasWalletPassword(state) {
  const record = read(walletKey(state));
  return record ? Boolean(record.hash) : walletFixture(state);
}

// Preview-only control for testing initial setup. Never discard a PIN the
// user chose in Account > Security.
export function clearWalletPassword(state) {
  if (!walletFixture(state) || read(walletKey(state))?.hash) return false;
  write(walletKey(state), {unset:true});
  state.passwordsSet.wallet = false;
  return true;
}

export async function setWalletPassword(state, value) {
  if (!/^\d{6}$/.test(value)) throw new Error('Enter exactly 6 digits.');
  const key = walletKey(state);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await passwordHash(value, salt);
  if (key !== walletKey(state)) throw new Error('Account changed. Try again.');
  write(key, {salt, hash});
}

export async function verifyWalletPassword(state, value) {
  if (!/^\d{6}$/.test(value)) throw new Error('Enter exactly 6 digits.');
  const key = walletKey(state);
  const credential = read(key);
  const matches = credential ? credential.hash && await passwordHash(value, credential.salt) === credential.hash
    : walletFixture(state) && value === '123456';
  if (!matches || key !== walletKey(state) || credential?.hash !== read(key)?.hash) {
    throw new Error('Incorrect wallet password. Try again.');
  }
}

export async function loginWithPassword(input, password) {
  const phone = normalizePhone(input);
  const account = phone && accountRecord(phone);
  if (account && password === demoCode) return publicAccount(account);
  const credential = account?.credential;
  if (credential && await passwordHash(password, credential.salt) === credential.hash) {
    const latest = accountRecord(phone);
    if (latest?.credential?.hash === credential.hash) return publicAccount(latest);
  }
  throw new Error('Incorrect account or password.');
}

async function savePassword(input, password, assertAuthorized) {
  const phone = normalizePhone(input);
  const issue = passwordError(password);
  if (issue) throw new Error(issue);
  if (!phone || !accountRecord(phone)) throw new Error('Verify your mobile number first.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await passwordHash(password, salt);
  assertAuthorized?.();
  const record = {...accountRecord(phone), credential: {salt, hash}};
  write('account:' + phone, record);
  return publicAccount(record);
}

export function setAccountPassword(phone, password) {
  return savePassword(phone, password);
}

export async function resetPassword(proof, password) {
  const checkProof = () => {
    if (!proof || resetProofs.get(proof.phone) !== proof) throw new Error('Verify your mobile number again.');
  };
  checkProof();
  const account = await savePassword(proof.phone, password, checkProof);
  resetProofs.delete(proof.phone);
  return account;
}
