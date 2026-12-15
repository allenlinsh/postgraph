import { graphLabel } from './label.js';
import { embedGraph, centeredLayout, project, edgeGaps } from './geometry.js';
import { createOrbitFrame } from './orbit-frame.js';

export function renderOrbit(host, index, graph, ids, center, current) {
  const localIds = new Map(ids.map((id, i) => [id, i]));
  const adjacent = ids.map(id => new Set([...graph.adjacent[id]]
    .filter(other => localIds.has(other)).map(other => localIds.get(other))));
  const anchor = localIds.get(center) ?? null;
  const world = anchor === null ? embedGraph(adjacent) : centeredLayout(adjacent, anchor);
  const wrapper = createOrbitFrame(host);
  const scene = wrapper.querySelector('.pg-scene'), layer = wrapper.querySelector('.pg-nodes');
  const lines = wrapper.querySelector('.pg-edges g');
  const gaps = wrapper.querySelector('.pg-edges mask path');
  const edges = [];
  const initial = { yaw: anchor === null ? -.18 : 0, pitch: anchor === null ? .16 : 0, x: 0, y: 0, zoom: 1 };
  let camera = { ...initial }, mode = 'orbit', hovered = null, focused = null, frame = 0;
  let moving = false, settleTimer, highlighted = null;
  let transition = null;
  let scale = 1, width = 0, height = 0, portrait = false;
  let centerX = 0, centerY = 0, homeLabels;
  const depthRange = Math.max(1, ...world.map(p => Math.hypot(...p)));

  const points = ids.map((original, id) => {
    const node = index.nodes[original];
    const isReset = id === anchor && original === current;
    const title = graphLabel(node);
    const link = document.createElement(isReset ? 'button' : 'a');
    const dot = document.createElement('i'), label = document.createElement('span');
    if (isReset) {
      link.type = 'button';
      link.addEventListener('click', reset);
    } else {
      link.href = node.url;
    }
    link.className = 'pg-orbit-node';
    if (original === current) link.setAttribute('aria-current', 'page');
    if (id === anchor) link.dataset.pgCenter = '';
    link.draggable = false;
    link.setAttribute('aria-label', isReset ? 'Recenter graph on ' + title : title);
    const diameter = 6 + 2.8 * Math.log2(graph.mentions[original] + 1);
    dot.style.setProperty('--diameter', diameter + 'px');
    label.textContent = title;
    link.append(dot, label);
    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered = id;
      highlight();
    });
    link.addEventListener('pointerleave', () => { hovered = null; highlight(); });
    link.addEventListener('focus', () => {
      focused = id;
      if (link.matches(':focus-visible')) {
        const p = screenPoint(world[id]);
        if (p.x < 18 || p.x > width - 18 || p.y < 18 || p.y > height - 18) {
          if (transition) finishMotion();
          camera.x += width / 2 - p.x; camera.y += height / 2 - p.y;
          schedule();
        }
      }
      highlight();
    });
    link.addEventListener('blur', () => { focused = null; highlight(); });
    layer.append(link);
    return { id, link, label, searchText: [title, node.title, node.url].join(' ').toLowerCase(), w: 0, h: 0, side: 0, radius: diameter / 2 + 2 };
  });
  const labelOrder = [...points].sort((a, b) => Number(b.id === anchor) - Number(a.id === anchor) || graph.mentions[ids[b.id]] - graph.mentions[ids[a.id]] || a.id - b.id);
  for (const [a, neighbors] of adjacent.entries()) {
    for (const b of neighbors) {
      if (a >= b) continue;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      lines.append(line);
      edges.push({ a, b, line });
    }
  }

  const search = wrapper.querySelector('.pg-search');
  const toggle = search.querySelector('button');
  const input = search.querySelector('input');
  const status = search.querySelector('[role="status"]');
  let searchOrder = [];
  function measureSearchLabels() {
    for (const point of searchOrder) {
      point.searchWidth = point.label.offsetWidth;
      point.searchHeight = point.label.offsetHeight;
    }
  }
  function filterNodes() {
    const query = input.value.trim().toLowerCase();
    const matches = points.map(point => point.searchText.includes(query));
    searchOrder = query ? labelOrder.filter(point => matches[point.id]) : [];
    for (const { id, link } of points) {
      link.classList.toggle('pg-dimmed', !matches[id]);
      link.classList.toggle('pg-match', Boolean(query) && matches[id]);
    }
    measureSearchLabels();
    for (const { a, b, line } of edges) line.classList.toggle('pg-dimmed', !matches[a] && !matches[b]);
    const count = matches.filter(Boolean).length;
    status.textContent = query ? count + (count === 1 ? ' match' : ' matches') : '';
    schedule();
  }
  const graphFrame = wrapper.querySelector('.pg-graph-frame');
  let pointerOpened = false;
  function setSearchOpen(open, returnFocus = true) {
    search.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Close search' : 'Search graph';
    toggle.setAttribute('aria-label', toggle.title);
    input.disabled = !open;
    if (open) input.focus();
    else {
      input.value = '';
      filterNodes();
      if (returnFocus) toggle.focus();
    }
  }
  toggle.addEventListener('click', event => {
    pointerOpened = input.disabled && event.detail > 0;
    setSearchOpen(input.disabled);
  });
  graphFrame.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && pointerOpened && !input.disabled) setSearchOpen(false, false);
  });
  graphFrame.addEventListener('focusout', event => {
    if (!input.disabled && !graphFrame.contains(event.relatedTarget) && !graphFrame.matches(':hover')) {
      setSearchOpen(false, false);
    }
  });
  input.addEventListener('input', filterNodes);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !input.disabled) {
      event.preventDefault();
      setSearchOpen(false);
    }
  });

  function screenPoint(p, pose = camera) {
    const v = project(p, pose, portrait);
    return { x: width / 2 + pose.x + (v.x - centerX) * scale * pose.zoom,
      y: height / 2 + pose.y + (v.y - centerY) * scale * pose.zoom, z: v.z };
  }
  function fit() {
    width = scene.clientWidth; height = scene.clientHeight; portrait = width < height;
    if (!width || !height) return;
    const view = world.map(p => project(p, initial, portrait));
    const xs = view.map(p => p.x), ys = view.map(p => p.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    centerX = anchor === null ? (left + right) / 2 : 0;
    centerY = anchor === null ? (top + bottom) / 2 : 0;
    scale = Math.min(width * .84 / Math.max(.01, 2 * Math.max(right - centerX, centerX - left)),
      Math.max(1, height - 108) / Math.max(.01, 2 * Math.max(bottom - centerY, centerY - top)));
    for (const p of searchOrder) p.link.classList.remove('pg-match');
    for (const p of points) {
      p.w = Math.ceil(p.label.offsetWidth); p.h = Math.ceil(p.label.offsetHeight);
    }
    for (const p of searchOrder) p.link.classList.add('pg-match');
    measureSearchLabels();
    // A long label on one side can shift the visible bounds well past the outermost dot.
    const home = world.map(p => screenPoint(p, initial));
    homeLabels = layoutLabels(home, true);
    if (anchor !== null) { schedule(); return; }
    const boxes = home.map(({ x, y }, id) => {
      const r = points[id].radius;
      return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
    });
    for (const label of homeLabels) if (label) boxes.push(label.box);
    const midX = (Math.min(...boxes.map(b => b.x)) + Math.max(...boxes.map(b => b.x + b.w))) / 2;
    const midY = (Math.min(...boxes.map(b => b.y)) + Math.max(...boxes.map(b => b.y + b.h))) / 2;
    centerX += (midX - width / 2) / scale;
    centerY += (midY - height / 2) / scale;
    schedule();
  }
  function overlaps(a, b) {
    return a.x < b.x + b.w + 3 && a.x + a.w + 3 > b.x && a.y < b.y + b.h + 1 && a.y + a.h + 1 > b.y;
  }
  function highlight() {
    const active = moving ? null : (hovered ?? focused);
    if (highlighted === active) return;
    highlighted = active;
    scene.classList.toggle('has-active', active !== null);
    for (const { a, b, line } of edges) line.classList.toggle('hot', active === a || active === b);
    for (const { id, link } of points) {
      link.classList.toggle('here', id === active);
      link.classList.toggle('near', active !== null && adjacent[active].has(id));
    }
  }

  function layoutLabels(view, fresh = false, order = labelOrder) {
    const layout = Array(points.length).fill(null);
    const occupied = order.map(({ id }) => ({ x: view[id].x - 5, y: view[id].y - 5, w: 10, h: 10 }));
    const searching = order !== labelOrder;
    for (const point of order) {
      const { id } = point;
      const w = searching ? point.searchWidth : point.w;
      const h = searching ? point.searchHeight : point.h;
      const { x, y } = view[id];
      const aboveBelowX = searching ? Math.max(2 - x, Math.min(-w / 2, width - 2 - w - x)) : -w / 2;
      const candidates = [[11,-h/2],[-w-11,-h/2],[aboveBelowX,10],[aboveBelowX,-h-10]];
      const preferred = fresh ? 0 : point.side;
      const sides = [preferred, ...[0, 1, 2, 3].filter(side => side !== preferred)];
      for (const side of sides) {
        const [dx, dy] = candidates[side];
        const box = { x:x + dx, y:y + dy, w,h };
        if (box.x < 2 || box.x + w > width - 2 || box.y < 0 || box.y + h > height) continue;
        if (occupied.some(other => overlaps(box, other))) continue;
        occupied.push(box);
        layout[id] = { dx, dy, side, box };
        break;
      }
    }
    return layout;
  }
  function draw(time) {
    frame = 0;
    if (!homeLabels) return;
    if (transition) {
      const { from, to, start } = transition;
      const t = Math.max(0, (time - start) / 220);
      if (t >= 1) {
        camera = to;
        finishMotion();
      } else {
        const eased = 1 - (1 - t) ** 3;
        for (const key of Object.keys(to)) camera[key] = from[key] + (to[key] - from[key]) * eased;
        schedule();
      }
    }
    const view = world.map(p => screenPoint(p));
    for (const { a, b, line } of edges) {
      line.setAttribute('x1', view[a].x); line.setAttribute('y1', view[a].y);
      line.setAttribute('x2', view[b].x); line.setAttribute('y2', view[b].y);
      line.style.setProperty('--depth-opacity', .42 + .23 * (view[a].z + view[b].z) / (2 * depthRange));
    }
    for (const { id, link } of points) {
      const { x, y, z } = view[id];
      link.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      const depth = Math.round(100 + 70 * z / depthRange);
      link.style.zIndex = String(link.classList.contains('pg-match') ? depth + 200 : depth);
    }
    if (!moving || searchOrder.length) {
      const atHome = camera.x === 0 && camera.y === 0 && camera.zoom === 1 &&
        camera.yaw === initial.yaw && camera.pitch === initial.pitch;
      const layout = atHome ? homeLabels : layoutLabels(view);
      // Matches get their own collision pass above the muted layer, without moving the graph.
      const matching = searchOrder.length ? layoutLabels(view, true, searchOrder) : null;
      const reserved = matching?.filter(Boolean);
      for (const point of points) {
        const match = point.link.classList.contains('pg-match');
        let placement = match ? matching[point.id] : layout[point.id];
        if (!match && placement && reserved?.some(other => overlaps(placement.box, other.box))) placement = null;
        point.placement = placement;
        if (placement) {
          point.label.style.left = (13 + placement.dx) + 'px';
          point.label.style.top = (13 + placement.dy) + 'px';
          point.side = placement.side;
        }
        point.label.style.visibility = placement ? 'visible' : 'hidden';
      }
    }
    gaps.setAttribute('d', edgeGaps(points, view));
    const level = wrapper.querySelector('.pg-level'), percent = Math.round(100 * camera.zoom) + '%';
    if (level.value !== percent) level.value = percent;
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(draw); }
  function finishMotion() {
    transition = null;
    clearTimeout(settleTimer);
    moving = false;
    scene.classList.remove('moving', 'zooming');
    highlight();
    schedule();
  }
  function startMotion() {
    moving = true;
    scene.classList.add('moving');
    highlight();
    clearTimeout(settleTimer);
    if (!pointers.size && !transition) settleTimer = setTimeout(finishMotion, 140);
  }
  function animateTo(to) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      camera = to;
      finishMotion();
      return;
    }
    const from = { ...camera };
    // Reset takes the shortest turn even after several full orbits.
    const angle = from.yaw - to.yaw;
    from.yaw = to.yaw + Math.atan2(Math.sin(angle), Math.cos(angle));
    transition = { from, to, start: performance.now() };
    startMotion();
    schedule();
  }
  function zoomed(pose, factor, x = width / 2, y = height / 2) {
    const zoom = Math.min(4, Math.max(.45, pose.zoom * factor));
    const r = zoom / pose.zoom;
    return { ...pose, zoom, x: pose.x * r + (x - width / 2) * (1 - r),
      y: pose.y * r + (y - height / 2) * (1 - r) };
  }
  function stepZoom(factor) {
    scene.classList.add('zooming');
    animateTo(zoomed(transition?.to ?? camera, factor));
  }
  function zoomBy(factor, x, y) {
    transition = null;
    startMotion();
    scene.classList.add('zooming');
    camera = zoomed(camera, factor, x, y);
    schedule();
  }
  function move(dx, dy, pan) {
    transition = null;
    startMotion();
    if (pan) { camera.x += dx; camera.y += dy; }
    else { camera.yaw += dx * .008; camera.pitch = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, camera.pitch - dy * .008)); }
    schedule();
  }
  function reset() {
    hovered = focused = null;
    for (const point of points) point.side = 0;
    animateTo({ ...initial });
  }
  const modeButton = wrapper.querySelector('.pg-mode');
  modeButton.onclick = () => {
    mode = mode === 'orbit' ? 'pan' : 'orbit';
    const action = mode === 'orbit' ? 'Switch to pan' : 'Switch to orbit';
    modeButton.dataset.mode = mode;
    modeButton.setAttribute('aria-label', action);
    modeButton.title = (mode === 'orbit' ? 'Orbit active' : 'Pan active') + ' · ' + action;
    wrapper.querySelector('.pg-drag-action').textContent = mode;
    wrapper.querySelector('.pg-pan-hint').hidden = mode === 'pan';
  };
  wrapper.querySelector('.pg-reset').onclick = reset;
  wrapper.querySelector('.pg-in').onclick = () => stepZoom(1.25);
  wrapper.querySelector('.pg-out').onclick = () => stepZoom(1 / 1.25);

  const pointers = new Map();
  let moved = false, start = null;
  const midpoint = ([a,b]) => ({ x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.hypot(a.x-b.x,a.y-b.y) });
  scene.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (transition) finishMotion();
    const pos = { x:e.clientX, y:e.clientY };
    if (!pointers.size) { start = pos; moved = false; }
    pointers.set(e.pointerId, pos);
    // Capture on the original target to preserve a plain click on a note.
    e.target.setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointermove', e => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    const before = [...pointers.values()];
    const pos = { x:e.clientX, y:e.clientY };
    pointers.set(e.pointerId, pos);
    if (!moved && pointers.size === 1 && Math.hypot(pos.x-start.x,pos.y-start.y) < 4) return;
    moved = true;
    scene.classList.add('dragging');
    hovered = null;
    if (pointers.size === 1) move(pos.x-old.x, pos.y-old.y, e.shiftKey || mode === 'pan');
    if (pointers.size === 2) {
      const a = midpoint(before), b = midpoint([...pointers.values()]), r = scene.getBoundingClientRect();
      move(b.x-a.x,b.y-a.y,true);
      if (a.span && b.span) zoomBy(b.span/a.span,b.x-r.left,b.y-r.top);
    }
  });
  function release(e) {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    scene.classList.remove('dragging');
    if (moving) finishMotion();
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) scene.addEventListener(type, release);
  scene.addEventListener('click', e => { if (moved && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);
  scene.addEventListener('wheel', e => {
    e.preventDefault();
    const r = scene.getBoundingClientRect();
    const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
    zoomBy(Math.exp(-e.deltaY * units * .0018),e.clientX-r.left,e.clientY-r.top);
  }, { passive:false });
  scene.addEventListener('keydown', e => {
    const delta = { ArrowLeft:[-24,0], ArrowRight:[24,0], ArrowUp:[0,-24], ArrowDown:[0,24] }[e.key];
    if (delta) move(...delta, mode === 'pan' || e.shiftKey);
    else if (e.key === '+' || e.key === '=') stepZoom(1.25);
    else if (e.key === '-') stepZoom(.8);
    else if (e.key === '0') reset();
    else return;
    e.preventDefault();
  });
  highlight();
  const observer = new ResizeObserver(fit);
  observer.observe(scene);
  fit();
  document.fonts?.ready.then(() => { if (wrapper.isConnected) fit(); });
  return () => {
    observer.disconnect();
    clearTimeout(settleTimer);
    cancelAnimationFrame(frame);
    wrapper.remove();
  };
}
