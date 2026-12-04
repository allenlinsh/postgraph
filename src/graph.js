// Directed citations determine size. Both directions count for browsing.
export function graphOf(index) {
  const adjacent = index.nodes.map(() => new Set()), mentions = index.nodes.map(() => 0);
  for (const [a, b] of index.edges) {
    adjacent[a].add(b);
    adjacent[b].add(a);
    mentions[b]++;
  }
  const ids = index.nodes.map((_, i) => i).filter(i => index.nodes[i].article || adjacent[i].size);
  const rank = (a, b) => Number(!!index.nodes[b].article) - Number(!!index.nodes[a].article) ||
    mentions[b] - mentions[a] || index.nodes[a].url.localeCompare(index.nodes[b].url);
  ids.sort(rank);
  const articles = new Set(ids.filter(id => index.nodes[id].article));
  return { adjacent, mentions, ids, rank, articles };
}

export function neighborhood(graph, focus, limit = 9) {
  if (limit <= 1) return [focus];
  const direct = [...graph.adjacent[focus]].sort(graph.rank);
  if (limit === 2) return [focus, ...direct.slice(0, 1)];
  const nextFor = id => [...graph.adjacent[id]].filter(other => other !== focus && !graph.adjacent[focus].has(other));
  // If a source leads to another article, keep the connecting source in view.
  const bridge = direct.find(id => nextFor(id).some(other => graph.articles.has(other)));
  const first = direct.slice(0, limit - 1 - Number(bridge != null));
  if (bridge != null && first.length && !first.includes(bridge)) first[first.length - 1] = bridge;
  const second = [...new Set(first.flatMap(nextFor))].sort(graph.rank);
  return [focus, ...first, ...second.slice(0, limit - first.length - 1)];
}
