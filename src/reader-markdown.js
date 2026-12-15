import {lexer} from './vendor/marked.esm.js';

// Decode single Markdown character references. No source markup goes to the HTML parser.
const decoder = document.createElement('textarea');
function decode(text) {
  return text.replace(/&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z0-9]{1,31});/gi, entity => {
    decoder.innerHTML = entity;
    return decoder.value;
  });
}

function destination(value, base, image) {
  const href = decode(value).trim();
  if (!href) return null;
  if (!image && href.startsWith('#')) return href;
  try {
    const url = new URL(href, base);
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
    if (!image && url.protocol === 'mailto:') return url.href;
  } catch { /* Keep the label of a malformed link. */ }
  return null;
}

function add(parent, tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent.append(node);
  return node;
}

// Render only known Markdown tokens. Raw HTML, event handlers and arbitrary attributes
// never enter the reader or the prototype's delegated controls.
export function renderMarkdown(source, documentURL) {
  function row(section, cells) {
    const tr = add(section, 'tr');
    for (const cell of cells) {
      const td = add(tr, cell.header ? 'th' : 'td');
      if (cell.align) td.style.textAlign = cell.align;
      render(td, cell.tokens);
    }
  }

  function render(parent, tokens) {
    for (const token of tokens) {
      switch (token.type) {
        case 'heading': render(add(parent, 'h' + token.depth), token.tokens); break;
        case 'paragraph': render(add(parent, 'p'), token.tokens); break;
        case 'blockquote': case 'strong': case 'em': case 'del':
          render(add(parent, token.type), token.tokens);
          break;
        case 'hr': case 'br': add(parent, token.type); break;
        case 'text':
          if (token.tokens) render(parent, token.tokens);
          else parent.append(decode(token.text));
          break;
        case 'escape': parent.append(token.text); break;
        case 'codespan': add(parent, 'code').textContent = token.text; break;
        case 'code': add(add(parent, 'pre'), 'code').textContent = token.text; break;
        case 'list': {
          const list = add(parent, token.ordered ? 'ol' : 'ul');
          if (token.ordered && token.start !== 1) list.start = token.start;
          if (token.items.some(item => item.task)) list.className = 'contains-task-list';
          for (const item of token.items) {
            const li = add(list, 'li', item.task ? 'task-list-item' : '');
            render(li, item.tokens);
          }
          break;
        }
        case 'checkbox': {
          const box = add(parent, 'input', 'task-list-item-checkbox');
          box.type = 'checkbox';
          box.disabled = true;
          box.checked = token.checked;
          parent.append(' ');
          break;
        }
        case 'table': {
          const wrapper = add(parent, 'div', 'table-scroll');
          const table = add(wrapper, 'table');
          row(add(table, 'thead'), token.header);
          const body = add(table, 'tbody');
          for (const cells of token.rows) row(body, cells);
          break;
        }
        case 'link': {
          const href = destination(token.href, documentURL, false);
          const link = href ? add(parent, 'a') : parent;
          if (href) {
            link.setAttribute('href', href);
            if (token.title) link.title = decode(token.title);
            if (!href.startsWith('#')) {
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
            }
          }
          render(link, token.tokens);
          break;
        }
        case 'image': {
          const src = destination(token.href, documentURL, true);
          const alt = decode(token.text);
          if (!src) { parent.append(alt); break; }
          const image = add(parent, 'img');
          image.alt = alt;
          image.referrerPolicy = 'no-referrer';
          if (token.title) image.title = decode(token.title);
          image.src = src;
          break;
        }
      }
    }
  }

  const fragment = document.createDocumentFragment();
  render(fragment, lexer(source, {gfm:true}));
  return fragment;
}
