import {backButton} from './back-button.js';
import {icon} from './frame.js';
import {escapeText} from './html.js';
import {showBrandLoading} from './loading.js';
import {showToast} from './toast.js';
import {isInviteCode} from './invite-identity.js';
import {
  normalizePhone, getAccount, getChallenge, sendCode, verifyCode,
  loginWithPassword, passwordError, passwordHint, setAccountPassword, resetPassword,
} from './auth-model.js';

function field(name, label, input, {hint = '', after = ''} = {}) {
  return `<div class="auth-field">
    <label for="auth-${name}">${label}</label>
    ${input}
    <div class="auth-field-foot">
      <span class="auth-feedback" id="auth-${name}-feedback" aria-live="polite" data-hint="${escapeText(hint)}">${hint}</span>
      ${after}
    </div>
  </div>`;
}

function phoneField(value, withCode = false) {
  return field('phone', 'Mobile number', `<div class="auth-control auth-mobile">
    <span aria-hidden="true">+63</span>
    <input id="auth-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national"
      aria-label="Mobile number" aria-describedby="auth-country auth-phone-feedback" placeholder="9XX XXX XXXX" value="${escapeText(value)}">
    ${withCode ? '<button type="button" class="auth-link auth-send" data-auth="send" disabled>Send</button>' : ''}
    <span class="sr-only" id="auth-country">Country code +63</span>
  </div>`);
}

function passwordField(name, label, options = {}) {
  return field(name, label, `<div class="auth-control">
    <input id="auth-${name}" name="${name}" type="password" autocomplete="${options.current ? 'current-password' : 'new-password'}"
      aria-describedby="auth-${name}-feedback" autocapitalize="none" spellcheck="false">
    <button type="button" class="auth-eye" data-eye="${name}" aria-label="Show ${label.toLowerCase()}" aria-pressed="false">${icon('eye', 19)}</button>
  </div>`, options);
}

function codeField() {
  return field('code', 'Verification code', `<div class="auth-control">
    <input id="auth-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code"
      placeholder="6-digit code" maxlength="6" pattern="[0-9]{6}" aria-describedby="auth-code-feedback">
  </div>`);
}

function referralField(value, linked) {
  if (linked) return `<div class="auth-linked-code" id="auth-invitation">
    <span>Referral code</span><strong>${escapeText(value)}${icon('check', 17)}</strong>
  </div>`;
  return `<div id="auth-invitation">${field('referral', 'Referral code (optional)', `<div class="auth-control">
    <input id="auth-referral" name="referral" type="text" autocomplete="off" autocapitalize="characters"
      spellcheck="false" aria-describedby="auth-referral-feedback" value="${escapeText(value)}">
  </div>`)}</div>`;
}

function tabs(active) {
  const tab = (id, label) => `<button type="button" role="tab" data-tab="${id}" id="auth-tab-${id}"
    aria-selected="${id === active}" aria-controls="auth-panel" tabindex="${id === active ? 0 : -1}">${label}</button>`;
  return `<div class="auth-tabs" role="tablist" aria-label="Login method">${tab('otp', 'SMS OTP')}${tab('password', 'Password')}</div>`;
}

export function mountAuth(root, {onClose, onAuthenticated, onComplete, onPasswordReset, onStep = () => {}, referralCode, now = Date.now}) {
  const listeners = new AbortController();
  const phones = {login: '', reset: ''};
  let referral = referralCode?.trim().toUpperCase() || '';
  const linked = !!referral && isInviteCode(referral);
  let screen = 'login';
  let tab = 'otp';
  let proof = null;
  let newAccount = null;
  let timer;
  let revision = 0;
  let busy = false;
  const find = selector => root.querySelector(selector);
  root.innerHTML = `<div class="backdrop" aria-hidden="true" data-auth="close"></div>
    <section class="sheet centered auth-sheet" role="dialog" aria-modal="true" aria-labelledby="auth-title" tabindex="-1">
      <div class="auth-head">${backButton(icon, {action:'auth-back', label:'Back'})}<h2 id="auth-title"></h2>
        <button type="button" class="icon-button" data-auth="close" aria-label="Close">${icon('x', 21)}</button>
      </div>
      <div class="sheet-body auth-body"></div>
    </section>`;
  const body = find('.auth-body');
  const heading = find('#auth-title');
  const backControl = find('[data-action=auth-back]');
  const purpose = () => screen.startsWith('reset-') ? 'reset' : 'login';
  const phone = () => normalizePhone(phones[purpose()]);

  function setFeedback(name, message = '') {
    const input = find('#auth-' + name);
    const feedback = find('#auth-' + name + '-feedback');
    if (!input || !feedback) return;
    input.setAttribute('aria-invalid', String(!!message));
    feedback.textContent = message || feedback.dataset.hint;
    feedback.classList.toggle('has-error', !!message);
  }

  function updateControls() {
    const form = find('#auth-panel');
    if (listeners.signal.aborted || !form || busy) return;
    const submit = form.querySelector('[type=submit]');
    const code = form.elements.code;
    if (code) {
      const number = phone();
      const invitation = find('#auth-invitation');
      if (invitation) invitation.hidden = number ? !!getAccount(number) : !referralCode;
      const challenge = getChallenge(purpose(), number);
      const id = challenge?.id || '';
      // A draft is valid only for the delivery that was current when the digits were entered.
      if (code.dataset.challengeId !== id) {
        code.dataset.challengeId = id;
        code.value = '';
      }
      const seconds = Math.max(0, Math.ceil(((challenge?.resendAt || 0) - Date.now()) / 1000));
      const sendButton = find('[data-auth=send]');
      sendButton.disabled = !number || seconds > 0;
      const label = seconds ? String(seconds) : 'Send';
      if (sendButton.textContent !== label) sendButton.textContent = label;
      submit.disabled = !id || code.value.length !== 6;
    } else if (screen === 'login') {
      submit.disabled = !phone() || !form.elements.password.value;
    } else {
      submit.disabled = !form.elements.password.value || !form.elements.confirm.value;
    }
  }

  function render(focusSelector) {
    revision++;
    busy = false;
    clearInterval(timer);
    const login = screen === 'login';
    const resetting = purpose() === 'reset';
    const title = resetting ? 'Reset password' : login ? 'Log in' : 'Set password';
    let content, primary, secondary = '';
    if ((login && tab === 'otp') || screen === 'reset-phone') {
      content = phoneField(phones[purpose()], true) + codeField();
      if (resetting) content += '<p class="auth-note">If this number is linked to an account, we’ll send a verification code.</p>';
      else content += referralField(referral, linked);
      primary = resetting ? 'Verify code' : 'Verify &amp; log in';
    } else if (login) {
      content = phoneField(phones.login) + passwordField('password', 'Password', {current: true,
        after: '<button type="button" class="auth-link auth-inline-link" data-auth="forgot">Forgot password?</button>'});
      primary = 'Log in';
    } else {
      content = passwordField('password', resetting ? 'New password' : 'Password', {hint: passwordHint})
        + passwordField('confirm', resetting ? 'Confirm new password' : 'Confirm password');
      primary = resetting ? 'Update password' : 'Set password';
      if (!resetting) secondary = '<button type="button" class="auth-link auth-secondary" data-auth="skip">Skip for now</button>';
    }
    backControl.hidden = !resetting;
    heading.textContent = title;
    body.innerHTML = `${login ? tabs(tab) : ''}
      <form id="auth-panel" novalidate ${login ? `role="tabpanel" aria-labelledby="auth-tab-${tab}"` : ''}>
        <div class="auth-fields">${content}</div>
        <div class="auth-actions"><button class="auth-primary" type="submit">${primary}</button>${secondary}</div>
      </form>`;
    body.scrollTop = 0;
    updateControls();
    if (find('#auth-code')) timer = setInterval(updateControls, 500);
    if (focusSelector) find(focusSelector)?.focus({preventScroll:true});
  }

  function resetStep(next, intent) {
    screen = next;
    render('[role=dialog]');
    onStep(next, intent);
  }

  function returnToPassword(intent) {
    const wasResetting = purpose() === 'reset';
    tab = 'password';
    screen = 'login';
    proof = null;
    render('#auth-tab-password');
    if (intent && wasResetting) onStep('password-login', intent);
  }

  function close() {
    if (purpose() === 'reset') returnToPassword('exit');
    else if (screen === 'setup') onComplete();
    else onClose();
  }

  function back() {
    if (screen === 'reset-password') resetStep('reset-phone', 'back');
    else if (screen === 'reset-phone') returnToPassword('back');
    else close();
  }

  function restoreStep(next) {
    if (screen === next || (screen === 'login' && tab === 'password' && next === 'password-login')) return;
    if (next?.startsWith('reset-')) {
      screen = next === 'reset-password' && proof ? 'reset-password' : 'reset-phone';
      if (!phones.reset) phones.reset = phones.login;
      render('[role=dialog]');
    } else returnToPassword();
  }

  function selectTab(next, focus = true) {
    if (busy || next === tab) return;
    tab = next;
    render(focus ? '#auth-tab-' + next : undefined);
  }

  // Changing views invalidates the delayed request, including dismissing the dialog.
  async function request(button, label, fieldName, operation, succeed) {
    if (busy) return;
    busy = true;
    const started = revision;
    const original = button.textContent;
    const form = find('form');
    setFeedback(fieldName);
    form.setAttribute('aria-busy', 'true');
    root.querySelectorAll('form button,[role=tab]').forEach(item => {item.disabled = true;});
    form.querySelectorAll('input').forEach(input => {input.readOnly = true;});
    if (label) {
      button.classList.add('is-loading');
      showBrandLoading(button, label);
    }
    try {
      await new Promise(resolve => setTimeout(resolve, 760));
      if (started !== revision) return;
      const result = await operation();
      if (started === revision) succeed(result);
    } catch (error) {
      if (started === revision) {
        setFeedback(error.field || fieldName, error.message);
        if (error.field) find('#auth-' + error.field)?.focus();
      }
    } finally {
      if (started === revision) {
        busy = false;
        form.removeAttribute('aria-busy');
        button.classList.remove('is-loading');
        button.textContent = original;
        root.querySelectorAll('form button,[role=tab]').forEach(item => {item.disabled = false;});
        form.querySelectorAll('input').forEach(input => {input.readOnly = false;});
        updateControls();
      }
    }
  }

  function send(button) {
    const number = phone();
    if (!number) return;
    const flow = purpose();
    request(button, null, 'phone', () => sendCode(flow, number), () => {
      if (flow === 'reset') proof = null;
      setFeedback('code');
      showToast('Verification code sent.');
      queueMicrotask(() => find('#auth-code')?.focus({preventScroll:true}));
    });
  }

  function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.target;
    const button = form.querySelector('[type=submit]');
    if (button.disabled) return;
    const number = phone();
    if (form.elements.code) {
      const flow = purpose();
      const code = form.elements.code.value;
      const id = form.elements.code.dataset.challengeId;
      const invite = flow === 'login' && !find('#auth-invitation').hidden ? referral : '';
      request(button, 'Verifying code', 'code', () => verifyCode(flow, number, code, id, {referralCode:invite, registeredAt:now()}), result => {
        if (flow === 'reset') {
          proof = result.proof;
          resetStep('reset-password', 'push');
        } else {
          onAuthenticated(result.account);
          if (!result.isNew) { onComplete(); return; }
          newAccount = result.account;
          screen = 'setup';
          render('[role=dialog]');
        }
      });
      return;
    }
    const password = form.elements.password.value;
    if (screen === 'login') {
      request(button, 'Logging in', 'password', () => loginWithPassword(number, password), account => {
        onAuthenticated(account);
        onComplete();
      });
      return;
    }
    const passwordMessage = passwordError(password);
    const confirmMessage = password !== form.elements.confirm.value ? 'Passwords don’t match.' : '';
    setFeedback('password', passwordMessage);
    setFeedback('confirm', confirmMessage);
    if (passwordMessage || confirmMessage) return;
    if (screen === 'setup') {
      request(button, 'Saving password', 'password', () => setAccountPassword(newAccount.phone, password), account => {
        onAuthenticated(account);
        onComplete();
      });
    } else {
      request(button, 'Updating password', 'password', () => resetPassword(proof, password), account => {
        onPasswordReset?.(account);
        phones.login = account.phone.slice(3);
        returnToPassword('exit');
        showToast('Password updated. Log in with your new password.');
      });
    }
  }

  const options = {signal: listeners.signal};
  root.addEventListener('submit', submit, options);
  root.addEventListener('input', ({target}) => {
    if (!target.matches('input')) return;
    if (target.name === 'phone') {
      // The prefix is displayed separately; pasted international and local numbers share one draft.
      const canonical = normalizePhone(target.value);
      const changed = canonical ? canonical !== phone() : target.value !== phones[purpose()];
      if (canonical) target.value = canonical.slice(3);
      phones[purpose()] = target.value;
      if (changed) {
        if (purpose() === 'reset') proof = null;
        if (target.form.elements.code) {
          target.form.elements.code.value = '';
          setFeedback('code');
        }
      }
      if (screen === 'login' && tab === 'password') setFeedback('password');
    }
    if (target.name === 'code') {
      target.value = target.value.replace(/\D/g, '').slice(0, 6);
    }
    if (target.name === 'referral') referral = target.value;
    setFeedback(target.name);
    updateControls();
  }, options);
  root.addEventListener('paste', event => {
    if (event.target.id !== 'auth-code' || !event.clipboardData || busy) return;
    const digits = event.clipboardData.getData('text').replace(/\D/g, '');
    if (digits.length !== 6) return;
    event.preventDefault();
    event.target.value = digits;
    event.target.dispatchEvent(new Event('input', {bubbles:true}));
  }, options);
  root.addEventListener('click', event => {
    const button = event.target.closest('button,[data-auth]');
    if (!button) return;
    if (button.dataset.action === 'auth-back') {
      event.stopPropagation(); back(); return;
    }
    if (button.dataset.auth === 'close') { close(); return; }
    if (button.disabled || busy) return;
    if (button.dataset.tab) { selectTab(button.dataset.tab); return; }
    if (button.dataset.eye) {
      const input = find('#auth-' + button.dataset.eye);
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(visible));
      const label = input.labels[0].textContent.toLowerCase();
      button.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} ${label}`);
      button.innerHTML = icon(visible ? 'eye-off' : 'eye', 19);
      return;
    }
    switch (button.dataset.auth) {
      case 'forgot':
        phones.reset = phones.login;
        proof = null;
        resetStep('reset-phone', 'push');
        break;
      case 'send': send(button); break;
      case 'skip': onComplete(); break;
    }
  }, options);
  root.addEventListener('keydown', event => {
    if (!event.target.matches('[role=tab]') || busy) return;
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'otp' : event.key === 'End' ? 'password' : tab === 'otp' ? 'password' : 'otp';
    selectTab(next);
  }, options);
  render();
  return {close, back, restoreStep, destroy() {
    revision++;
    listeners.abort();
    clearInterval(timer);
  }};
}
