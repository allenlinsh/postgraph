// Keys are for identity only. The original anchor always keeps its destination.
export function keyFor(href, base, config) {
  let url;
  try { url = new URL(href, base); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  const aliases = config.hostAliases ?? {};
  if (Object.hasOwn(aliases, url.hostname)) url.hostname = aliases[url.hostname];
  if (!/^#!?\//.test(url.hash)) url.hash = '';
  for (const name of [...url.searchParams.keys()]) {
    if (/^utm_/i.test(name) || ['fbclid', 'gclid'].includes(name)) url.searchParams.delete(name);
  }
  // Slash and www equivalence belong to the publisher. Preserve unknown routes.
  if (url.origin === new URL(config.site).origin || config.slashHosts?.includes(url.hostname)) {
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  }
  return url.href;
}
