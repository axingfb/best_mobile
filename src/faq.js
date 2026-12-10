import {backButton} from './back-button.js';
import {faqGuides} from './faq-guides.js';
import {escapeText as esc} from './html.js';

const topics = ['All guides', ...new Set(faqGuides.map(guide => guide.topic))];
const pageSize = 3;
// The initial FAQ edition shares one publication date.
const editionDate = '<time datetime="2026-12-10">December 10, 2026</time>';
export const getFaqGuide = id => faqGuides.find(guide => guide.id === id);
const topicKey = label => label === 'All guides' ? 'all' : label.toLowerCase();
const guidesFor = topic => topic === 'all' ? faqGuides : faqGuides.filter(guide => topicKey(guide.topic) === topic);

export function resolveFaq(key, number) {
  if (getFaqGuide(key)) return {guideId:key};
  const topic = topics.some(label => topicKey(label) === key) ? key : 'all';
  const last = Math.ceil(guidesFor(topic).length / pageSize);
  const listPage = Number.isInteger(Number(number)) ? Math.max(1, Math.min(last, Number(number))) : 1;
  return {topic, listPage};
}

export function sameFaqPage(first, second) {
  return (first.guideId || first.topic || 'all') === (second.guideId || second.topic || 'all')
    && (first.listPage || 1) === (second.listPage || 1);
}

function faqHref(key, page = 1) {
  return '?faq=' + encodeURIComponent(key) + (page > 1 ? '&faqPage=' + page : '');
}

function guideCard(guide, heading = 'h2') {
  return `<li><a class="faq-card" id="faq-guide-${guide.id}" data-action="faq-link" href="${faqHref(guide.id)}">
    <${heading}>${esc(guide.title)}</${heading}>
    <p>${esc(guide.summary)}</p>
    <span class="faq-published">Published ${editionDate}</span>
  </a></li>`;
}

function pagination(topic, page, last) {
  if (last <= 1) return '';
  function link(label, target) {
    if (target < 1 || target > last) return `<button type="button" disabled>${label}</button>`;
    return `<a id="faq-page-${target}" data-action="faq-link" href="${esc(faqHref(topic, target))}">${label}</a>`;
  }
  return `<nav class="faq-pagination" aria-label="Guide pages">${link('Previous', page - 1)}${link('Next', page + 1)}</nav>`;
}

export function renderFaqList({pageParams}, footer) {
  const {topic = 'all', listPage = 1} = pageParams;
  const guides = guidesFor(topic);
  const cards = guides.slice((listPage - 1) * pageSize, listPage * pageSize);
  return `<div class="wrap faq-page">
    <header class="faq-banner" data-enter><h1>FAQ</h1><img src="assets/faq/header.webp" width="240" height="250" alt=""></header>
    <nav class="faq-topics" aria-label="FAQ topics" data-scroll-key="faq-topics"><div>
      ${topics.map(label => {
        const key = topicKey(label);
        return `<a id="faq-topic-${key}" data-action="faq-link" href="${faqHref(key)}" ${key === topic ? 'aria-current="page"' : ''}>${esc(label)}</a>`;
      }).join('')}
    </div></nav>
    <ul class="faq-cards" aria-label="Guides, page ${listPage}">${cards.map(guide => guideCard(guide)).join('')}</ul>
    ${pagination(topic, listPage, Math.ceil(guides.length / pageSize))}
    ${footer}
  </div>`;
}

export function revealFaqTopic(main) {
  const strip = main.querySelector('.faq-topics');
  const selected = strip?.querySelector('[aria-current="page"]');
  if (!selected) return;
  const tab = selected.getBoundingClientRect();
  const frame = strip.getBoundingClientRect();
  if (tab.left < frame.left) strip.scrollLeft += tab.left - frame.left - 4;
  else if (tab.right > frame.right) strip.scrollLeft += tab.right - frame.right + 4;
}

function shareLinks(icon, guide) {
  const url = encodeURIComponent(new URL(faqHref(guide.id), location.href).href);
  return `<div class="faq-share">
    <a href="https://www.facebook.com/sharer/sharer.php?u=${url}" target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook">${icon('facebook',20)}</a>
    <a href="https://x.com/intent/tweet?url=${url}&amp;text=${encodeURIComponent(guide.title)}" target="_blank" rel="noopener noreferrer" aria-label="Share on X">${icon('brand-x',18)}</a>
  </div>`;
}

export function renderFaqGuide(ctx, guide, footer) {
  const topic = topicKey(guide.topic);
  const related = faqGuides.filter(other => other.id !== guide.id)
    .sort((a, b) => Number(b.topic === guide.topic) - Number(a.topic === guide.topic)).slice(0, 2);
  return `<div class="wrap faq-page"><article class="faq-article" aria-labelledby="faq-title">
    <nav class="faq-trail" aria-label="Article navigation">
      ${backButton(ctx.icon, {href:faqHref('all')})}
      <span aria-current="page">${esc(guide.title)}</span>
    </nav>
    <h1 id="faq-title">${esc(guide.title)}</h1>
    <div class="faq-byline"><p>S Bet · Last updated ${editionDate}</p>${shareLinks(ctx.icon, guide)}</div>
    <div class="faq-body">
      <p>${esc(guide.summary)}</p>
      ${guide.sections.map(section => `<section><h2>${esc(section.heading)}</h2>
        ${(section.paragraphs || []).map(text => `<p>${esc(text)}</p>`).join('')}
        ${section.steps ? `<ol>${section.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>` : ''}
      </section>`).join('')}
    </div>
    <a class="faq-tag" id="faq-tag-${topic}" href="${faqHref(topic)}" data-action="faq-link">${esc(guide.topic)}</a>
  </article>
  <section class="faq-related" aria-labelledby="faq-related-title"><h2 id="faq-related-title">Related guides</h2>
    <ul class="faq-cards">${related.map(other => guideCard(other, 'h3')).join('')}</ul>
  </section>${footer}</div>`;
}
