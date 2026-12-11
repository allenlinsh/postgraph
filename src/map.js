import { neighborhood } from './graph.js';
import { renderOrbit } from './orbit.js';

export function renderMap(host, index, graph, lookup, signal, options) {
  const global = host.hasAttribute('data-postgraph-global');
  const centerUrl = host.dataset.postgraphCenter ?? options.center;
  const current = lookup(location.href);
  const center = centerUrl == null ? (global ? null : current) : lookup(centerUrl);
  if (!graph.ids.length || (!global && center == null)) return;

  const raw = host.dataset.postgraphMaxNeighbors ?? options.maxNeighbors ?? 8;
  const maxNeighbors = Number(raw);
  if (String(raw).trim() === '' || !Number.isSafeInteger(maxNeighbors) || maxNeighbors < 0) {
    throw new RangeError('maxNeighbors must be a nonnegative integer');
  }
  const limit = Math.min(maxNeighbors, graph.ids.length) + 1;
  const ids = global ? graph.ids : neighborhood(graph, center, limit);
  const focus = global && center == null && ids.length > limit ? graph.ids[0] : center;
  host.hidden = false;
  const dispose = renderOrbit(host, index, graph, ids, focus, current);
  signal.addEventListener('abort', () => {
    dispose();
    host.hidden = true;
  }, { once: true });
}
