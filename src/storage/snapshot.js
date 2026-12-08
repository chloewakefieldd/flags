export const SNAPSHOT_KEY='flags-app-v2';
const DRAFT_KEY='flags-draft-v2';
export function readSnapshot(storage){
  try{const data=JSON.parse((storage??globalThis.localStorage).getItem(SNAPSHOT_KEY));return data?.version===2&&data.session&&data.stats?data:null;}catch{return null;}
}
export function writeSnapshot(session,stats,storage){
  try{(storage??globalThis.localStorage).setItem(SNAPSHOT_KEY,JSON.stringify({version:2,session,stats}));return true;}catch{return false;}
}
export function readDraft(session,storage){
  try{const data=JSON.parse((storage??globalThis.localStorage).getItem(DRAFT_KEY));return session?.roundToken&&data?.roundToken===session.roundToken&&typeof data.guess==='string'?data.guess.slice(0,1000):null;}catch{return null;}
}
export function writeDraft(roundToken,guess,storage){
  try{(storage??globalThis.localStorage).setItem(DRAFT_KEY,JSON.stringify({roundToken,guess}));return true;}catch{return false;}
}
