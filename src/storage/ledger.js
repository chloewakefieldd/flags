import {recordResult} from '../engine/history.js';
export const LEDGER_KEY='flags-progress-ledger-v1';
const EVENT_PREFIX='flags-round-v1:',TAB_KEY='flags-tab-v1';
const makeId=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random();
export function readLedger(storage){
  try{const data=JSON.parse((storage??globalThis.localStorage).getItem(LEDGER_KEY)??'null');return data&&typeof data.epoch==='string'&&data.base?.skills?data:null;}catch{return null;}
}
export function openLedger(base,storage){
  const existing=readLedger(storage);
  if(existing)return existing;
  const fresh={epoch:'migration-v1',base};
  try{(storage??globalThis.localStorage).setItem(LEDGER_KEY,JSON.stringify(fresh));return readLedger(storage)??fresh;}catch{return fresh;}
}
export function replaceLedger(base,storage){
  const fresh={epoch:makeId(),base};
  try{(storage??globalThis.localStorage).setItem(LEDGER_KEY,JSON.stringify(fresh));return fresh;}catch{return null;}
}
export function appendRound(epoch,event,storage){
  try{
    storage??=globalThis.localStorage;
    if(readLedger(storage)?.epoch!==epoch)return false;
    // Unique writer IDs prevent simultaneous writes from replacing each other.
    // Replay deduplicates the same question token using the earliest outcome.
    storage.setItem(EVENT_PREFIX+epoch+':'+event.roundToken+':'+event.id,JSON.stringify(event));
    return true;
  }catch{return false;}
}
export function ledgerStats(ledger,storage=globalThis.localStorage){
  const prefix=EVENT_PREFIX+ledger.epoch+':',events=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(!key?.startsWith(prefix))continue;
    try{const e=JSON.parse(storage.getItem(key));if(e?.roundToken&&e.id&&typeof e.now==='number'&&e.result&&e.skill&&e.country)events.push(e);}catch{}
  }
  events.sort((a,b)=>a.now-b.now||a.id.localeCompare(b.id));
  const seen=new Set();let stats=ledger.base;
  for(const e of events){if(seen.has(e.roundToken))continue;seen.add(e.roundToken);stats=recordResult(stats,e.skill,e.country,e.result,e.now);}
  return stats;
}
export function isLedgerEvent(key){return key===null||key===LEDGER_KEY||key?.startsWith(EVENT_PREFIX);}
export function readTab(storage){try{return JSON.parse((storage??globalThis.sessionStorage).getItem(TAB_KEY)??'null');}catch{return null;}}
export function writeTab(data,storage){try{(storage??globalThis.sessionStorage).setItem(TAB_KEY,JSON.stringify(data));return true;}catch{return false;}}
export function clearObsoleteEvents(epoch,storage){
  try{storage??=globalThis.localStorage;const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(EVENT_PREFIX)&&!k.startsWith(EVENT_PREFIX+epoch+':'))keys.push(k);}for(const k of keys)storage.removeItem(k);}catch{}
}
