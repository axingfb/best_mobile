export const formatPesos = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', trailingZeroDisplay: 'stripIfInteger',
}).format;

export function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
