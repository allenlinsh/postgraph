import { keyFor } from './url.js';
import { graphOf } from './graph.js';
import { renderMap } from './map.js';
import { previews } from './previews.js';

export function mountPostgraph(index, root = document, options = {}) {
  const controller = new AbortController(), graph = graphOf(index);
  const ids = new Map(index.nodes.map((node, id) => [keyFor(node.url, index.site, index), id]));
  function lookup(url) {
    const dest = new URL(url, location.href);
    const href = dest.origin === location.origin ? dest.pathname + dest.search + dest.hash : dest.href;
    return ids.get(keyFor(href, index.site, index));
  }
  for (const host of root.querySelectorAll('[data-postgraph]')) {
    renderMap(host, index, graph, lookup, controller.signal, options);
  }
  previews(root, index, lookup, controller.signal);
  return () => controller.abort();
}
