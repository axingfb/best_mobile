import {escapeText as esc} from './html.js';
import {privacyPolicy} from './privacy-policy.js';
import {termsPolicy} from './terms-policy.js';
import {oseaUrl} from './catalog.js';

const policies = {privacy: privacyPolicy, terms: termsPolicy};
export const policySlugs = {privacy: 'privacy-policy', terms: 'tos'};

function policyLink(page, active = false) {
  return `<a href="?policy=${policySlugs[page]}" data-action="nav" data-value="${page}"${active ? ' aria-current="page"' : ''}>${policies[page].title}</a>`;
}

const references = {
  privacy: policyLink('privacy'),
  terms: policyLink('terms'),
  support: '<button type="button" data-action="page-support">Live Support</button>',
  responsible: '<button type="button" data-action="page-public" data-value="responsible">Responsible Gaming</button>',
  exclusion: `<a href="${esc(oseaUrl)}" target="_blank" rel="noopener noreferrer">Online Self-Exclusion Application portal</a>`,
};

function inlineText(text) {
  return esc(text).replace(/\[(privacy|terms|support|responsible|exclusion)\]/g, (_, key) => references[key]);
}

function contentBlock(block) {
  if (typeof block === 'string') return `<p>${inlineText(block)}</p>`;
  return `<ol>${block.items.map(item => `<li>${inlineText(item)}</li>`).join('')}</ol>`;
}

export function renderPolicy(ctx, page) {
  const document = policies[page];
  const sections = document.sections.map(({title, paragraphs}, index) => `<section>
    <h2>${page === 'terms' ? (index + 1) + '. ' : ''}${esc(title)}</h2>
    ${paragraphs.map(contentBlock).join('')}
  </section>`).join('');
  return `<div class="policy-page">
    <nav class="policy-switcher" aria-label="Policies">${Object.keys(policies).map(key => policyLink(key, key === page)).join('')}</nav>
    <article class="policy-document" aria-labelledby="policy-title">
      <header class="page-heading">
        <h1 id="policy-title">${esc(document.title)}</h1>
      </header>
      ${document.intro ? `<p class="policy-intro">${inlineText(document.intro)}</p>` : ''}
      ${sections}
    </article>
  </div>`;
}
