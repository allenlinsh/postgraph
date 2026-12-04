# Postgraph

Postgraph turns links in published HTML into a small, clickable map for the end of a post. If two posts cite the same URL, readers can reach one from the other through that source. Nodes open the original destination. The browser uses native links and SVG lines and has no package dependencies.

## Astro

Install `@allenlinsh/postgraph` from npm once published, or install the archive produced by `npm pack`. Add the integration alongside your existing integrations.

```js
import { defineConfig } from 'astro/config';
import postgraph from '@allenlinsh/postgraph/astro';

export default defineConfig({
  site: 'https://example.org',
  integrations: [postgraph({ metadata: true })],
});
```

Use an `article` element or mark a content container with `data-postgraph-content`. Put the following in the layout. Use `data-postgraph-global` on the same section for a site overview. Include the script in a shared layout to enable previews on pages without a graph.

```astro
<section data-postgraph data-postgraph-ignore hidden aria-label="Explore related pages">
  <h2>Explore</h2>
</section>

<script>
  import { mountPostgraph } from '@allenlinsh/postgraph/browser';
  import '@allenlinsh/postgraph/style.css';
  const response = await fetch(import.meta.env.BASE_URL.replace(/\/$/, '') + '/postgraph.json');
  if (response.ok) mountPostgraph(await response.json());
</script>
```

The integration scans static HTML after each production build. In Astro dev it reads the rendered static routes on demand. Supply concrete `devPaths` for dynamic routes you want to index in dev. Published dynamic paths are discovered from the generated HTML.

## Other static sites

```js
import { buildIndex } from '@allenlinsh/postgraph';
import { writeFile } from 'node:fs/promises';

const index = buildIndex(pages, { site: 'https://example.org' });
await writeFile('dist/postgraph.json', JSON.stringify(index));
```

Each item in `pages` contains `url` and `html`. Import the same browser and CSS entry points in your frontend. `mountPostgraph(index)` returns a cleanup function.

## Index and display

- Only authored content links contribute edges. Shared layout links get previews. Mark shared elements inside an article with `data-postgraph-shared`. Generated graph markup uses `data-postgraph-ignore`.
- A distinct citing page counts once. Size scales logarithmically with incoming mentions. The current focus is ochre, immediate neighbors are amber, and more distant nodes are slate. The overview starts neutral.
- Local views show up to nine nodes across two hops. A shared source can bring a second article into view. The global view supports finding other pages once the index exceeds nine nodes. The JSON stores edges as pairs of integer indexes.
- Titles come from Open Graph, the page heading, or the HTML title. X status nodes use the opening line of the post description when available. The preview keeps the publisher’s title and description. A destination without metadata displays its URL. Preview metadata is inserted as plain text. Hover, keyboard focus, or touch and hold a link to preview it. Click or tap to follow it.
- Internal paths coalesce trailing slashes. Ordinary heading fragments and tracking parameters are removed from identity. Meaningful query parameters and hash routes are retained. Declare known external aliases with `hostAliases: { 'www.example.net': 'example.net' }` and slash equivalence with `slashHosts: ['example.net']`. The reader's inline link stays intact.
- Optional remote metadata reads HTTPS destinations from trusted, publisher-authored pages at build time. Successful records refresh after 14 days and persist through failed refreshes. Preserve `.postgraph/previews.json` between builds, or specify another `cacheFile`. Deployments can serve the resulting JSON as a static asset.
- The package has no service worker. The host site controls offline caching and the lifecycle of its pages.

## Develop

Use Node 22 or later. Run `npm ci`, `npm test`, then `npm pack --dry-run` to check the package contents.
