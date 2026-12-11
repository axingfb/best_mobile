import {showToast} from './toast.js';
import {escapeText as esc} from './html.js';
import {demoCode, passwordError, passwordHint, setAccountNickname, setAccountPassword} from './auth-model.js';

const passwordNames = {login:'Login Password', wallet:'Wallet Password'};
const securityCodes = {login:demoCode, wallet:'123456'};

function action(name, label, attrs = '') {
  return `<button type="button" data-setting="${name}" ${attrs}>${label}</button>`;
}

function field(name, label, attributes) {
  return `<label class="settings-field">${label}<input name="${name}" ${attributes} aria-describedby="${name}-error"></label>
    <small class="ac-validation" id="${name}-error" role="alert" hidden></small>`;
}

export function mountAccountSettings(root, ctx) {
  const {state} = ctx;
  const page = root.closest('.personal-page');
  const heading = page.querySelector('h1');
  const back = page.querySelector('.sbet-back');
  const tabs = ['Profile', 'Security'];
  root.innerHTML = `<div class="wallet-modes" role="group" aria-label="Account sections">${tabs.map(t =>
    action('tab', t, `class="wallet-mode" data-tab="${t}"`)).join('')}</div>
    <div class="settings-content"></div><div class="settings-status" role="status"></div>`;
  const bar = root.firstElementChild;
  const content = root.querySelector('.settings-content');
  const status = root.querySelector('[role=status]');
  let tab = 'Profile', kind = '', stage = '', deadline = 0, timer, feedbackTimer, passwordSaved = false;
  function feedback(message) {
    clearTimeout(feedbackTimer);
    status.textContent = message;
    if (message) feedbackTimer = setTimeout(() => { status.textContent = ''; }, 2200);
  }
  function row(label, value, control = '') {
    return `<div class="settings-row"><div><small>${label}</small>${value ? `<strong>${esc(value)}</strong>` : ''}</div>${control}</div>`;
  }
  function showTab(next) {
    clearInterval(timer);
    tab = next;
    kind = stage = '';
    deadline = 0;
    feedback('');
    heading.textContent = 'Account';
    back.setAttribute('aria-label', 'Back');
    bar.hidden = false;
    for (const button of bar.children) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    if (tab === 'Profile') {
      content.innerHTML = `<div class="settings-profile">
        <form><div class="settings-nickname">${field('nickname','Nickname', `value="${esc(state.displayName)}" autocomplete="nickname"`)}
        <button class="settings-text-action settings-profile-action" disabled>Save</button></div></form>
        ${row('Member ID', state.memberId, action('copy', 'Copy', 'class="settings-text-action settings-profile-action" aria-label="Copy Member ID"'))}
        ${row('Phone Number', state.maskedPhone)}</div>`;
    } else {
      const level = state.kycLevel;
      const kyc = level === 'Basic' || level === 'Rejected'
        ? action('kyc', level === 'Basic' ? 'Verify' : 'Retry', 'class="settings-text-action"')
        : `<span>${esc(level)}</span>`;
      content.innerHTML = Object.entries(passwordNames).map(([id, name]) => row(name, '',
        action('password', state.passwordsSet[id] ? 'Change' : 'Set up', `class="settings-text-action" data-kind="${id}"`))).join('') + row('KYC', '', kyc);
    }
  }
  function showFlow() {
    feedback('');
    bar.hidden = true;
    back.setAttribute('aria-label', 'Back to Security');
    heading.textContent = (state.passwordsSet[kind] ? 'Change ' : 'Set Up ') + passwordNames[kind];
    if (stage === 'otp') {
      content.innerHTML = row('Phone Number', state.maskedPhone) + (deadline ?
        `<form>${field('code','Verification code','inputmode="numeric" autocomplete="one-time-code" maxlength="6"')}
        <button class="ac-primary">Verify</button>${action('send','Resend code')}</form>` : action('send','Send code','class="ac-primary"'));
      if (deadline) {
        const resend = content.querySelector('[data-setting=send]');
        const tick = () => {
          const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
          if (!seconds || !resend.isConnected) clearInterval(timer);
          resend.disabled = seconds > 0;
          resend.textContent = seconds ? `Resend in ${seconds}s` : 'Resend code';
        };
        tick();
        timer = setInterval(tick, 250);
      }
    } else {
      const attrs = 'type="password" autocomplete="new-password"' + (kind === 'wallet' ? ' inputmode="numeric"' : '');
      content.innerHTML = `<form>${field('password','New password',attrs)}<small class="password-hint">${kind === 'wallet' ? 'Use 6 digits.' : passwordHint}</small>
        ${field('confirm','Confirm password',attrs)}<button class="ac-primary">Save</button></form>`;
    }
    content.querySelector('input,button')?.focus({preventScroll:true});
  }
  function showStep(step) {
    if (step) {
      kind = step;
      stage = 'otp';
      showFlow();
      return;
    }
    showTab('Security');
    if (passwordSaved) feedback('Password saved.');
    passwordSaved = false;
    bar.lastElementChild.focus();
  }
  page.addEventListener('personalstep', event => showStep(event.detail));
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-setting]');
    if (!button) return;
    switch (button.dataset.setting) {
      case 'tab':
        if (tab !== button.dataset.tab) {
          ctx.updatePageParams({accountTab:button.dataset.tab}, {render:false});
          showTab(button.dataset.tab);
        }
        break;
      case 'kyc': state.kycLevel = 'Under Review'; showTab('Security'); break;
      case 'copy':
        try { await navigator.clipboard.writeText(state.memberId); if (button.isConnected) showToast('Member ID copied.'); }
        catch { if (button.isConnected) showToast('Couldn’t copy. Try again.', {type:'error'}); }
        break;
      case 'password': ctx.openPersonalStep(button.dataset.kind); break;
      case 'send': deadline = Date.now() + 30000; clearInterval(timer); showFlow(); break;
    }
  });
  root.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    const error = (name, message) => {
      const text = form.querySelector('#' + name + '-error');
      text.hidden = false;
      text.textContent = message;
      form.elements[name].setAttribute('aria-invalid','true');
      form.elements[name].focus();
    };
    if (form.elements.nickname) {
      const value = form.elements.nickname.value.trim();
      if (!value) {
        error('nickname','Enter a nickname.');
        showToast('Enter a nickname.', {type:'error'});
        return;
      }
      if (state.accountPhone) setAccountNickname(state.accountPhone, value);
      state.displayName = value;
      form.elements.nickname.value = value;
      form.querySelector('button').disabled = true;
      showToast('Nickname updated.');
    } else if (stage === 'otp') {
      if (form.elements.code.value !== securityCodes[kind]) return error('code','Incorrect code. Try again.');
      clearInterval(timer);
      stage = 'password';
      showFlow();
    } else if (stage === 'password') {
      const value = form.elements.password.value;
      if (kind === 'wallet' && !/^\d{6}$/.test(value)) return error('password','Enter exactly 6 digits.');
      if (kind === 'login' && passwordError(value)) return error('password',passwordError(value));
      if (form.elements.confirm.value !== value) return error('confirm','Passwords don’t match.');
      if (kind === 'login' && state.accountPhone) {
        const save = form.querySelector('.ac-primary');
        if (save.disabled) return;
        save.disabled = true;
        try { await setAccountPassword(state.accountPhone, value); }
        catch (failure) {
          if (form.isConnected) { save.disabled = false; error('password', failure.message); }
          return;
        }
        if (!form.isConnected) return;
      }
      state.passwordsSet[kind] = true;
      passwordSaved = true;
      ctx.back();
    }
  });
  root.addEventListener('input', ({target}) => {
    if (target.name === 'nickname') target.form.querySelector('button').disabled = target.value === state.displayName;
    const message = content.querySelector('#' + target.name + '-error');
    if (message) { message.hidden = true; target.removeAttribute('aria-invalid'); }
  });
  showTab(ctx.pageParams.accountTab || 'Profile');
  if (ctx.personalStep) showStep(ctx.personalStep);
}
