// Loaded only in readmode=2. The reader owns its DOM, styles, scroll, and update timer.
import {renderMarkdown} from './reader-markdown.js';

const documentURL = new URL('../REQUIREMENTS.md', import.meta.url);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  && !documentURL.pathname.includes('/releases/');
const app = document.getElementById('app');
const host = document.createElement('aside');
host.id = 'reader';
host.lang = 'zh-CN';
host.setAttribute('aria-label', '产品需求文档');
const root = host.attachShadow({mode:'open'});
root.innerHTML = `
  <link rel="stylesheet" href="${new URL('../styles/reader.css', import.meta.url)}">
  <div class="reader">
    <button class="outline-toggle" aria-expanded="false" aria-controls="outline" hidden>目录</button>
    <nav id="outline" class="outline" aria-label="文档目录" hidden>
      <p class="outline-title">目录</p>
      <div class="outline-items"></div>
    </nav>
    <section class="page" tabindex="0" aria-label="需求正文">
      <div class="problem" role="status" hidden>
        <span></span><button type="button">重试</button>
      </div>
      <article></article>
    </section>
  </div>`;
const find = selector => root.querySelector(selector);
const page = find('.page');
const article = find('article');
const outline = find('.outline');
const items = find('.outline-items');
const toggle = find('.outline-toggle');
const problem = find('.problem');
const switcher = document.createElement('nav');
switcher.id = 'review-switch';
switcher.lang = 'zh-CN';
switcher.setAttribute('aria-label','评审视图');
switcher.innerHTML = '<button data-view="prototype" aria-controls="app">原型</button><button data-view="document" aria-controls="reader">文档</button>';
app.before(switcher);
app.after(host);

const narrow = matchMedia('(max-width: 859px)');
function selectView(view) {
  document.body.dataset.reviewView = view;
  for (const button of switcher.children) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  app.inert = narrow.matches && view === 'document';
  host.inert = narrow.matches && view === 'prototype';
}
switcher.addEventListener('click', event => {
  if (event.target.dataset.view) selectView(event.target.dataset.view);
});
narrow.addEventListener('change', () => selectView(document.body.dataset.reviewView));
selectView('prototype');

let sections = [], active, pinned, source;
const topGap = 32;
const offset = heading => heading.getBoundingClientRect().top - page.getBoundingClientRect().top;
const slug = label => label.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');

function revealEntry(button = active?.button) {
  if (!button || !outline.clientHeight) return;
  const bounds = button.getBoundingClientRect();
  const viewport = outline.getBoundingClientRect();
  const top = viewport.top + find('.outline-title').offsetHeight;
  if (bounds.top < top) outline.scrollTop += bounds.top - top;
  else if (bounds.bottom > viewport.bottom) outline.scrollTop += bounds.bottom - viewport.bottom;
}

function trackPosition() {
  if (!sections.length) return;
  // Near the bottom multiple targets can share one clamped scroll position.
  if (pinned && Math.abs(pinned.top - page.scrollTop) > 1) pinned = null;
  const end = page.scrollHeight > page.clientHeight && page.scrollTop + page.clientHeight >= page.scrollHeight - 1;
  let current = pinned?.entry || (end && sections.at(-1));
  if (!current) {
    let lo = 0, hi = sections.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (offset(sections[mid].heading) <= topGap + 1) lo = mid + 1;
      else hi = mid;
    }
    current = sections[Math.max(0, lo - 1)];
  }
  // Keep the chapter highlighted when its current subsection is folded away.
  if (current.parent?.group.hidden) current = current.parent;
  if (active === current) return;
  active?.button.removeAttribute('aria-current');
  active = current;
  active.button.setAttribute('aria-current','location');
  revealEntry();
}
page.addEventListener('scroll', trackPosition, {passive:true});
const resize = new ResizeObserver(() => {
  if (!toggle.offsetHeight) toggle.setAttribute('aria-expanded','false');
  trackPosition();
  revealEntry();
});
resize.observe(page);
resize.observe(article);

function jump(heading, keepOutline = false) {
  if (!heading) return;
  if (!keepOutline) toggle.setAttribute('aria-expanded','false');
  page.scrollTop += offset(heading) - topGap;
  pinned = {top:page.scrollTop, entry:sections.find(section => section.heading === heading)};
  trackPosition();
  if (!outline.clientHeight) page.focus({preventScroll:true});
}
function setExpanded(entry, open) {
  entry.group.hidden = !open;
  entry.button.setAttribute('aria-expanded', String(open));
}
items.addEventListener('click', event => {
  const entry = sections[event.target.dataset.index];
  if (!entry) return;
  if (!entry.group) return jump(entry.heading);
  const open = entry.group.hidden;
  setExpanded(entry, open);
  if (open) {
    // Leave the compact menu open until a subsection is chosen.
    jump(entry.heading, true);
    revealEntry(entry.group.firstElementChild);
  } else {
    trackPosition();
  }
});
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  if (open) revealEntry();
});
root.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    toggle.setAttribute('aria-expanded','false');
    toggle.focus({preventScroll:true});
  }
});
page.addEventListener('pointerdown', () => toggle.setAttribute('aria-expanded','false'));
article.addEventListener('click', event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor) return;
  event.preventDefault();
  let id = anchor.getAttribute('href').slice(1);
  try { id = decodeURIComponent(id); } catch { return; }
  jump([...article.querySelectorAll('[id]')].find(el => el.id === id || el.id === slug(id)));
});

function update(text) {
  const fragment = renderMarkdown(text, documentURL);
  const links = document.createDocumentFragment();
  const next = [], used = new Set();
  const expanded = new Set(sections.filter(item => item.group && !item.group.hidden).map(item => item.heading.id));
  let chapter;
  for (const heading of fragment.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const label = heading.textContent.trim();
    const key = slug(label) || 'section';
    let id = key, suffix = 0;
    while (used.has(id)) id = key + '-' + (++suffix);
    used.add(id);
    heading.id = id;
    if (heading.matches('h1')) chapter = null;
    if (!heading.matches('h2,h3')) continue;
    const button = document.createElement('button');
    button.dataset.index = String(next.length);
    button.textContent = label;
    const entry = {heading, button};
    next.push(entry);
    if (heading.matches('h3') && chapter) {
      if (!chapter.group) {
        chapter.group = document.createElement('div');
        chapter.group.id = 'outline-group-' + chapter.button.dataset.index;
        chapter.button.setAttribute('aria-controls', chapter.group.id);
        setExpanded(chapter, expanded.has(chapter.heading.id));
        links.append(chapter.group);
      }
      entry.parent = chapter;
      button.className = 'sub';
      chapter.group.append(button);
    } else {
      if (heading.matches('h2')) chapter = entry;
      links.append(button);
    }
  }

  // Preserve the reader's position relative to an unchanged heading, even if text
  // above it was inserted or deleted. No reflow or scroll change in #app.
  const top = page.scrollTop, navTop = outline.scrollTop;
  const focused = sections.find(item => item.button === root.activeElement);
  const anchor = top > 0 && sections.findLast(item => offset(item.heading) <= topGap + 1);
  const previousOffset = anchor && offset(anchor.heading);
  const replacement = anchor && next.find(item => item.heading.id === anchor.heading.id);
  article.replaceChildren(fragment);
  items.replaceChildren(links);
  sections = next;
  active = pinned = null;
  outline.hidden = toggle.hidden = !sections.length;
  if (!sections.length) toggle.setAttribute('aria-expanded','false');
  outline.scrollTop = navTop;
  page.scrollTop = replacement ? page.scrollTop + offset(replacement.heading) - previousOffset : top;
  trackPosition();
  if (focused) sections.find(item => item.heading.id === focused.heading.id)?.button.focus({preventScroll:true});
  source = text;
}

let timer, fetching = false;
async function check() {
  clearTimeout(timer);
  if ((local && document.hidden) || fetching) return;
  fetching = true;
  try {
    const response = await fetch(documentURL, {cache:'no-cache', signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const text = await response.text();
    if (text !== source) update(text);
    problem.hidden = true;
  } catch {
    const previous = source !== undefined;
    problem.classList.toggle('floating', previous);
    problem.querySelector('span').textContent = previous ? '文档更新失败，已保留上次内容。' : '需求文档暂时无法读取。';
    problem.hidden = false;
  } finally {
    fetching = false;
    if (local && !document.hidden) timer = setTimeout(check, 800);
  }
}
problem.querySelector('button').addEventListener('click', check);
if (local) {
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  window.addEventListener('pagehide', () => clearTimeout(timer));
}
check();
