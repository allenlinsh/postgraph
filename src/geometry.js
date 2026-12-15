// Classical multidimensional scaling: pages a few links apart tend to end up close
// in space. Compute the three axes once for the small example graph.
export function embedGraph(adjacent) {
  const n = adjacent.length;
  if (n <= 1) return adjacent.map(() => [0, 0, 0]);
  let diameter = 0;
  const distances = adjacent.map((_, source) => {
    const d = Array(n).fill(Infinity), queue = [source];
    d[source] = 0;
    for (let i = 0; i < queue.length; i++) {
      for (const target of adjacent[queue[i]]) {
        if (Number.isFinite(d[target])) continue;
        d[target] = d[queue[i]] + 1;
        diameter = Math.max(diameter, d[target]);
        queue.push(target);
      }
    }
    return d;
  });
  const squares = distances.map(row => row.map(d => (Number.isFinite(d) ? d : diameter + 2) ** 2));
  const mean = row => row.reduce((a, b) => a + b, 0) / n;
  const rowMeans = squares.map(mean), grandMean = mean(rowMeans);
  const gram = squares.map((row, i) => row.map((d, j) => -.5 * (d - rowMeans[i] - rowMeans[j] + grandMean)));
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  // A diagonal shift orders eigenvectors by eigenvalue, including for non-Euclidean distances.
  const shift = Math.max(...gram.map(row => row.reduce((s, value) => s + Math.abs(value), 0)));
  const axes = [], coords = Array.from({ length: n }, () => [0, 0, 0]);
  for (let axis = 0; axis < Math.min(3, n - 1); axis++) {
    let v = gram.map((_, i) => Math.sin((i + 1) * (axis + 1) * 1.618));
    for (let step = 0; step < 120; step++) {
      const next = gram.map((row, i) => dot(row, v) + shift * v[i]);
      for (const prev of axes) {
        const component = dot(next, prev);
        for (let i = 0; i < n; i++) next[i] -= component * prev[i];
      }
      const norm = Math.hypot(...next);
      if (norm < 1e-10) break;
      v = next.map(value => value / norm);
    }
    axes.push(v);
    const scale = Math.sqrt(Math.max(0, dot(v, gram.map(row => dot(row, v)))));
    v.forEach((value, i) => { coords[i][axis] = value * scale; });
  }
  return coords;
}

export function project([a, b, z], camera, portrait) {
  const x = portrait ? b : a, y = portrait ? -a : b;
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const depth = z * cy - x * sy;
  return { x: x * cy + z * sy, y: y * cp - depth * sp, z: y * sp + depth * cp };
}

// Keep the central page at the 3D origin. Place direct links on the inner ring
// and group two-hop pages by their first visible neighbor on the outer ring.
export function centeredLayout(adjacent, center) {
  const points = adjacent.map(() => [0, 0, 0]);
  const direct = [...adjacent[center]].sort((a, b) => a - b);
  const order = new Map(direct.map((id, i) => [id, i]));
  const outer = adjacent.map((_, id) => id).filter(id => id !== center && !order.has(id));
  const parentOrder = id => Math.min(...[...adjacent[id]].filter(n => order.has(n)).map(n => order.get(n)));
  outer.sort((a, b) => parentOrder(a) - parentOrder(b) || a - b);
  function ring(ids, radius, offset) {
    ids.forEach((id, i) => {
      const angle = 2 * Math.PI * i / ids.length + offset;
      points[id] = [radius * Math.cos(angle), radius * Math.sin(angle), radius * .35 * Math.cos(2 * angle)];
    });
  }
  ring(direct, outer.length ? .54 : 1, -.42);
  ring(outer, 1, -.42 + Math.PI / Math.max(3, outer.length));
  return points;
}

// Cut only the edges, leaving the host background visible behind labels and dots.
export function edgeGaps(points, view) {
  let path = '';
  for (const { id, radius: r, placement } of points) {
    const { x, y } = view[id];
    path += `M${x-r} ${y}a${r} ${r} 0 1 1 ${2*r} 0a${r} ${r} 0 1 1 ${-2*r} 0Z`;
    if (placement) {
      const { dx, dy, box: { w, h } } = placement;
      path += `M${x+dx} ${y+dy}h${w}v${h}h${-w}Z`;
    }
  }
  return path;
}
