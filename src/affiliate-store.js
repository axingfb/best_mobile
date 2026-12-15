// One local journal is the source for both sides of a payment, its statement
// and its notification. Wallet and Inbox are projections of that same write.
export const affiliateKey = 'sbet:affiliate:v1';
let memory;
export function readAffiliate() {
  if (memory) return structuredClone(memory);
  try { return JSON.parse(localStorage.getItem(affiliateKey)); }
  catch { return null; }
}
export function saveAffiliate(db) {
  let store;
  try { store = globalThis.localStorage; } catch { /* Private browser session. */ }
  if (memory || !store) { memory = structuredClone(db); return; }
  // A failed write must not publish a new balance or receipt.
  store.setItem(affiliateKey, JSON.stringify(db));
}

export function ownerKey(state) {
  return state.ledgerAccount || state.scenario;
}
export function affiliateWallet(state) {
  const db = readAffiliate();
  const user = db && Object.values(db.users).find(item => item.key === ownerKey(state));
  if (!user?.approvedAt) return {postings:[]};
  const postings = db.postings.filter(entry => entry.owner === user.id && !entry.opening);
  return {approvedAt:user.previewApproval ? null : user.approvedAt, postings};
}
export function linkStatus(code) {
  const db = readAffiliate();
  if (!db) return;
  for (const user of Object.values(db.users)) {
    const link = user.links.find(item => item.code === code);
    if (link) return user.status === 'Approved' && link.enabled;
  }
}
