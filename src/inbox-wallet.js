import {transactions, transactionParams} from './transactions.js';
import {dayMs} from './transaction-calendar.js';

const pesos = new Intl.NumberFormat('en-PH', {minimumFractionDigits:2, maximumFractionDigits:2});

function walletNotice(record) {
  const amount = 'PHP ' + pesos.format(Math.abs(record.amount));
  const channel = record.label;
  if (record.tab === 'Other') {
    if (record.amount < 0) return ['Manual debit',
      `We deducted ${amount} to reverse a duplicate credit. The original credit is still in your wallet.`];
    return ['Manual credit',
      `Our team added ${amount} to cover a missing promotion bonus. A ${record.multiplier}× wagering requirement applies.`];
  }
  if (record.tab === 'Deposits') {
    if (record.kind) return [`${channel} deposit complete`,
      `We received ${amount} from ${channel} and added it to your wallet.`];
    return ['Deposit received', `Your ${amount} deposit via ${channel} is now available in your wallet.`];
  }
  switch (record.status) {
    case 'Completed':
      if (record.kind) return [`Withdrawal sent to ${channel}`,
        `${channel} confirmed that your withdrawal of ${amount} arrived in your account.`];
      return ['Withdrawal complete', `Your ${amount} withdrawal has reached your ${channel} account.`];
    case 'Failed':
      return ['Withdrawal failed',
        `${channel} was offline when we tried to send ${amount}. We returned the full amount to your wallet.`];
    case 'Rejected':
      return ['Withdrawal rejected',
        `We couldn’t approve your ${amount} withdrawal because the name on your ${channel} account didn’t match your verified name. The funds are back in your wallet.`];
    case 'Refunded':
      return ['Withdrawal refunded',
        `${channel} returned ${amount} because the receiving account had reached its limit. We credited the refund to your wallet.`];
  }
}

export function walletMessages(state, now, seedAt = state.inboxSeedAt) {
  const messages = [];
  for (const record of transactions(state, seedAt)) {
    const at = record.completedAt ?? record.at;
    if (!record.notify || at > now) continue;
    const [title, body] = walletNotice(record);
    messages.push({
      id:'wallet:' + record.id, category:'Wallet', at, title, body, read:at < seedAt - dayMs,
      action:{label:'View Transaction', page:'records', params:transactionParams(record.id)},
    });
  }
  return messages;
}
