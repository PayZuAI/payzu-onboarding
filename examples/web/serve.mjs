// Serves this page and the built SDK (`../../packages/web/dist`) on one origin, the way an integrator's site would
// bundle the package. Run `yarn build` in `sdks/` first. `PORT` changes the port (default 4300).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';

const PORT = Number(process.env.PORT ?? 4300);
const PAGE_ROOT = import.meta.dirname;
const SDK_ROOT = join(PAGE_ROOT, '..', '..', 'packages', 'web', 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
};

const targetOf = (pathname) => {
  if (pathname.startsWith('/sdk/')) return { root: SDK_ROOT, inside: pathname.slice('/sdk/'.length) };
  return { root: PAGE_ROOT, inside: pathname === '/' ? 'index.html' : pathname.slice(1) };
};

// The route picks the root; a path that resolves outside it (`..`, encoded or not) is not served.
const fileOf = (pathname) => {
  const { root, inside } = targetOf(pathname);
  const file = resolve(root, inside);
  const offset = relative(root, file);
  if (offset === '' || offset.startsWith('..') || isAbsolute(offset)) return null;
  return file;
};

const pathnameOf = (url) => {
  try {
    return decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
};

createServer((request, response) => {
  const pathname = pathnameOf(request.url ?? '/');
  if (pathname === null) {
    response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('caminho inválido');
    return;
  }
  const file = fileOf(pathname);
  if (file === null || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('não encontrado');
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(PORT, () => {
  console.log(`página hospedeira em http://localhost:${PORT}/ (cadastre esta origem em allowedOrigins do tenant)`);
});
