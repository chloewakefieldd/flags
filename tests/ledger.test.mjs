import test from 'node:test';
import assert from 'node:assert/strict';
import {openLedger,appendRound,ledgerStats,replaceLedger,clearObsoleteEvents} from '../src/storage/ledger.js';
import {emptyStats} from '../src/learning.js';
function storage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const event=(roundToken,id,now,country='fr')=>({roundToken,id,now,country,skill:'flag-type',result:{outcome:'correct',wrong:0,hints:0,switched:false,confusions:[]}});
test('independent tabs contribute distinct rounds, and a shared round is counted once',()=>{
 const store=storage(),a=openLedger(emptyStats(),store),b=openLedger(emptyStats(),store);
 assert.equal(a.epoch,b.epoch);
 assert.ok(appendRound(a.epoch,event('round-1','tab-a',1),store));
 assert.ok(appendRound(b.epoch,event('round-2','tab-b',2),store));
 assert.ok(appendRound(b.epoch,event('round-1','tab-b',3),store));
 assert.equal(ledgerStats(a,store).skills['flag-type'].fr.rounds,2);
});
test('reset changes epoch and stale tabs cannot restore old rounds',()=>{
 const store=storage(),a=openLedger(emptyStats(),store);
 appendRound(a.epoch,event('round-1','a',1),store);
 const b=replaceLedger(emptyStats(),store);clearObsoleteEvents(b.epoch,store);
 assert.equal(appendRound(a.epoch,event('round-2','a',2),store),false);
 assert.deepEqual(ledgerStats(b,store),emptyStats());
});
