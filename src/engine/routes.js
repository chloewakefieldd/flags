// Views are internal identifiers only. The browser address is always the root.
const gameRoutes=['practice','games/aroundtheworld','games/spot','games/friends','games/worldfriends'];
export const isGameRoute=route=>gameRoutes.includes(route)||/^games\/(friends|worldfriends)\/[A-HJ-NP-Z2-9]{6}$/.test(route);
export const gameRoute=game=>game==='quiz'?'practice':'games/'+game;
export const gameForRoute=route=>route==='games/worldfriends'||route?.startsWith('games/worldfriends/')?'worldfriends':route==='games/aroundtheworld'?'aroundtheworld':route==='games/spot'?'spot':(route==='games/friends'||route?.startsWith('games/friends/'))?'friends':'quiz';
export function readRoute(state=globalThis.history?.state,url=globalThis.location){
  // A shared invitation carries its payload once, then lives in history state.
  const params=new URLSearchParams(url?.search??''),room=params.get('room');
  if(/^[A-HJ-NP-Z2-9]{6}$/.test(room??''))return 'games/'+(params.get('game')==='world'?'worldfriends':'friends')+'/'+room;
  const code=params.get('code');
  if(code)return 'challenge/'+code;
  const view=state?.flagsView;
  if(typeof view==='string'&&(isGameRoute(view)||view==='home'||view==='progress'||view==='explore'||/^explore\/[a-z]{2}$/.test(view)||view.startsWith('challenge/')))return view;
  return 'home';
}
export function roomURL(code,base=globalThis.location.origin,kind='quiz'){
  const url=new URL('/',base);url.searchParams.set('room',code);if(kind==='world')url.searchParams.set('game','world');return url.href;
}
export function challengeURL(code,base=globalThis.location.origin){
  const url=new URL('/',base);
  url.searchParams.set('code',code);
  return url.href;
}
export function activeGameForRoute(route,previous=null){
  return isGameRoute(route)?route:route==='home'?null:isGameRoute(previous)?previous:null;
}
