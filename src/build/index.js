import { parse } from 'parse5';
import { keyFor } from '../url.js';
export { keyFor };

const skip = new Set(['script', 'style', 'template', 'svg', 'noscript']);
function textOf(node) {
  if (node.nodeName === '#text') return node.value;
  if (skip.has(node.tagName)) return '';
  return (node.childNodes ?? []).map(textOf).join('');
}
function absolute(value, base) {
  if (!value) return;
  try {
    const url = new URL(value, base);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Malformed links have no destination. */ }
}

// Scan the generated HTML so links emitted by Markdown, MDX and components agree.
export function readPage(html, url) {
  const meta = new Map();
  const links = [];
  let title, heading, summary, article = false, base = url;
  function visit(node, inArticle = false, shared = false) {
    const { tagName } = node;
    if (skip.has(tagName)) return;
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    if ('data-postgraph-ignore' in attrs) return;
    if (tagName === 'base') base = absolute(attrs.href, url) ?? base;
    if (tagName === 'meta') {
      const name = (attrs.property ?? attrs.name)?.toLowerCase();
      if (name && attrs.content && !meta.has(name)) meta.set(name, attrs.content.trim());
    }
    inArticle ||= tagName === 'article' || 'data-postgraph-content' in attrs;
    article ||= inArticle;
    shared ||= tagName === 'nav' || 'data-postgraph-shared' in attrs;
    if (tagName === 'title') title ??= textOf(node).trim();
    if (tagName === 'h1') heading ??= textOf(node).trim();
    if (tagName === 'p' && inArticle && !shared && !attrs.class?.split(/\s+/).includes('author')) {
      const paragraph = textOf(node).trim().replace(/\s+/g, ' ');
      summary ||= paragraph.length <= 240 ? paragraph : paragraph.slice(0, 239).replace(/\s+\S*$/, '') + '…';
    }
    if (tagName === 'a' && attrs.href) {
      links.push({ href: attrs.href, label: textOf(node).trim().replace(/\s+/g, ' '), editorial: inArticle && !shared });
    }
    for (const child of node.childNodes ?? []) visit(child, inArticle, shared);
  }
  visit(parse(html));
  return {
    url, base, article, links,
    title: meta.get('og:title') || heading || title,
    description: meta.get('og:description') || meta.get('description') || summary,
    image: absolute(meta.get('og:image') || meta.get('twitter:image'), base)
  };
}

export function buildIndex(pages, options) {
  const config = { ...options, site: new URL(options.site).origin };
  const nodes = [], ids = new Map(), edges = [];
  function intern(href, base) {
    const key = keyFor(href, base, config);
    if (!key) return;
    if (!ids.has(key)) {
      ids.set(key, nodes.length);
      // A reference to a heading should open the page from its graph node.
      const dest = new URL(key);
      nodes.push({ url: dest.origin === config.site ? dest.pathname + dest.search + dest.hash : key });
    }
    return ids.get(key);
  }
  for (const { url, html } of pages) {
    const page = readPage(html, new URL(url, config.site).href);
    const id = intern(page.url, config.site);
    if (id === undefined) continue;
    const pageUrl = new URL(page.url);
    Object.assign(nodes[id], { url: pageUrl.pathname + pageUrl.search, page: true,
      article: page.article || undefined, title: page.title, description: page.description, image: page.image });
    const targets = new Set();
    for (const { href, label, editorial } of page.links) {
      const to = intern(href, page.base);
      if (to === undefined) continue;
      if (!nodes[to].page && label && !nodes[to].linkText) nodes[to].linkText = label;
      if (editorial && to !== id) targets.add(to);
    }
    for (const to of targets) edges.push([id, to]);
  }
  return { ...config, nodes, edges };
}
