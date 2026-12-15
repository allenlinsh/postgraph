# Postgraph

Postgraph turns links in published HTML into a small, clickable map for the end of a post. If two posts cite the same URL, readers can reach one from the other through that source. Nodes open the original destination. The browser uses native links and SVG lines and has no package dependencies.

<img src="https://raw.githubusercontent.com/allenlinsh/postgraph/main/examples/orbit/preview.gif" width="760" alt="A graph of astrophotography notes rotates. The Focus node shows a preview and opens a note with its own graph of related pages.">

```sh
npm install postgraph
```

## Try the orbit demo

From a checkout, run `npm ci` and `npm run demo`, then open [Observing notes](http://127.0.0.1:4397/). The example indexes a collection of short astrophotography notes. Each line comes from a link in the text, and larger dots have more incoming citations.

Drag to rotate the graph in three dimensions. The first toolbar button switches between orbit and pan. Shift-drag also pans. Scroll to zoom, hover for a preview, and select a node to read the note. On a touchscreen, drag with one finger to orbit or use two fingers to pan and pinch. With the graph focused, use the arrow keys to move, Shift and arrows to pan, plus and minus to zoom, and zero to reset. When the center represents the current page, activating it also resets the view.

The example lives in `examples/orbit/`. Run `npm run demo:build` to generate a static site in `dist/orbit/`. Open a note to explore its neighborhood with the same controls.

## Astro

Add Postgraph to your Astro integrations.

```js
import { defineConfig } from 'astro/config';
import postgraph from 'postgraph/astro';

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
  import { mountPostgraph } from 'postgraph/browser';
  import 'postgraph/style.css';
  const response = await fetch(import.meta.env.BASE_URL.replace(/\/$/, '') + '/postgraph.json');
  if (response.ok) mountPostgraph(await response.json());
</script>
```

The integration scans static HTML after each production build. In Astro dev it reads the rendered static routes on demand. Supply concrete `devPaths` for dynamic routes you want to index in dev. Published dynamic paths are discovered from the generated HTML.

### Custom previews

Pass `previews` to `postgraph()` or `buildIndex()`. Keys use the same URL rules as the graph.

```js
previews: {
  "https://example.com/": { title: "Example", description: "An observing journal.", image: "/cover.jpg" }
}
```

The title sets both the node label and the preview heading. Only explicit descriptions appear. Use `image` for a picture or GIF, `null` to omit the fetched image, or `video` for a muted loop with the image as its poster. Reduced motion shows the poster alone.

## Other static sites

```js
import { buildIndex } from 'postgraph';
import { writeFile } from 'node:fs/promises';

const index = buildIndex(pages, { site: 'https://example.org' });
await writeFile('dist/postgraph.json', JSON.stringify(index));
```

Each item in `pages` contains `url` and `html`. Import the same browser and CSS entry points in your frontend. `mountPostgraph(index)` returns a cleanup function.

## Center a graph on a page

An article graph starts at the current URL and pivots around that node. By default it shows up to eight additional pages within two links. Set `data-postgraph-center` to display another indexed URL's neighborhood anywhere on the site.

```html
<section data-postgraph data-postgraph-center="/notes/focus/"
         data-postgraph-max-neighbors="4" hidden></section>
```

This displays up to five nodes including Focus. A limit of zero displays the center alone. The limit counts all other visible nodes across both hops. The graph includes a two-hop page only when its connecting neighbor is visible. To configure every graph in a document, pass `{ maxNeighbors: 4 }` as the third argument to `mountPostgraph(index, document, options)`. Per-section attributes take precedence.

## Index and display

- Only authored content links contribute edges. Shared layout links get previews. Mark shared elements inside an article with `data-postgraph-shared`. Generated graph markup uses `data-postgraph-ignore`.
- A distinct citing page counts once. Size scales logarithmically with incoming mentions. Nodes start neutral. Hovering or focusing a node highlights it and its immediate neighbors. Set `data-postgraph-center="/"` on a global graph to anchor the overview to the homepage.
- A shared source can bring a second article into view. The global view includes all graph nodes. Open the magnifier at the bottom left to dim nodes whose title and URL do not match. Escape clears and closes search. Article graphs search their visible neighborhood. The JSON stores edges as pairs of integer indexes.
- Titles come from Open Graph, the page heading, or the HTML title. X status nodes use the opening line of the post description when available. External homepage nodes use the published site name (Open Graph, WebSite structured data, or application name). When that is absent, a title segment matching the hostname can supply the label. GitHub repository nodes display `owner/repo`. Link previews show the domain, the same label as the graph, and an image when available. A destination without metadata displays its URL. Preview metadata is inserted as plain text. Hover, keyboard focus, or touch and hold a link to preview it. Click or tap to follow it.
- Internal paths coalesce trailing slashes. Ordinary heading fragments and tracking parameters are removed from identity. Meaningful query parameters and hash routes are retained. Declare known external aliases with `hostAliases: { 'www.example.net': 'example.net' }` and slash equivalence with `slashHosts: ['example.net']`. The reader's inline link stays intact.
- Optional remote metadata reads HTTPS destinations from trusted, publisher-authored pages at build time. Successful records refresh after 14 days and persist through failed refreshes. Preserve `.postgraph/previews.json` between builds, or specify another `cacheFile`. Deployments can serve the resulting JSON as a static asset.
- The package has no service worker. The host site controls offline caching and the lifecycle of its pages.

## Develop

Use Node 22 or later. Run `npm ci`, `npm test`, then `npm pack --dry-run` to check the package contents.
