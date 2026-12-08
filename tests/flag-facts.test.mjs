import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {flagFactSource} from '../src/flag-fact-sources.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const facts=JSON.parse(await readFile(new URL('../src/flag-facts.json',import.meta.url)));
test('every quiz country has a substantive flag fact and a source',()=>{
  assert.deepEqual(Object.keys(facts).sort(),countries.map(c=>c.id).sort());
  for(const {id,name} of countries){
    assert.equal(typeof facts[id],'string',name);
    assert.ok(facts[id].length>=65&&facts[id].length<=380,name+' readable length');
    assert.ok((facts[id].match(/[.!?](?:\s|$)/g)??[]).length>=2,name+' at least two sentences');
    const source=flagFactSource(id);
    assert.ok(source.label&&new URL(source.url).protocol==='https:',name+' source');
  }
});
test('historical flag variants are described explicitly',()=>{
  assert.match(facts.af,/former Islamic Republic/);
  assert.match(facts.af,/Since 2021/);
  assert.match(facts.sy,/three red stars/);
  assert.match(facts.sy,/2025/);
});
