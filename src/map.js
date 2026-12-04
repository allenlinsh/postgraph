import { neighborhood } from './graph.js';
import { element } from './element.js';
import { graphLabel } from './label.js';
import { renderOrbit } from './orbit.js';

export function renderMap(host, index, graph, lookup, signal, options) {
  const centerUrl = host.dataset.postgraphCenter ?? options.center;
  const global = centerUrl == null && host.hasAttribute('data-postgraph-global');
  const current = lookup(location.href);
  const center = centerUrl == null ? current : lookup(centerUrl);
  if (!graph.ids.length || (!global && center == null)) return;

  const raw = host.dataset.postgraphMaxNeighbors ?? options.maxNeighbors ?? 8;
  const maxNeighbors = Number(raw);
  if (String(raw).trim() === '' || !Number.isSafeInteger(maxNeighbors) || maxNeighbors < 0) {
    throw new RangeError('maxNeighbors must be a nonnegative integer');
  }
  const limit = Math.min(maxNeighbors, graph.ids.length) + 1;
  const controls = [];
  let dispose;
  host.hidden = false;
  function show(focus) {
    dispose?.();
    const ids = focus == null
      ? [...graph.ids].sort((a, b) => a - b)
      : neighborhood(graph, focus, limit);
    dispose = renderOrbit(host, index, graph, ids, focus, current);
  }

  if (global && graph.ids.length > limit) {
    const input = element('input', 'pg-find');
    input.type = 'search';
    input.placeholder = 'Find a page';
    input.setAttribute('aria-label', input.placeholder);
    const results = element('div', 'pg-results');
    input.addEventListener('input', () => {
      const query = input.value.trim().toLowerCase();
      results.replaceChildren();
      if (!query) { show(graph.ids[0]); return; }
      const matches = graph.ids.filter(id => graphLabel(index.nodes[id]).toLowerCase().includes(query)).slice(0, 9);
      if (!matches.length) results.textContent = 'No matching pages';
      for (const id of matches) {
        const button = element('button', '', graphLabel(index.nodes[id]));
        button.type = 'button';
        button.onclick = () => {
          show(id);
          host.querySelector('[data-pg-center]').focus();
        };
        results.append(button);
      }
    }, { signal });
    controls.push(input, results);
    host.append(...controls);
    show(graph.ids[0]);
  } else {
    show(global ? null : center);
  }
  signal.addEventListener('abort', () => {
    dispose();
    controls.forEach(el => el.remove());
    host.hidden = true;
  }, { once: true });
}
