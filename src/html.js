export const formatPesos = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', trailingZeroDisplay: 'stripIfInteger',
}).format;

export const formatPesoAmount = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format;

export function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
