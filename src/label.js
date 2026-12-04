// X uses its Open Graph title for the author and its description for the post.
const xStatus = /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:[\w]+\/status(?:es)?|i\/web\/status)\/\d+(?:[/?#]|$)/i;

export function graphLabel(node) {
  if (xStatus.test(node.url) && node.description?.trim()) {
    return node.description.trim().split(/[\r\n]/, 1)[0].trim();
  }
  return node.title || node.url.replace(/^https?:\/\//, '');
}
