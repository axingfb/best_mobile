import { escapeText } from './html.js';

const duration = 5000;

function bannerSlide(slide, index, icon, sizes) {
  const title = escapeText(slide.title);
  const words = title.split(' ');
  const heading = words.length === 2 ? `${words[0]}<em>${words[1]}</em>` : title;
  const content = slide.artworkOnly ? '' : `<span class="banner-title">${heading}</span>
    ${slide.cta ? `<span class="banner-cta">${escapeText(slide.cta)} ${icon('arrow-right', 14)}</span>` : ''}`;
  const target = slide.action
    ? `<button type="button" class="banner-content" data-action="${escapeText(slide.action)}"${slide.value ? ` data-value="${escapeText(slide.value)}"` : ''} aria-label="${title}">${content}</button>`
    : `<div class="banner-content">${content}</div>`;
  const image = escapeText(slide.image);
  const dimensions = slide.width && slide.height ? ` width="${Number(slide.width)}" height="${Number(slide.height)}"` : '';
  const responsive = slide.thumbnail && slide.thumbnailWidth > 0 && slide.thumbnailWidth < slide.width
    ? ` srcset="${escapeText(slide.thumbnail)} ${Number(slide.thumbnailWidth)}w, ${image} ${Number(slide.width)}w" sizes="${sizes}"` : '';
  return `<div class="banner-slide" data-banner-slide="${index}">
    <img class="banner-art" src="${image}"${responsive}${dimensions} alt="${slide.artworkOnly && !slide.action ? title : ''}" draggable="false"${index === 0 ? ' fetchpriority="high"' : ''}>
    ${target}
  </div>`;
}

export function renderBannerCarousel(slides, icon) {
  if (!slides.length) return '';
  const single = slides.length === 1;
  const mobileSize = single ? 'calc(100vw - 32px)' : 'calc((100vw - 40px) / 1.3)';
  const sizes = `(max-width: 600px) ${mobileSize}, (max-height: 560px) and (pointer: coarse) ${mobileSize}, ${single ? '370px' : '279px'}`;
  return `<section class="banner-carousel" data-banner-carousel data-enter aria-label="Home highlights">
    <h1 class="sr-only">S Bet Home</h1>
    <div class="banner-track">${slides.map((slide, i) => bannerSlide(slide, i, icon, sizes)).join('')}</div>
    ${slides.length > 1 ? `<div class="banner-indicators" role="group" aria-label="Choose a banner">
      ${slides.map((slide, i) => `<button type="button" class="banner-dot" data-banner-to="${i}" aria-label="Show ${escapeText(slide.title)}" aria-current="${i === 0}">
        <span class="banner-meter" aria-hidden="true"><span class="banner-fill"></span></span>
      </button>`).join('')}
    </div>` : ''}
  </section>`;
}

// Edge copies look like the originals, but do not introduce duplicate actions or tab stops.
function edgeCopy(slide) {
  const copy = slide.cloneNode(true);
  copy.dataset.bannerCopy = slide.dataset.bannerSlide;
  delete copy.dataset.bannerSlide;
  copy.setAttribute('aria-hidden', 'true');
  const button = copy.querySelector('button');
  if (button) {
    const face = document.createElement('span');
    face.className = button.className;
    face.append(...button.childNodes);
    button.replaceWith(face);
  }
  return copy;
}

export function mountBannerCarousel(root, initialIndex = 0) {
  const carousel = root?.matches('[data-banner-carousel]') ? root : root?.querySelector('[data-banner-carousel]');
  const track = carousel?.querySelector('.banner-track');
  const slides = track ? [...track.querySelectorAll('[data-banner-slide]')] : [];
  const count = slides.length;
  if (count < 2) return { index: 0, destroy() {}, setPaused() {} };

  // A second trailing copy keeps the 30% preview visible all the way through the wrap.
  track.prepend(edgeCopy(slides[count - 1]));
  track.append(edgeCopy(slides[0]), edgeCopy(slides[1]));
  track.lastElementChild.style.scrollSnapAlign = 'none';
  const slots = [...track.children];
  const dots = [...carousel.querySelectorAll('[data-banner-to]')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const { signal } = events;
  let current = Number.isInteger(initialIndex) && initialIndex >= 0 && initialIndex < count ? initialIndex : 0;
  let pendingSlot = null;
  let paused = false, touching = false, keyboardFocus = false;
  let windowBlurred = false, pageHidden = false;
  let mouse = null, suppressClick = false;
  let clock, settleTimer;
  const logical = slot => (slot - 1 + count) % count;
  const position = slot => slots[slot].offsetLeft;
  const nearest = () => Math.max(0, Math.min(count + 1, Math.round(track.scrollLeft / position(1))));
  const background = () => document.hidden || windowBlurred || pageHidden;
  const canPlay = () => !paused && !background() && !touching && !mouse && !keyboardFocus && !motion.matches;

  function select(index) {
    current = index;
    dots.forEach((dot, i) => dot.setAttribute('aria-current', String(i === current)));
    slides.forEach((slide, i) => {
      const button = slide.querySelector('button');
      if (button) button.tabIndex = i === current ? 0 : -1;
    });
  }

  function resetClock() {
    clock?.cancel();
    clock = null;
    if (!canPlay()) return;
    const fill = dots[current].querySelector('.banner-fill');
    clock = fill.animate([{ transform: 'scaleX(.14)' }, { transform: 'scaleX(1)' }], {
      duration, easing: 'linear', fill: 'forwards'
    });
    // Use the progress animation itself as the clock, including when a gesture pauses it.
    clock.onfinish = event => {
      if (event.target === clock && clock.playState === 'finished' && canPlay()) goTo(current + 2);
    };
  }

  function goTo(slot) {
    clearTimeout(settleTimer);
    pendingSlot = slot;
    select(logical(slot));
    track.scrollTo({ left: position(slot), behavior: motion.matches ? 'instant' : 'smooth' });
    resetClock();
    scheduleSettle();
  }

  function settle() {
    clearTimeout(settleTimer);
    if (touching || mouse) return;
    // An interrupted smooth scroll can emit its old scrollend after another dot was chosen.
    if (pendingSlot !== null && Math.abs(track.scrollLeft - position(pendingSlot)) > 1) return;
    const slot = nearest();
    const index = logical(slot);
    // Ignore the scroll/scrollend generated by an instant rebase onto the identical slide.
    const expected = pendingSlot === slot || (index === current && clock?.playState === 'running');
    pendingSlot = null;
    if (slot !== index + 1) track.scrollTo({ left: position(index + 1), behavior: 'instant' });
    if (index !== current) select(index);
    if (!expected) resetClock();
  }

  function scheduleSettle() {
    clearTimeout(settleTimer);
    // Fallback for engines without scrollend. Momentum scroll events keep postponing it.
    settleTimer = setTimeout(settle, 150);
  }

  function interrupt() {
    pendingSlot = null;
    clock?.pause();
  }

  track.addEventListener('scroll', () => {
    if (pendingSlot === null && Math.abs(track.scrollLeft - position(current + 1)) > 1) clock?.pause();
    scheduleSettle();
  }, { passive: true, signal });
  track.addEventListener('scrollend', settle, { signal });
  track.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      interrupt();
      scheduleSettle();
    }
  }, { passive: true, signal });
  track.addEventListener('touchstart', () => { touching = true; interrupt(); }, { passive: true, signal });
  function releaseTouch(e) {
    touching = e.touches.length > 0;
    scheduleSettle();
  }
  track.addEventListener('touchend', releaseTouch, { passive: true, signal });
  track.addEventListener('touchcancel', releaseTouch, { passive: true, signal });

  // Touch and trackpads scroll natively. Add direct dragging for a desktop mouse.
  track.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    mouse = { id: e.pointerId, x: e.clientX, y: e.clientY, left: track.scrollLeft, dragging: false };
    interrupt();
  }, { signal });
  window.addEventListener('pointermove', e => {
    if (mouse?.id !== e.pointerId) return;
    const dx = e.clientX - mouse.x;
    if (!mouse.dragging) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - mouse.y)) return;
      mouse.dragging = true;
      track.classList.add('is-dragging');
      track.setPointerCapture(e.pointerId);
    }
    track.scrollLeft = mouse.left - dx;
  }, { signal });
  function releaseMouse(e) {
    if (mouse?.id !== e.pointerId) return;
    const { dragging, left } = mouse;
    mouse = null;
    if (!dragging) { scheduleSettle(); return; }
    suppressClick = true;
    const distance = track.scrollLeft - left;
    const step = position(1);
    const slot = Math.abs(distance) > step * .18 && Math.abs(distance) < step * .5
      ? Math.round(left / step) + Math.sign(distance) : nearest();
    track.classList.remove('is-dragging');
    goTo(Math.max(0, Math.min(count + 1, slot)));
  }
  window.addEventListener('pointerup', releaseMouse, { signal });
  window.addEventListener('pointercancel', releaseMouse, { signal });
  track.addEventListener('click', e => {
    if (suppressClick && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      suppressClick = false;
      return;
    }
    const copy = e.target.closest('[data-banner-copy]');
    if (copy) slides[Number(copy.dataset.bannerCopy)].querySelector('button')?.click();
  }, { capture: true, signal });
  dots.forEach((dot, i) => dot.addEventListener('click', () => {
    if (i === current && pendingSlot !== null) { resetClock(); return; }
    // Choose the adjacent edge when the first or last slide is visible.
    const slot = current === count - 1 && i === 0 ? count + 1 : current === 0 && i === count - 1 ? 0 : i + 1;
    goTo(slot);
  }, { signal }));
  track.addEventListener('focusin', e => {
    keyboardFocus = e.target.matches(':focus-visible');
    if (keyboardFocus) clock?.pause();
  }, { signal });
  track.addEventListener('focusout', () => {
    if (keyboardFocus) { keyboardFocus = false; resetClock(); }
  }, { signal });
  function syncPlayback() {
    if (!canPlay()) clock?.pause();
    else resetClock();
  }
  function syncForeground() {
    if (background()) {
      // Pointer-up can land in another tab or window. Leaving the foreground ends that drag.
      if (mouse && track.hasPointerCapture(mouse.id)) track.releasePointerCapture(mouse.id);
      mouse = null;
      touching = false;
      track.classList.remove('is-dragging');
    } else if (!touching && !mouse) {
      const index = pendingSlot === null ? logical(nearest()) : current;
      select(index);
      pendingSlot = index + 1;
      track.scrollTo({ left: position(pendingSlot), behavior: 'instant' });
      scheduleSettle();
    }
    syncPlayback();
  }
  document.addEventListener('visibilitychange', syncForeground, { signal });
  window.addEventListener('blur', () => { windowBlurred = true; syncForeground(); }, { signal });
  window.addEventListener('focus', () => { windowBlurred = false; syncForeground(); }, { signal });
  window.addEventListener('pagehide', () => { pageHidden = true; syncForeground(); }, { signal });
  window.addEventListener('pageshow', () => { pageHidden = false; syncForeground(); }, { signal });
  motion.addEventListener('change', resetClock, { signal });
  let width = track.clientWidth;
  const observer = new ResizeObserver(() => {
    if (width === track.clientWidth) return;
    width = track.clientWidth;
    pendingSlot = current + 1;
    track.scrollTo({ left: position(current + 1), behavior: 'instant' });
  });
  observer.observe(track);
  select(current);
  track.scrollTo({ left: position(current + 1), behavior: 'instant' });
  resetClock();
  return {
    get index() { return current; },
    setPaused(value) {
      if (paused === value) return;
      paused = value;
      syncPlayback();
    },
    destroy() {
      events.abort();
      observer.disconnect();
      clearTimeout(settleTimer);
      clock?.cancel();
      track.querySelectorAll('[data-banner-copy]').forEach(copy => copy.remove());
    }
  };
}
