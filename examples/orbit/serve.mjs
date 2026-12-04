import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { output } from './build.mjs';

const root = fileURLToPath(output);
const port = Number(process.env.PORT ?? 4397);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + path, path.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(resolve(root) + sep)) throw new Error('Outside demo directory');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': (types[extname(file)] ?? 'text/plain') + '; charset=utf-8' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('Page not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Open http://127.0.0.1:' + port + '/'));
