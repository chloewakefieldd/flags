import test from 'node:test';
import assert from 'node:assert/strict';
import {readRoute,routeURL,activeGameForRoute} from '../src/engine/routes.js';
const base='https://flags.chloewakefield.co.uk';
test('clean URLs round-trip, including GitHub Pages directory redirects',()=>{
 for(const route of ['home','practice','progress','explore','explore/gb','games/spot','games/aroundtheworld','challenge/abc_123-xyz']){
  const url=new URL(routeURL(route,base),base);
  assert.equal(url.hash,'');assert.equal(readRoute(url),route);
  if(route!=='home'){url.pathname+='/';assert.equal(readRoute(url),route);}
 }
 assert.equal(routeURL('practice',base+'/challenge?code=abc&qaSeed=0.2'),'/practice?qaSeed=0.2');
});
test('secondary pages retain their originating game, while the landing page clears it',()=>{
 assert.equal(activeGameForRoute('progress','games/spot'),'games/spot');
 assert.equal(activeGameForRoute('explore/gb','games/aroundtheworld'),'games/aroundtheworld');
 assert.equal(activeGameForRoute('practice','games/spot'),'practice');
 assert.equal(activeGameForRoute('home','practice'),null);
 assert.equal(activeGameForRoute('progress',null),null);
});
