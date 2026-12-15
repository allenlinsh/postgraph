import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readPage } from './index.js';

const maxBytes = 256 * 1024;
const day = 86400000;

// Called only for URLs in publisher-authored HTML. Never expose a URL-fetch endpoint.
async function fetchPreview(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000),
    headers: { accept: 'text/html', 'user-agent': 'Postgraph/0.1 (link preview)' } });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
    await response.body?.cancel();
    return;
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let html = '', bytes = 0;
  try {
    while (bytes < maxBytes && !/<\/head\s*>/i.test(html)) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, maxBytes - bytes);
      html += decoder.decode(chunk, { stream: true });
      bytes += chunk.length;
    }
  } finally { await reader.cancel(); }
  const head = readPage(html + decoder.decode(), response.url);
  if (head.title || head.siteName) return { title: head.title, siteName: head.siteName, description: head.description, image: head.image };
}

export async function enrich(index, cacheFile, { load = fetchPreview, now = Date.now() } = {}) {
  let cache = {};
  try { cache = JSON.parse(await readFile(cacheFile, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  const next = {}, pending = index.nodes.filter(n => !n.page && n.url.startsWith('https://'));
  async function run() {
    while (pending.length) {
      const node = pending.pop();
      let entry = cache[node.url];
      if (!(entry?.retryAt > now)) {
        let metadata;
        try { metadata = await load(node.url); } catch { /* Keep the last successful record. */ }
        entry = { metadata: metadata ?? entry?.metadata, retryAt: now + (metadata ? 14 * day : day) };
      }
      next[node.url] = entry;
      Object.assign(node, entry.metadata);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, run));
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  const data = JSON.stringify(sorted, null, 2) + '\n';
  if (data !== JSON.stringify(cache, null, 2) + '\n') {
    await mkdir(dirname(cacheFile), { recursive: true });
    const temp = cacheFile + '.' + randomUUID() + '.tmp';
    await writeFile(temp, data);
    await rename(temp, cacheFile);
  }
  return index;
}
