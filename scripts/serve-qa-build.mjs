// Serve exactly the QA-tested production artifact without installing Vite in every runner.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';

const root=resolve('dist');
const mime={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json',
  '.webmanifest':'application/manifest+json','.svg':'image/svg+xml',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain'
};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    let path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!path.startsWith(root+sep))throw Error('Outside document root');
    if((await stat(path)).isDirectory())path=resolve(path,'index.html');
    const data=await readFile(path);
    // Static production assets are immutable for the lifetime of this test server.
    // Keep the document and service-worker scripts revalidated; offline QA uses
    // its own disconnected origin and retains its original no-store policy.
    const cache=/\.(svg|png|webp|jpe?g|woff2?|css|json)$/.test(path)||pathname.startsWith('/assets/')?'public, max-age=3600':'no-cache';
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':cache});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404);res.end();}
});
server.listen(4173,'127.0.0.1',()=>console.log('QA production server ready'));
