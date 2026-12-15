import {escapeText as esc} from './html.js';
import {showBrandLoading} from './loading.js';
import {showToast} from './toast.js';
import {setVerification} from './reward-ledger.js';
import {documents, hasVerificationChanges, photosReady, releasePhotos, validateDetails} from './kyc-model.js';

const statuses = {
  basic:['Verify Now', ''], review:['Under Review', 'clock'],
  approved:['Approved', 'shieldcheck'], rejected:['Resubmit Required', 'kyc-alert'],
};

export function securityKycRow({state, icon}) {
  const {review} = state.kyc;
  const [label, symbol] = statuses[review];
  const clickable = review !== 'review' && (review !== 'approved' || !!state.kyc.submission);
  const tag = clickable ? 'button' : 'div';
  return `<${tag} class="settings-row kyc-row" data-review="${review}" ${clickable ? 'type="button" data-setting="kyc"' : ''}>
    <span>KYC<small>${review === 'approved' ? 'Fully Verified' : 'Basic'}</small></span>
    <span class="kyc-state">${symbol ? icon(symbol,18) : ''}${label}${clickable ? icon('chevron-right',17) : ''}</span>
  </${tag}>`;
}

function displayValue(key, value) {
  return key === 'birth' && value ? new Date(value).toLocaleDateString('en-US', {
    timeZone:'UTC', month:'long', day:'numeric', year:'numeric',
  }) : value;
}

export function mountApprovedKyc(container, ctx) {
  const data = ctx.state.kyc.submission;
  const view = document.createElement('div');
  view.className = 'kyc-scroll kyc-approved';
  const row = (label, key) => `<div><dt>${label}</dt><dd>${esc(displayValue(key, data[key]) || '—')}</dd></div>`;
  view.innerHTML = `<div class="kyc-body">
    <section class="kyc-group">
      <div class="kyc-doc-heading"><h2>Identity Documents</h2>
        <span>${ctx.icon('shieldcheck',18)}Approved</span></div>
      <dl>${row('ID Type','type')}</dl>
      <div class="kyc-previews">${documents(data.type).map(([key,label]) =>
        `<button type="button" data-preview="${key}" aria-label="Preview ${label}" aria-haspopup="dialog">
          <img src="${esc(data.photos[key])}" alt=""><span>${label}</span></button>`).join('')}</div>
    </section>
    <section class="kyc-group"><h2>Personal Details</h2>
      <dl>${row('First Name','first')}${row('Middle Name','middle')}${row('Last Name','last')}
        ${row('Gender','gender')}${row('Date of Birth','birth')}${row('Nationality','nationality')}
        ${row('Place of Birth','birthplace')}</dl>
    </section>
    <section class="kyc-group"><h2>Address</h2>
      <dl class="kyc-addresses">${row('Permanent Address','permanent')}${row('Current Address',data.same ? 'permanent' : 'current')}</dl>
    </section>
  </div>`;
  view.addEventListener('click', event => {
    const button = event.target.closest('[data-preview]');
    if (button) ctx.open('kyc-picker', {photo:button.dataset.preview});
  });
  container.append(view);
  return () => view.remove();
}

function selection(icon, key, label, value, placeholder) {
  const text = displayValue(key, value);
  return `<div class="kyc-field" data-field="${key}"><label for="kyc-${key}">${label}</label>
    <button type="button" id="kyc-${key}" class="kyc-control" data-select="${key}" aria-haspopup="dialog"
      aria-describedby="kyc-${key}-error" data-filled="${!!text}"><span>${esc(text || placeholder)}</span>${icon(key === 'birth' ? 'calendar' : 'chevron-down',19)}</button>
    ${errorLine(key)}</div>`;
}

function errorLine(key) {
  return `<small class="kyc-error" id="kyc-${key}-error" role="alert" hidden></small>`;
}

function details(data, icon) {
  const input = (key, label, multi = false) => {
    const attrs = `id="kyc-${key}" name="${key}" class="kyc-control" aria-describedby="kyc-${key}-error"
      placeholder="Enter your ${label.toLowerCase()}" ${key === 'middle' ? '' : 'required'}`;
    return `<div class="kyc-field" data-field="${key}"><label for="kyc-${key}">${label}${key === 'middle' ? ' <span>(Optional)</span>' : ''}</label>
      ${multi ? `<textarea rows="3" ${attrs}>${esc(data[key])}</textarea>` : `<input ${attrs} value="${esc(data[key])}">`}${errorLine(key)}</div>`;
  };
  return `<section class="kyc-group"><h3>Personal Details</h3>
    ${input('first','First Name')}${input('middle','Middle Name')}${input('last','Last Name')}
    <fieldset class="kyc-field ac-fieldset" data-field="gender" aria-describedby="kyc-gender-error">
      <legend>Gender</legend><div class="ac-two">${['Male','Female'].map(value => `<label class="kyc-control">
        <input type="radio" name="gender" value="${value}" required ${data.gender === value ? 'checked' : ''}>${value}</label>`).join('')}</div>${errorLine('gender')}
    </fieldset>
    ${selection(icon,'birth','Date of Birth',data.birth,'Select your date of birth')}
    ${selection(icon,'nationality','Nationality',data.nationality)}
    ${input('birthplace','Place of Birth')}</section>
    <section class="kyc-group"><h3>Address</h3>${input('permanent','Permanent Address',true)}
    <label class="kyc-same"><input name="same" type="checkbox" ${data.same ? 'checked' : ''}>Same as permanent address</label>
    <div class="kyc-current" ${data.same ? 'inert' : ''}><div>${input('current','Current Address',true)}</div></div></section>`;
}

function uploadCard(data, [key,label,symbol], icon, warning) {
  const src = data.photos[key];
  return `<div class="kyc-upload ${warning ? 'flagged' : ''}" data-upload="${key}">
    <input type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="${label}">
    ${src ? `<button type="button" class="kyc-thumbnail" data-preview="${key}" aria-label="Preview ${label}">
      <strong>${label}${icon(warning ? 'kyc-alert' : 'check-circle',16)}</strong><img src="${src}" alt="${label}"></button>
      <div class="kyc-tools"><button type="button" data-replace aria-label="Replace ${label}">Replace</button>
      <button type="button" data-delete aria-label="Delete ${label}">${icon('kyc-trash',18)}</button></div>`
      : `<button type="button" data-replace class="kyc-empty">${icon('kyc-'+symbol,32)}<strong>${label}</strong><span>Upload Photo</span></button>`}
    ${warning ? '<small>Upload a clearer photo.</small>' : ''}${errorLine(key)}</div>`;
}

async function localImage(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('Choose a JPEG, PNG or WEBP image.');
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a photo up to 10 MB.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try { await image.decode(); }
  catch {
    URL.revokeObjectURL(url);
    throw Error('Can’t open this image. Try another photo.');
  }
  return url;
}

export function mountKyc(container, ctx, information) {
  const {icon, state:{kyc}} = ctx;
  const data = kyc.draft;
  const retry = kyc.review === 'rejected';
  const step = information ? 2 : 1;
  const pending = new Set();
  const form = document.createElement('form');
  form.className = 'kyc-form';
  form.noValidate = true;
  form.autocomplete = 'off';
  form.innerHTML = `${retry ? '' : `<div class="kyc-progress"><i></i><i class="${information ? 'done' : ''}"></i>
    <span>Step ${step} of 2</span></div>`}
    <div class="kyc-scroll"><div class="kyc-body">
    ${retry ? `<aside class="kyc-warning">${icon('kyc-alert',22)}<div><strong>Resubmit Required</strong>
      <p>The front of your ID is blurry. Please upload a clearer photo with all four corners visible.</p></div></aside>` : ''}
    ${information ? `<div class="kyc-intro"><h2>Personal Information</h2><p>Make sure your details match your ID.</p></div>`
      : `<section class="kyc-docs"><div class="kyc-intro"><h2>Identity Documents</h2>
        ${retry ? '' : '<p>Upload a valid ID and a selfie holding your ID.</p>'}</div>
        ${selection(icon,'type','ID Type',data.type,'Select your ID type')}<div class="kyc-photos"></div></section>`}
    ${information || retry ? details(data,icon) : ''}
    </div></div>
    <footer>
      ${information ? '<button class="ac-secondary" type="button" data-action="back">Previous</button>' : ''}
      <button class="ac-primary" type="submit">${retry ? 'Resubmit' : information ? 'Submit for Review' : 'Continue'}</button>
    </footer>`;
  container.append(form);
  const submit = form.querySelector('[type=submit]');
  const scroll = form.querySelector('.kyc-scroll');
  const photos = form.querySelector('.kyc-photos');
  function updateButton() {
    submit.disabled = !photosReady(data) || pending.size > 0 || !!photos?.querySelector('.kyc-error:not([hidden])')
      || (retry && !hasVerificationChanges(data, kyc.submission));
  }
  function card(item) {
    const flagged = retry && item[0] === 'front' && data.photos.front === kyc.submission.photos.front;
    return uploadCard(data, item, icon, flagged);
  }
  function renderPhotos() {
    if (photos) photos.innerHTML = !data.type ? '' : `<div class="kyc-grid">${documents(data.type).map(card).join('')}</div>
      <p>JPEG, PNG or WEBP · Up to 10 MB per photo</p>`;
    updateButton();
  }
  function showError(key, message) {
    const line = form.querySelector('#kyc-'+key+'-error');
    if (!line) return;
    line.hidden = !message;
    line.textContent = message || '';
    const field = line.closest('[data-field],[data-upload]');
    field.classList.toggle('invalid',!!message);
    field.querySelectorAll('input,textarea,button').forEach(el => el.setAttribute('aria-invalid', String(!!message)));
  }
  function replacePhoto(box, url) {
    const key = box.dataset.upload;
    if (data.photos[key]) releasePhotos([data.photos[key]]);
    if (url) data.photos[key] = url;
    else delete data.photos[key];
    box.outerHTML = card(documents(data.type).find(item => item[0] === key));
    updateButton();
  }
  form.addEventListener('change', async ({target}) => {
    if (target.type !== 'file') return;
    const file = target.files[0];
    if (!file) return;
    target.value = '';
    const box = target.closest('[data-upload]');
    pending.add(box);
    box.inert = true;
    box.setAttribute('aria-busy','true');
    updateButton();
    try {
      const url = await localImage(file);
      if (box.isConnected) replacePhoto(box, url);
      else URL.revokeObjectURL(url);
    } catch (error) {
      if (box.isConnected) showError(box.dataset.upload, error.message);
    } finally {
      pending.delete(box);
      box.inert = false;
      box.removeAttribute('aria-busy');
      updateButton();
    }
  });
  form.addEventListener('input', ({target}) => {
    if (!target.name) return;
    if (target.name === 'same') {
      data.same = target.checked;
      form.querySelector('.kyc-current').inert = data.same;
      form.elements.current.required = !data.same;
      showError('current','');
    } else {
      data[target.name] = target.value;
      if (target.value.trim()) showError(target.name,'');
    }
    updateButton();
  });
  form.addEventListener('kycchoice', ({detail:{field,value}}) => {
    if (data[field] === value) return;
    data[field] = value;
    if (field === 'type') {
      releasePhotos(data.photos);
      data.photos = {};
      renderPhotos();
    }
    const button = form.querySelector('[data-select="'+field+'"]');
    button.firstElementChild.textContent = displayValue(field, value);
    button.dataset.filled = 'true';
    showError(field,'');
    updateButton();
  });
  form.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.type === 'submit') return;
    const box = button.closest('[data-upload]');
    if (button.hasAttribute('data-replace')) box.querySelector('input').click();
    else if (button.hasAttribute('data-delete')) replacePhoto(box,null);
    else if (button.dataset.preview) ctx.open('kyc-picker',{photo:button.dataset.preview});
    else if (button.dataset.select) ctx.open('kyc-picker',{field:button.dataset.select});
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !photosReady(data)) return;
    if (!information && !retry) { ctx.openPersonalStep('kyc-information'); return; }
    const errors = validateDetails(data);
    for (const field of form.querySelectorAll('[data-field]')) showError(field.dataset.field, errors[field.dataset.field]);
    const first = form.querySelector('.invalid');
    if (first) {
      first.querySelector('input,textarea,button').focus({preventScroll:true});
      first.scrollIntoView({block:'center'});
      return;
    }
    submit.disabled = true;
    if (information) form.querySelector('[data-action="back"]').disabled = true;
    scroll.inert = true;
    // Keep the route stable while the mock request is in flight.
    const appHeader = document.getElementById('header');
    appHeader.inert = true;
    submit.setAttribute('aria-busy','true');
    showBrandLoading(submit,'Submitting verification');
    await new Promise(resolve => setTimeout(resolve,750));
    appHeader.inert = false;
    if (!form.isConnected || ctx.personalStep !== (information ? 'kyc-information' : 'kyc-documents')) return;
    if (data.same) data.current = data.permanent;
    kyc.submission = data;
    kyc.draft = null;
    kyc.review = 'review';
    setVerification(ctx.state, 'review');
    ctx.back(information ? 2 : 1);
    showToast(retry ? 'Verification resubmitted successfully.' : 'Verification submitted successfully.');
  });
  if (form.elements.current) form.elements.current.required = !data.same;
  renderPhotos();
  // The shell tracks the visual viewport. Keep the focused control in the resized scroller.
  const observer = new ResizeObserver(() => {
    if (scroll.contains(document.activeElement)) document.activeElement.scrollIntoView({block:'nearest'});
  });
  observer.observe(form.closest('main'));
  return () => {
    observer.disconnect();
    form.remove();
  };
}
