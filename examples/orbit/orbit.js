import { mountPostgraph } from './src/browser.js';
const index = await (await fetch('./postgraph.json')).json();
mountPostgraph(index, document, { maxNeighbors: index.nodes.length - 1 });
const graph = document.querySelector('[data-postgraph]');
const pages = graph.querySelectorAll('.pg-orbit-node').length;
const edges = graph.querySelectorAll('.pg-edges line').length;
document.querySelector('#count').textContent = pages + ' pages · ' + edges + ' connections';
