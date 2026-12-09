import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {flagFactSource} from '../src/flag-fact-sources.js';
import {createFlagFactRotation,factsPerCountry,flagFactRotationKey} from '../src/engine/flag-fact-rotation.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const facts=JSON.parse(await readFile(new URL('../src/flag-facts.json',import.meta.url)));
test('every quiz country has distinct sourced symbolism, history and design facts',()=>{
  assert.deepEqual(Object.keys(facts).sort(),countries.map(c=>c.id).sort());
  for(const {id,name} of countries){
    const entries=facts[id];
    assert.equal(entries.length,factsPerCountry,name+' has the expected number of facts');
    assert.deepEqual(entries.slice(3).map(f=>f.topic),['Capital','Country size','Geography'],name);
    assert.equal(new Set(entries.map(f=>f.text)).size,entries.length,name+' no duplicated facts');
    assert.deepEqual(entries.slice(0,3).map(f=>f.topic),['Symbolism','Flag history','Design details'],name);
    for(const fact of entries){
      assert.equal(typeof fact.text,'string',name);
      assert.ok(fact.text.length>=45&&fact.text.length<=400,name+' readable length');
      const source=flagFactSource(fact.source);
      assert.ok(source?.label&&new URL(source.url).protocol==='https:',name+' source');
    }
  }
});
test('historical flag variants are described explicitly',()=>{
  assert.match(facts.af[0].text,/former Islamic Republic/);
  assert.match(facts.af[0].text,/Since 2021/);
  assert.match(facts.sy[0].text,/three red stars/);
  assert.match(facts.sy[0].text,/2025/);
});
test('flag facts rotate independently and persist without repeats until wrapping',()=>{
  const data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const rotation=createFlagFactRotation(storage);
  assert.deepEqual([rotation.next('jm',3),rotation.next('jm',3),rotation.next('au',3)],[0,1,0]);
  const reloaded=createFlagFactRotation(storage);
  assert.equal(reloaded.last('jm',3),1);
  assert.equal(reloaded.next('jm',3),2);
  assert.equal(reloaded.next('jm',3),0);
  assert.equal(reloaded.next('au',3),1);
  reloaded.clear();assert.equal(data.has(flagFactRotationKey),false);assert.equal(reloaded.next('jm',3),0);
});
test('unavailable or malformed storage cannot break flag fact rotation',()=>{
  const rotation=createFlagFactRotation({getItem:()=>'{broken',setItem:()=>{throw Error('blocked')},removeItem:()=>{throw Error('blocked')}});
  assert.deepEqual([rotation.next('jm',3),rotation.next('jm',3),rotation.next('jm',3)],[0,1,2]);
  rotation.clear();assert.equal(rotation.next('jm',3),0);
});
