const durationMs = 3000;
const variants = {
  success: {title: 'Success', mark: '✓'},
  error: {title: 'Error', mark: '×'},
  warning: {title: 'Warning', mark: '!'},
};
const toast = document.querySelector('#global-toast');
const title = toast.querySelector('.toast-title');
const detail = toast.querySelector('.toast-message');
const icon = toast.querySelector('.toast-icon');
const progress = toast.querySelector('.toast-progress');
const close = toast.querySelector('button');
let timeout;
let countdown;
let previousFocus;

function dismissToast() {
  clearTimeout(timeout);
  countdown?.cancel();
  const restoreFocus = document.activeElement === close;
  toast.hidden = true;
  if (restoreFocus) previousFocus?.focus({preventScroll: true});
}

close.addEventListener('click', dismissToast);

export function showToast(message, {type = 'success', title: customTitle} = {}) {
  const variant = variants[type];
  clearTimeout(timeout);
  countdown?.cancel();
  if (document.activeElement !== close) previousFocus = document.activeElement;
  toast.dataset.type = type;
  title.textContent = customTitle ?? variant.title;
  detail.textContent = message;
  icon.textContent = variant.mark;
  toast.hidden = false;
  countdown = progress.animate(
    [{transform: 'scaleX(1)'}, {transform: 'scaleX(0)'}],
    {duration: durationMs, fill: 'forwards'}
  );
  document.querySelector('#announce').textContent = `${title.textContent}. ${message}`;
  timeout = setTimeout(dismissToast, durationMs);
}
