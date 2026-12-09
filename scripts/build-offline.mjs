import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
async function walk(dir,prefix=''){
  const out=[];
  for(const item of await readdir(dir,{withFileTypes:true})){
    const relative=prefix+item.name;
    if(item.isDirectory())out.push(...await walk(join(dir,item.name),relative+'/'));
    else if(item.name!=='sw.js')out.push(relative);
  }
  return out;
}
const assets=(await walk('dist')).sort();
const hash=createHash('sha256');
hash.update(await readFile(new URL(import.meta.url)));
for(const asset of assets){hash.update(asset);hash.update(await readFile(join('dist',asset)));}
const cache='flags-offline-'+hash.digest('hex').slice(0,20);
const urls=assets.map(asset=>'/'+asset);
const worker=`
const CACHE=${JSON.stringify(cache)};
const ASSETS=${JSON.stringify(urls)};
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try{
    // Retry a transient network failure without accepting an incomplete inventory.
    for(let i=0;i<ASSETS.length;i+=12){
      const urls=ASSETS.slice(i,i+12);
      let failure;
      for(let attempt=0;attempt<3;attempt++){
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),10000);
        try{await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',signal:controller.signal})));failure=null;break;}
        catch(error){failure=error;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));}
        finally{clearTimeout(timer);}
      }
      if(failure)throw Error('Offline batch '+i+' failed: '+failure.message);
    }
    const html=await cache.match('/index.html');
    if(!html)throw Error('Missing offline document');
    await cache.put('/',html.clone());
  }catch(error){await caches.delete(CACHE);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(key=>key.startsWith('flags-offline-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  // Keep one coherent version until its replacement activates; don't mix HTML
  // and hashed JS from different deployments.
  if(req.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('/')).then(response=>response||fetch(req)));return;}
  if(ASSETS.includes(url.pathname))event.respondWith(caches.open(CACHE).then(cache=>cache.match(url.pathname)).then(response=>response||fetch(req)));
});
`;
await writeFile('dist/sw.js',worker);
// GitHub Pages serves real directory indexes for every navigable URL. The
// offline worker uses the cached root document for every navigation, so the
// identical route documents do not need to be included in its asset inventory.
const countries=JSON.parse(await readFile('src/countries.json','utf8'));
const html=await readFile('dist/index.html');
for(const route of ['practice','progress','explore','games/aroundtheworld','games/spot','challenge',...countries.map(c=>'explore/'+c.id)]){
  await mkdir(join('dist',route),{recursive:true});
  await writeFile(join('dist',route,'index.html'),html);
}
console.log('Prepared '+assets.length+' offline assets ('+cache+') and static route entry points');
