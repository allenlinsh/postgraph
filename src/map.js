import { neighborhood } from './graph.js';
import { element } from './element.js';

const ns = 'http://www.w3.org/2000/svg';
function label(node) { return node.title || node.linkText || node.url.replace(/^https?:\/\//, ''); }

export function renderMap(host, index, graph, lookup, signal) {
  const global = host.hasAttribute('data-postgraph-global');
  const current = lookup(location.href);
  if (!graph.ids.length || (!global && (current == null || !graph.adjacent[current].size))) return;
  let center = global ? graph.ids[0] : current;
  const map = element('div', 'pg-map');
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const points = new Map();
  let ids;
  const controls = [];
  function arrange() {
    const width = map.clientWidth;
    if (!width) return;
    const cols = width < 520 ? 2 : 3;
    const rowHeight = width < 520 ? 112 : 100;
    const others = ids.slice(1);
    const top = Math.ceil(others.length / 2);
    const topRows = Math.ceil(top / cols);
    const rows = ids.length <= 2 ? 1 : topRows + 1 + Math.ceil((others.length - top) / cols);
    map.style.height = (rows * rowHeight + 16) + 'px';
    function position(id, fraction, row) {
      const point = points.get(id);
      point.x = Math.round(width * fraction);
      point.y = 21 + rowHeight * row;
      point.el.style.left = point.x + 'px';
      point.el.style.top = point.y + 'px';
      point.el.style.width = Math.max(40, Math.min(212, width / (ids.length <= 2 ? 2 : cols) - 10)) + 'px';
    }
    if (ids.length <= 2) {
      ids.forEach((id, i) => position(id, (i + 0.5) / ids.length, 0));
    } else {
      position(center, .5, topRows);
      for (const [group, row] of [[others.slice(0, top), 0], [others.slice(top), topRows + 1]]) {
        group.forEach((id, i) => {
          const column = i % cols, count = Math.min(cols, group.length - (i - column));
          position(id, (column + .5) / count, row + Math.floor(i / cols));
        });
      }
    }
    svg.replaceChildren();
    for (const [a, pa] of points) {
      for (const b of graph.adjacent[a]) {
        if (b <= a || !points.has(b)) continue;
        const pb = points.get(b), line = document.createElementNS(ns, 'line');
        for (const [attr, v] of Object.entries({ x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y })) line.setAttribute(attr, v);
        svg.append(line);
      }
    }
  }
  function highlight(id) {
    for (const [other, { el }] of points) {
      el.dataset.proximity = id == null ? '' : id === other ? 'here' : graph.adjacent[id].has(other) ? 'near' : 'far';
    }
  }
  function draw(all = false) {
    ids = all && graph.ids.length <= 9 ? [center, ...graph.ids.filter(id => id !== center)] : neighborhood(graph, center);
    points.clear();
    map.replaceChildren(svg);
    for (const id of ids) {
      const node = index.nodes[id];
      const link = element('a', 'pg-node');
      link.href = node.url;
      if (!global && id === current) link.setAttribute('aria-current', 'page');
      const dot = element('span', 'pg-dot');
      dot.style.width = (6 + Math.min(9, 3 * Math.log2(1 + graph.mentions[id]))) + 'px';
      link.append(dot, element('span', 'pg-label', label(node)));
      points.set(id, { el: link, x: 0, y: 0 });
      for (const event of ['pointerenter', 'focus']) link.addEventListener(event, () => highlight(id));
      for (const event of ['pointerleave', 'blur']) link.addEventListener(event, () => highlight(all ? null : center));
      map.append(link);
    }
    highlight(all ? null : center);
    arrange();
  }
  if (global && graph.ids.length > 9) {
    const input = element('input', 'pg-find');
    input.type = 'search';
    input.placeholder = 'Find a page';
    input.setAttribute('aria-label', input.placeholder);
    const results = element('div', 'pg-results');
    input.addEventListener('input', () => {
      const query = input.value.trim().toLowerCase();
      results.replaceChildren();
      if (!query) { center = graph.ids[0]; draw(true); return; }
      const matches = graph.ids.filter(id => label(index.nodes[id]).toLowerCase().includes(query)).slice(0, 9);
      if (!matches.length) results.textContent = 'No matching pages';
      for (const id of matches) {
        const button = element('button', '', label(index.nodes[id]));
        button.type = 'button';
        button.onclick = () => { center = id; draw(); points.get(id).el.focus(); };
        results.append(button);
      }
    }, { signal });
    controls.push(input, results);
    host.append(...controls);
  }
  host.append(map);
  host.hidden = false;
  draw(global);
  const observer = new ResizeObserver(arrange);
  observer.observe(map);
  signal.addEventListener('abort', () => { observer.disconnect(); map.remove(); controls.forEach(el => el.remove()); host.hidden = true; }, { once: true });
}
