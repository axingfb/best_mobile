// Transactions and wagering tasks refer to the same credited order.
export function transferOrderId(id) {
  return id.replace(/^SB-(\w{4})$/, 'SB-0000$1');
}

export function bonusOrderId(key) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return 'SB-E' + (hash & 0xfffffff).toString(16).toUpperCase().padStart(7, '0');
}
