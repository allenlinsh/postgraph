import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, relative, resolve, sep } from 'node:path';
import { buildIndex } from '../../build/index.js';
import { enrich } from '../../build/metadata.js';

async function* htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(path);
    else if (e.name.endsWith('.html') && !['404.html', '500.html'].includes(e.name)) yield path;
  }
}

export default function postgraph({ hostAliases, slashHosts, previews, metadata = false,
  cacheFile = '.postgraph/previews.json', devPaths = [] } = {}) {
  let config, paths = [], snapshot;
  function invalidate() { snapshot = undefined; }
  async function index(pages) {
    const result = buildIndex(pages, { site: config.site, hostAliases, slashHosts, previews });
    if (metadata) await enrich(result, resolve(fileURLToPath(config.root), cacheFile));
    return JSON.stringify(result);
  }
  return { name: 'postgraph', hooks: {
    'astro:config:done': ({ config: resolved }) => {
      config = resolved;
      if (!config.site) throw new Error('Postgraph requires the published URL in Astro’s site option.');
    },
    'astro:routes:resolved': ({ routes }) => {
      paths = routes.filter(r => r.type === 'page' && r.pathname && r.origin === 'project')
        .map(r => r.pathname).filter(p => !['/404', '/500'].includes(p));
      invalidate();
    },
    'astro:server:setup': ({ server }) => {
      server.watcher.on('all', (_event, file) => {
        if (/\.(astro|mdx?|html|[cm]?[jt]sx?|json)$/.test(file) && !file.includes('.postgraph') && !file.includes('/.astro/')) invalidate();
      });
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== config.base.replace(/\/$/, '') + '/postgraph.json') return next();
        try {
          snapshot ??= (async () => {
            const pages = [];
            // The request socket remains available after a Vite config hot restart.
            const port = req.socket.localPort;
            const hostname = req.socket.localAddress?.includes(':') ? '[::1]' : '127.0.0.1';
            for (const path of new Set([...paths, ...devPaths])) {
              const url = config.base.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
              const response = await fetch('http://' + hostname + ':' + port + url);
              if (response.ok) pages.push({ url, html: await response.text() });
            }
            return index(pages);
          })();
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'no-store');
          res.end(await snapshot);
        } catch (error) { invalidate(); next(error); }
      });
    },
    'astro:build:done': async ({ dir }) => {
      const root = fileURLToPath(dir), pages = [];
      for await (const file of htmlFiles(root)) {
        const path = relative(root, file).split(sep).join('/').replace(/(^|\/)index\.html$/, '$1');
        const url = config.base.replace(/\/$/, '') + '/' + path;
        pages.push({ url, html: await readFile(file, 'utf8') });
      }
      await writeFile(join(root, 'postgraph.json'), await index(pages));
    }
  }};
}
