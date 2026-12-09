import {preloadCountryOutline} from '../SatelliteMap';

// Cache decoded assets, not a list of future questions. All requests are
// independent of the server deck and answer order.
const images=new Map();
function imageReady(url){
  if(images.has(url))return images.get(url).ready;
  const image=new Image();
  const ready=new Promise(resolve=>{
    image.onload=()=>{image.onload=image.onerror=null;Promise.resolve(typeof image.decode==='function'?image.decode():undefined).then(()=>resolve(true),()=>resolve(false));};
    image.onerror=()=>{image.onload=image.onerror=null;resolve(false);};
    image.src=url;
  }).then(ok=>{if(!ok&&images.get(url)?.image===image)images.delete(url);return ok;});
  images.set(url,{image,ready});
  return ready;
}
const flag=id=>imageReady('/flags/'+id+'.svg');
const map=()=>imageReady('/geography/earth.webp');
const outline=id=>preloadCountryOutline(id).then(Boolean,()=>false);
export function warmQuizAssets(countries){
  let stopped=false,index=0;
  // The single raster is shared by every map. At most six country assets
  // are worked on concurrently so a cold room doesn't flood the network.
  void map();
  const tasks=countries.flatMap(c=>[()=>flag(c.id),()=>outline(c.id)]);
  async function work(){
    while(!stopped&&index<tasks.length)await tasks[index++]();
  }
  for(let i=0;i<6;i++)void work();
  return ()=>{stopped=true;};
}
export function questionAssetsReady(q){
  const tasks=[];
  if(q.clue==='flag'||q.clue==='both')tasks.push(flag(q.target));
  if(q.clue==='map'||q.clue==='both')tasks.push(map(),outline(q.target));
  if(q.clue==='reverse')tasks.push(...q.choices.map(flag));
  // The regional picker uses its own region-wide outline loader.
  if(q.clue==='locate')return Promise.resolve(false);
  return Promise.all(tasks).then(results=>results.every(Boolean));
}
