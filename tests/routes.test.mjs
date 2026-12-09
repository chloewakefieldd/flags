import test from 'node:test';
import assert from 'node:assert/strict';
import {readRoute,challengeURL,activeGameForRoute} from '../src/engine/routes.js';
const base='https://flags.chloewakefield.co.uk/';
test('all views are restored from history state at the same root URL',()=>{
 const url=new URL(base);
 assert.equal(readRoute(null,url),'home');
 for(const view of ['home','practice','progress','explore','explore/gb','games/spot','games/aroundtheworld','games/friends','challenge/abc_123-xyz'])assert.equal(readRoute({flagsView:view},url),view);
 assert.equal(readRoute({flagsView:'unknown'},url),'home');
});
test('shared challenge links use only the root with an incoming code',()=>{
 const url=new URL(challengeURL('abc_123-xyz',base));
 assert.equal(url.pathname,'/');assert.equal(url.hash,'');assert.equal(readRoute(null,url),'challenge/abc_123-xyz');
 assert.equal(readRoute({flagsView:'practice'},url),'challenge/abc_123-xyz');
});
test('secondary pages retain their originating game, while the landing page clears it',()=>{
 assert.equal(activeGameForRoute('progress','games/spot'),'games/spot');
 assert.equal(activeGameForRoute('explore/gb','games/aroundtheworld'),'games/aroundtheworld');
 assert.equal(activeGameForRoute('practice','games/spot'),'practice');
 assert.equal(activeGameForRoute('home','practice'),null);
 assert.equal(activeGameForRoute('progress',null),null);
});
