import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {regions,regionOf,defaultSettings,emptyStats,eligible,nextPracticeRound,recordResult,summary,flexibleMatch} from '../src/learning.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
test('every country has exactly one region',()=>{
  const ids=Object.values(regions).flatMap(s=>s.split(' '));
  assert.equal(ids.length,195);assert.equal(new Set(ids).size,195);
  assert.ok(countries.every(c=>regionOf(c.id)));
});
test('completion has no repeated targets and regional choices',()=>{
  const settings={...defaultSettings,region:'Oceania',practice:'complete'};
  const visited=[];
  let round;
  while(round=nextPracticeRound(countries,settings,emptyStats(),'type',visited,visited.at(-1),()=>.4)){
    assert.ok(!visited.includes(round.target.id));assert.equal(round.choices.length,4);
    assert.equal(new Set(round.choices.map(c=>c.id)).size,4);
    assert.ok(round.choices.every(c=>regionOf(c.id)==='Oceania'));
    visited.push(round.target.id);
  }
  assert.equal(visited.length,eligible(countries,settings).length);
});
test('review and mastery are per skill; assisted outcomes cannot increase mastery',()=>{
  let stats=emptyStats();
  const clean={outcome:'correct',wrong:0,hints:0,switched:false};
  for(let i=0;i<4;i++)stats=recordResult(stats,'flag-type','fr',clean,0);
  assert.equal(summary(stats,'flag-type',countries).mastered,1);
  assert.equal(summary(stats,'map-type',countries).seen,0);
  stats=recordResult(stats,'flag-type','fr',{...clean,hints:1},0);
  assert.equal(summary(stats,'flag-type',countries).mastered,0);
  const round=nextPracticeRound(countries,{...defaultSettings,clue:'flag',practice:'mistakes'},stats,'type');
  assert.equal(round.target.id,'fr');
});
test('flexible spelling is optional and does not accept different country names',()=>{
  assert.ok(flexibleMatch(" cote d’ivoire ","Côte d'Ivoire"));
  assert.ok(!flexibleMatch('Congo','Democratic Republic of the Congo'));
});
test('adaptive selection and difficult alternatives contain distinct countries',()=>{
  const settings={...defaultSettings,practice:'adaptive',difficulty:'similar'};
  const r=nextPracticeRound(countries,settings,emptyStats(),'choice',[],'fr',()=>.1);
  assert.notEqual(r.target.id,'fr');assert.equal(new Set(r.choices.map(c=>c.id)).size,4);
});
