import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { buildIndex } from '../../src/build/index.js';
import { notes } from './notes.mjs';

export const output = new URL('../../dist/orbit/', import.meta.url);
const local = name => new URL(name, import.meta.url);
const slug = title => title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const pages = [];

await mkdir(output, { recursive: true });
await cp(local('../../src'), new URL('src/', output), {
  recursive: true,
  filter: path => !path.endsWith('.d.ts') && !/(?:^|\/)(build|integrations)$/.test(path)
});
for (const asset of ['index.html', 'demo.css', 'orbit.js']) {
  await writeFile(new URL(asset, output), await readFile(local(asset)));
}

for (const [title, note] of Object.entries(notes)) {
  const url = '/notes/' + slug(title) + '/';
  const paragraph = escape(note).replaceAll(/\[([^\]]+)\]/g, (_, ref) => {
    if (!Object.hasOwn(notes, ref)) throw Error('Unknown note: ' + ref);
    return '<a href="/notes/' + slug(ref) + '/">' + ref + '</a>';
  });
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<link rel="stylesheet" href="/src/style.css"><link rel="stylesheet" href="/demo.css">
<main class="reading"><a href="/" data-postgraph-ignore>← Observing notes</a><article><h1>${title}</h1><p>${paragraph}</p></article>
<section data-postgraph data-postgraph-ignore hidden aria-label="Related notes"><h2>Explore</h2></section></main>
<script type="module">import {mountPostgraph} from '/src/browser.js'; mountPostgraph(await (await fetch('/postgraph.json')).json());</script></html>`;
  pages.push({ url, html });
  const dir = new URL('.' + url, output);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('index.html', dir), html);
}
const index = buildIndex(pages, { site: 'https://observing.example' });
await writeFile(new URL('postgraph.json', output), JSON.stringify(index));
console.log('Orbit demo:', pages.length, 'pages,', index.edges.length, 'citations.');
