// X uses its Open Graph title for the author and its description for the post.
const xStatus = /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:[\w]+\/status(?:es)?|i\/web\/status)\/\d+(?:[/?#]|$)/i;

export function graphLabel(node) {
  if (xStatus.test(node.url) && node.description?.trim()) {
    return node.description.trim().split(/[\r\n]/, 1)[0].trim();
  }
  if (!node.page && /^https?:\/\/[^/?#]+\/?$/i.test(node.url)) {
    if (node.siteName) return node.siteName;
    // Older cache entries and some publishers only provide a marketing title.
    const hostParts = new URL(node.url).hostname.replace(/^www\./, '').split('.').slice(0, -1);
    const brand = node.title?.split(/\s*(?:[|—–]|\s-\s)\s*/).map(part => part.trim())
      .find(part => part && hostParts.some(host => host.replace(/-/g, '') === part.toLowerCase().replace(/[\s-]/g, '')));
    if (brand) return brand;
  }
  return node.title || node.url.replace(/^https?:\/\//, '');
}
