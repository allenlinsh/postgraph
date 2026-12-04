import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex, keyFor } from '../src/build/index.js';
import { enrich } from '../src/build/metadata.js';
import { graphOf, neighborhood } from '../src/graph.js';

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
