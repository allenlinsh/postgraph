import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex, keyFor, readPage } from '../src/build/index.js';
import { enrich } from '../src/build/metadata.js';
import { graphOf, neighborhood } from '../src/graph.js';
import { centeredLayout, project, edgeGaps } from '../src/geometry.js';

test('edge gaps follow projected points and skip hidden labels', () => {
  const point = { id: 0, radius: 5, placement: { dx: 11, dy: -8, box: { w: 50, h: 16 } } };
  const draw = x => edgeGaps([point], [{ x, y: 30 }]);
  assert.match(draw(20), /^M15 30a.*M31 22h50v16h-50Z$/);
  assert.match(draw(80), /^M75 30a.*M91 22h50v16h-50Z$/);
  point.placement = null;
  assert.equal(draw(80).split('M').length, 2);
});

const config = { site: 'https://example.org', hostAliases: { 'www.makefireplace.com': 'makefireplace.com' } };
const x = 'https://x.com/user/status/1';
const post = (url, title, body) => ({ url, html: '<article><h1>' + title + '</h1>' + body + '</article><footer><a href="/contact">Contact</a></footer>' });
const a = href => '<a href="' + href + '">Link</a>';

test('canonical keys preserve distinct destinations, query identifiers and hash routers', () => {
  const key = h => keyFor(h, config.site + '/posts/a/', config);
  assert.equal(key('https://makefireplace.com/#about'), key('https://www.makefireplace.com?utm_source=x'));
  assert.notEqual(key('https://makefireplace.com/blog'), key('https://makefireplace.com'));
  assert.notEqual(key('https://makefireplace.com'), key(x));
  assert.equal(key('../b/?utm_source=x#summary'), key('/posts/b'));
  assert.notEqual(key('/watch?v=1'), key('/watch?v=2'));
  assert.notEqual(key('/#/one'), key('/#/two'));
  assert.notEqual(key('https://other.net/path'), key('https://other.net/path/'));
  assert.equal(key('mailto:abc@example.org'), null);
  assert.equal(key('javascript:alert(1)'), null);
});

test('two posts share one source; repeated same-post mentions count once; site chrome previews only', () => {
  const pages = [post('/a/', 'First', a(x) + a(x + '#abc') + a('#self')), post('/b/', 'Second', a(x))];
  const index = buildIndex(pages, config), graph = graphOf(index);
  const id = url => index.nodes.findIndex(n => n.url === url);
  assert.deepEqual(index.edges, [[id('/a/'), id(x)], [id('/b/'), id(x)]]);
  assert.deepEqual(neighborhood(graph, id('/a/')), [id('/a/'), id(x), id('/b/')]);
  assert.equal(graph.mentions[id(x)], 2);
  assert.ok(!graph.ids.includes(id('/contact')));
  assert.equal(index.nodes[id('/a/')].title, 'First');
});

test('compiled markup, metadata, quoted entities and editorial footer references', () => {
  const html = '<meta property="og:title" content="Research &amp; notes"><meta property="og:image" content="/cover.jpg"><article><nav>' + a('/shared') + '</nav><footer>' + a('/source') + '</footer><div data-postgraph-ignore>' + a('/cycle') + '</div></article>';
  const index = buildIndex([{ url: '/article/', html }], config);
  assert.equal(index.nodes[0].title, 'Research & notes');
  assert.equal(index.nodes[0].image, 'https://example.org/cover.jpg');
  assert.deepEqual(index.edges.map(([i, j]) => index.nodes[j].url), ['/source']);
  assert.ok(!index.nodes.some(n => n.url === '/cycle'));
});

test('bounded two-hop graph always keeps a visible path to the related article', () => {
  const links = Array.from({ length: 25 }, (_, i) => a('/source/' + i)).join('');
  const index = buildIndex([post('/a/', 'A', links), post('/b/', 'B', a('/source/9'))], config);
  const graph = graphOf(index), shown = neighborhood(graph, 0);
  assert.equal(shown.length, 9);
  assert.ok(shown.includes(index.nodes.findIndex(n => n.url === '/b/')));
  for (const id of shown) assert.ok(shown.some(other => graph.adjacent[id].has(other)));
});

test('local node budgets exclude the center and preserve a path to every visible page', () => {
  const pages = [
    post('/a/', 'A', a('/b/') + a('/c/')),
    post('/b/', 'B', a('/d/')),
    post('/c/', 'C', a('/d/')),
    post('/d/', 'D', a('/third-hop/'))
  ];
  const index = buildIndex(pages, config), graph = graphOf(index);
  const center = index.nodes.findIndex(n => n.url === '/a/');
  for (const budget of [0, 1, 2, 3, 8]) {
    const shown = neighborhood(graph, center, budget + 1);
    assert.equal(shown[0], center);
    assert.equal(shown.length, Math.min(budget + 1, 4));
    assert.equal(new Set(shown).size, shown.length);
    for (const id of shown.slice(1)) {
      assert.ok(graph.adjacent[center].has(id) || shown.some(via =>
        graph.adjacent[center].has(via) && graph.adjacent[via].has(id)));
    }
  }
});

test('an article stays at the rotation origin even when the root has a nonzero index', () => {
  const adjacent = [new Set([1, 2]), new Set([0]), new Set([0])];
  const layout = centeredLayout(adjacent, 1);
  assert.deepEqual(layout[1], [0, 0, 0]);
  assert.equal(new Set(layout.map(p => p.join(','))).size, 3);
  for (const portrait of [true, false]) {
    const p = project(layout[1], { yaw: .85, pitch: -.4 }, portrait);
    assert.equal(Math.hypot(p.x, p.y, p.z), 0);
  }
});

test('external metadata is reused on fresh builds and survives refresh failures', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'postgraph-'));
  const create = () => buildIndex([post('/a/', 'A', a(x))], config);
  let loads = 0;
  try {
    for (const now of [1, 2, 20 * 86400000]) {
      const index = create();
      await enrich(index, join(dir, 'cache.json'), { now, load: () => {
        loads++;
        if (loads > 1) throw new Error('offline');
        return { title: 'Source title' };
      } });
      assert.equal(index.nodes[1].title, 'Source title');
    }
    assert.equal(loads, 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('preview overrides follow canonical URLs and take priority over remote metadata', async () => {
  const { graphLabel } = await import('../src/label.js');
  const preview = { title: 'Example', description: 'A journal', image: '/cover.jpg', video: '/clip.mp4' };
  const index = buildIndex([post('/a/', 'A', a(x) + a('https://www.makefireplace.com/'))], {
    ...config, previews: { [x + '?utm_source=test']: preview, 'https://makefireplace.com': { title: 'Fireplace' },
      '/unused': { title: 'Unused' } }
  });
  assert.ok(!index.nodes.some(node => node.url === '/unused'));
  assert.equal(index.nodes[0].preview, undefined);
  assert.deepEqual(index.nodes[1].preview, preview);
  assert.equal(graphLabel({ ...index.nodes[1], description: 'Fetched post' }), 'Example');
  assert.equal(graphLabel({ ...index.nodes[2], siteName: 'Fetched site' }), 'Fireplace');
  assert.ok(!('previews' in index));
});

test('node labels use the destination metadata regardless of the citing anchor text', async () => {
  const { graphLabel } = await import('../src/label.js');
  const index = buildIndex([post('/a/', 'A', '<a href="' + x + '">Local nickname</a>')], config);
  const node = index.nodes.find(n => n.url === x);
  assert.equal(graphLabel(node), 'x.com/user/status/1');
  node.title = 'Author on X';
  node.description = 'Opening line from the post\n\nSecond paragraph.';
  assert.equal(graphLabel(node), 'Opening line from the post');
  assert.equal(graphLabel({ ...node, url: 'https://example.net/post' }), 'Author on X');
});

test('external homepages use site names while previews and deep links keep page titles', async () => {
  const { graphLabel } = await import('../src/label.js');
  const url = 'https://www.cargurus.com/';
  const title = 'Buy & Sell Cars | Millions Listed | CarGurus';
  const html = '<title>' + title + '</title><script type="application/ld+json">{bad}</script>' +
    '<script type="application/ld+json">{"@graph":[{"@type":"Corporation","name":"Company, Inc."},{"@type":"WebSite","name":"CarGurus"}]}</script>';
  const page = readPage(html, url);
  assert.equal(page.siteName, 'CarGurus');
  assert.equal(page.title, title);
  assert.equal(graphLabel(page), 'CarGurus');
  assert.equal(graphLabel({ url, title }), 'CarGurus');
  assert.equal(graphLabel({ ...page, url: url + 'news' }), title);
  assert.equal(graphLabel({ ...page, url: url + '?article=7' }), title);
  assert.equal(graphLabel({ ...page, page: true }), title);
  assert.equal(readPage('<meta property="og:site_name" content="Brand">' + html, url).siteName, 'Brand');
});

test('company and repository nodes shorten without stripping post titles', async () => {
  const { graphLabel } = await import('../src/label.js');
  for (const [url, title, expected] of [
    ['https://makefireplace.com/', 'Fireplace — Find your niche', 'Fireplace'],
    ['https://textfully.dev/', 'Textfully — The Open Source Twilio Alternative', 'Textfully'],
    ['https://github.com/allenlinsh/postgraph', 'GitHub - allenlinsh/postgraph: A static link graph', 'allenlinsh/postgraph'],
    ['https://github.com/allenlinsh/postgraph/pull/1', 'Add graph search · PR #1', 'Add graph search · PR #1'],
    ['https://github.com/features/actions', 'Automate workflows · GitHub', 'Automate workflows · GitHub'],
    ['https://makefireplace.com/blog/news', 'Fireplace — News from Boston', 'Fireplace — News from Boston'],
  ]) assert.equal(graphLabel({ url, title }), expected);
});
