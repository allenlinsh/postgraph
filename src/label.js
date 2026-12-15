// X uses its Open Graph title for the author and its description for the post.
const xStatus = /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:[\w]+\/status(?:es)?|i\/web\/status)\/\d+(?:[/?#]|$)/i;

export function graphLabel(node) {
  if (node.preview?.title?.trim()) return node.preview.title.trim();
  if (xStatus.test(node.url) && node.description?.trim()) {
    return node.description.trim().split(/[\r\n]/, 1)[0].trim();
  }
  const repo = node.url.match(/^https?:\/\/(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+)\/?$/i)?.[1];
  if (repo && (!node.title || node.title.toLowerCase().includes(repo.toLowerCase()))) return repo;
  if (!node.page && /^https?:\/\/[^/?#]+\/?$/i.test(node.url)) {
    if (node.siteName) return node.siteName;
    // Older cache entries and some publishers only provide a marketing title.
    const hostParts = new URL(node.url).hostname.replace(/-/g, '').replace(/^www\./, '').split('.').slice(0, -1);
    const parts = node.title?.split(/\s*(?:[|—–]|\s-\s)\s*/).map(part => part.trim()) ?? [];
    const brand = parts.find(part => {
      const name = part.toLowerCase().replace(/[\s-]/g, '');
      return hostParts.some(host => host === name || (name.length >= 4 && host.endsWith(name)));
    });
    if (brand) return brand;
  }
  return node.title || node.url.replace(/^https?:\/\//, '');
}
