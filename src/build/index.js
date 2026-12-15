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

function websiteName(data) {
  if (Array.isArray(data)) {
    for (const item of data) {
      const name = websiteName(item);
      if (name) return name;
    }
  } else if (data && typeof data === 'object') {
    const types = [data['@type']].flat();
    if (types.includes('WebSite') && typeof data.name === 'string' && data.name.trim()) return data.name.trim();
    return websiteName(data['@graph']);
  }
}

// Scan the generated HTML so links emitted by Markdown, MDX and components agree.
export function readPage(html, url) {
  const meta = new Map();
  const links = [];
  let title, heading, summary, structuredName, article = false, base = url;
  function visit(node, inArticle = false, shared = false) {
    const { tagName } = node;
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    if ('data-postgraph-ignore' in attrs) return;
    if (!structuredName && tagName === 'script' && attrs.type?.toLowerCase() === 'application/ld+json') {
      try { structuredName = websiteName(JSON.parse(node.childNodes.map(textOf).join(''))); }
      catch { /* Optional structured metadata can be incomplete or malformed. */ }
    }
    if (skip.has(tagName)) return;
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
      links.push({ href: attrs.href, editorial: inArticle && !shared });
    }
    for (const child of node.childNodes ?? []) visit(child, inArticle, shared);
  }
  visit(parse(html));
  return {
    url, base, article, links,
    siteName: meta.get('og:site_name') || structuredName || meta.get('application-name'),
    title: meta.get('og:title') || meta.get('twitter:title') || heading || title,
    description: meta.get('og:description') || meta.get('twitter:description') || meta.get('description') || summary,
    image: absolute(meta.get('og:image') || meta.get('twitter:image'), base)
  };
}

export function buildIndex(pages, { previews = {}, ...options }) {
  const config = { ...options, site: new URL(options.site).origin };
  const overrides = new Map(Object.entries(previews).map(([url, preview]) =>
    [keyFor(url, config.site, config), preview]));
  const nodes = [], ids = new Map(), edges = [];
  function intern(href, base) {
    const key = keyFor(href, base, config);
    if (!key) return;
    if (!ids.has(key)) {
      ids.set(key, nodes.length);
      // A reference to a heading should open the page from its graph node.
      const dest = new URL(key);
      const node = { url: dest.origin === config.site ? dest.pathname + dest.search + dest.hash : key };
      if (overrides.has(key)) node.preview = overrides.get(key);
      nodes.push(node);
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
    for (const { href, editorial } of page.links) {
      const to = intern(href, page.base);
      if (to === undefined) continue;
      if (editorial && to !== id) targets.add(to);
    }
    for (const to of targets) edges.push([id, to]);
  }
  return { ...config, nodes, edges };
}
