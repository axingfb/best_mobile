import { showBrandLoading } from './loading.js';

const demoUrl = 'https://demo.betby.com/sportsbook/tile/';

export function mountSportsbook(main, reset = false) {
  // Account changes can redraw the shell while the visitor is browsing a fixture.
  if (!reset && main.querySelector('.sportsbook-frame')) return;

  main.innerHTML = `<div class="sportsbook">
    <div class="sports-slip-bar"><span><small>Football · Match winner</small><strong>Manila vs Cebu</strong></span>
      <button type="button" class="gd-secondary" data-action="ac-sports-slip">Bet slip</button></div>
    <div class="brand-loading" role="status"></div>
  </div>`;
  const stage = main.firstElementChild;
  const loading = stage.querySelector('.brand-loading');
  showBrandLoading(loading, 'Loading sportsbook');
  // The demo scrolls its own document. Leave that scroll active and clip only
  // the platform's reserved scrollbar gutter outside the preview.
  const probe = document.createElement('div');
  probe.className = 'sportsbook-gutter-probe';
  stage.append(probe);
  stage.style.setProperty('--sportsbook-gutter', (probe.offsetWidth - probe.clientWidth) + 'px');
  probe.remove();

  const frame = document.createElement('iframe');
  frame.className = 'sportsbook-frame';
  frame.title = 'Betby Sportsbook demo';
  frame.allowFullscreen = true;
  frame.addEventListener('load', () => loading.remove(), {once: true});
  frame.src = demoUrl;
  stage.append(frame);
}
