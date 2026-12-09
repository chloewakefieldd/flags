const gameRoutes=['practice','games/aroundtheworld','games/spot'];
export const isGameRoute=route=>gameRoutes.includes(route);
export const gameRoute=game=>game==='quiz'?'practice':'games/'+game;
export const gameForRoute=route=>route==='games/aroundtheworld'?'aroundtheworld':route==='games/spot'?'spot':'quiz';
export function readRoute(url=globalThis.location){
  const path=url.pathname.replace(/^\/+|\/+$/g,'');
  if(path==='challenge'){
    const code=new URLSearchParams(url.search).get('code')??'';
    return 'challenge/'+code;
  }
  if(isGameRoute(path)||path==='progress'||path==='explore'||/^explore\/[a-z]{2}$/.test(path))return path;
  return 'home';
}
export function routeURL(route,base=globalThis.location.href){
  const url=new URL(base);
  url.hash='';url.searchParams.delete('code');
  if(route.startsWith('challenge/')){
    url.pathname='/challenge';url.searchParams.set('code',route.slice(10));
  }else url.pathname=route==='home'?'/':'/'+route;
  return url.pathname+url.search;
}
export function activeGameForRoute(route,previous=null){
  return isGameRoute(route)?route:route==='home'?null:isGameRoute(previous)?previous:null;
}
