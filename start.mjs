import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.png': 'image/png'
};

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, {Allow: 'GET, HEAD'}).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    let filename = path.resolve(root, name);
    const relative = path.relative(root, filename);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      response.writeHead(404).end();
      return;
    }
    let info = await stat(filename);
    if(info.isDirectory()){
      filename=path.join(filename,'index.html');
      info=await stat(filename);
    }
    if (!info.isFile()) {
      response.writeHead(404).end();
      return;
    }
    const body = request.method === 'GET' ? await readFile(filename) : undefined;
    response.writeHead(200, {
      'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
      'Content-Length': info.size
    }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    server.listen(0, '127.0.0.1');
  } else {
    console.error(error.message);
    process.exitCode = 1;
  }
});
server.on('listening', () => {
  console.log('flags is ready at http://127.0.0.1:' + server.address().port);
  console.log('Press Ctrl+C to stop.');
});
server.listen(port, '127.0.0.1');
