import {escapeText as esc} from './html.js';
import {inviteCode} from './invite-identity.js';
import {showToast} from './toast.js';
import {showBrandLoading} from './loading.js';

export function inviteLink(state, code = inviteCode(state)) {
  // Keep the deployment subpath, never the sender's account or preview flags.
  const url = new URL(location.href);
  url.pathname = url.pathname.replace(/\/index\.html$/, '/');
  url.search = url.hash = '';
  url.searchParams.set('ref', code);
  return url.href;
}

function copyField(type, label, value, icon) {
  return `<button class="invite-field" data-action="invite-copy" data-value="${type}" aria-label="Copy ${label}" aria-description="${esc(value)}">
    <span><small>${label}</small><strong>${esc(value)}</strong></span>
    <span class="invite-copy-icon">${icon('copy', 18)}${icon('check', 19)}</span>
  </button>`;
}

export function shareFields({state, icon}, affiliate = false) {
  return `<div class="invite-share ac-pane">
    ${copyField('link', affiliate ? 'Affiliate Link' : 'Referral Link', inviteLink(state), icon)}
    ${copyField('code', affiliate ? 'Affiliate Code' : 'Referral Code', inviteCode(state), icon)}
    ${affiliate ? '' : `<div class="invite-actions">
      <button class="ac-secondary" data-action="open" data-value="invite-qr">${icon('qr-code', 20)}QR Code</button>
      <button class="ac-primary" data-action="invite-share">Share</button></div>`}
  </div>`;
}

const copiedTimers = new WeakMap();
export function copyInvite(button, type, state, code = inviteCode(state)) {
  const text = type === 'link' ? inviteLink(state,code) : code;
  return copyValue(button,text,type === 'link' ? 'Link copied.' : 'Code copied.');
}
export async function copyValue(button, text, message) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.className = 'sr-only';
    button.after(field);
    field.select();
    let ok = false;
    try { ok = document.execCommand('copy'); }
    catch { /* Clipboard access is unavailable. */ }
    finally { field.remove(); previous?.focus({preventScroll:true}); }
    if (!ok) { showToast('Couldn’t copy. Try again.', {type:'error'}); return; }
  }
  clearTimeout(copiedTimers.get(button));
  button.classList.add('copied');
  copiedTimers.set(button, setTimeout(() => button.classList.remove('copied'), 1800));
  showToast(message);
}

export async function shareInvite(ctx, button, code) {
  const url = inviteLink(ctx.state,code);
  if (navigator.share) {
    try {
      await navigator.share({title:'S Bet', text:'Join me on S Bet', url});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  if (button.isConnected) ctx.open('invite-share',{code});
}

export function sharePanel({state, icon, params}) {
  const link = inviteLink(state,params?.code);
  const url = encodeURIComponent(link);
  const channels = [
    ['Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + url],
    ['Telegram', 'https://t.me/share/url?url=' + url + '&text=Join%20me%20on%20S%20Bet'],
    ['WhatsApp', 'https://wa.me/?text=Join%20me%20on%20S%20Bet%20' + url],
  ];
  return `<div class="ac-pane">
    <div class="ac-rows">${channels.map(([label, href]) =>
      `<a class="ac-row" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
        <strong class="ac-row-main">${label}</strong>${icon('external', 17)}</a>`).join('')}</div>
    ${copyField('link', 'Referral Link', link, icon)}
  </div>`;
}

// Encode the complete URL offline. Integer modules and a four-module quiet
// zone keep both the displayed image and the downloaded PNG scannable.
function qrPng(state, qrcode, code) {
  const qr = qrcode(0, 'M');
  qr.addData(inviteLink(state,code));
  qr.make();
  const count = qr.getModuleCount();
  const scale = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (count + 8) * scale;
  const paint = canvas.getContext('2d');
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.fillStyle = '#0f141c';
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.isDark(y, x)) paint.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

export async function mountInviteQr(root, ctx) {
  const slot = root.querySelector('.invite-qr');
  const code = ctx.params?.code || inviteCode(ctx.state);
  showBrandLoading(slot, 'Preparing QR code');
  let png;
  try {
    const {qrcode} = await import('./vendor/qrcode.js');
    if (!slot.isConnected) return;
    png = qrPng(ctx.state, qrcode, code);
  } catch {
    slot.innerHTML = `<p role="alert">QR code unavailable. Copy your link instead.</p>
      ${copyField('link', 'Referral Link', inviteLink(ctx.state,code), ctx.icon)}`;
    return;
  }
  slot.innerHTML = `
    <img src="assets/art/best.svg" alt="BeSt" width="80" height="58">
    <img class="invite-code-image" src="${png}" alt="Scan to join with referral code ${esc(code)}" width="232" height="232">
    ${copyField('code', 'Referral Code', code, ctx.icon)}
    <a class="ac-primary" href="${png}" download="S-Bet-${esc(code)}.png">Save QR Code</a>`;
}
