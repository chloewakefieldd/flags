// Completion records are deliberately separate from spaced-repetition mastery.
const PREFIX='flags-game-result-v1:';
export const newRunId=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const key=(epoch,id)=>PREFIX+epoch+':'+id;
export function validResult(r,countries){
 const ids=new Set(countries.map(c=>c.id));
 return !!r&&typeof r.id==='string'&&/^[a-zA-Z0-9.-]{1,100}$/.test(r.id)&&['quiz','spot','aroundtheworld'].includes(r.game)&&typeof r.group==='string'&&r.group.length<=200&&count(r.at)&&r.at<=8640000000000000&&count(r.total)&&r.total>0&&r.total<=195&&count(r.correct)&&r.correct<=r.total&&count(r.mistakes)&&r.missed&&typeof r.missed==='object'&&!Array.isArray(r.missed)&&Object.entries(r.missed).every(([id,n])=>ids.has(id)&&count(n)&&n>0)&& (r.pairProgress===undefined||(r.game==='spot'&&r.pairProgress&&typeof r.pairProgress==='object'&&!Array.isArray(r.pairProgress)&&Object.entries(r.pairProgress).every(([key,targets])=>{const pair=key.split(':');return pair.length===2&&pair[0]<pair[1]&&pair.every(id=>ids.has(id))&&Array.isArray(targets)&&new Set(targets).size===targets.length&&targets.every(id=>pair.includes(id));})));
}
export function readGameResults(epoch,countries,storage){
 try{
  storage??=globalThis.localStorage;const prefix=PREFIX+epoch+':',out=[];
  for(let i=0;i<storage.length;i++){const k=storage.key(i);if(!k?.startsWith(prefix))continue;try{const r=JSON.parse(storage.getItem(k));if(validResult(r,countries))out.push(r);}catch{}}
  return out.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 }catch{return [];}
}
export function saveGameResult(epoch,result,countries,storage){
 try{storage??=globalThis.localStorage;if(!validResult(result,countries))return false;const k=key(epoch,result.id);if(!storage.getItem(k))storage.setItem(k,JSON.stringify(result));return true;}catch{return false;}
}
export function clearGameResults(epoch,storage){
 try{storage??=globalThis.localStorage;const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(PREFIX)&&(!epoch||!k.startsWith(PREFIX+epoch+':')))keys.push(k);}for(const k of keys)storage.removeItem(k);}catch{}
}
export function parseGameResults(value,countries){
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>10000||!value.every(r=>validResult(r,countries))||new Set(value.map(r=>r.id)).size!==value.length)throw Error('Invalid game results.');
 return value.map(({id,game,group,at,total,correct,mistakes,missed,pairProgress})=>({id,game,group,at,total,correct,mistakes,missed:{...missed},...(pairProgress?{pairProgress:Object.fromEntries(Object.entries(pairProgress).map(([key,targets])=>[key,[...targets]]))}:{})}));
}
export function quizResult(session,at=Date.now()){
 if(!session.completed||session.settings.clue==='study'||!session.roundToken||!session.examResults.length)return null;
 const total=session.visited.length;if(!total||session.examResults.length!==total)return null;
 const missed={};for(const r of session.examResults)if(!r.clean)missed[r.id]=(missed[r.id]??0)+1;
 const correct=session.examResults.filter(r=>r.clean).length;
 const modes=[...new Set(session.examResults.map(r=>r.question?.mode??session.mode))];
 const group=[session.settings.region,session.settings.clue,session.settings.practice,session.settings.difficulty,session.settings.spelling,modes.length===1?modes[0]:'mixed',session.kind??'quiz',total].join(' · ');
 return {id:session.roundToken,game:'quiz',group,at,total,correct,mistakes:total-correct,missed};
}
// Record only the answered portion of a comparison batch. Completed
// batches are saved at the final answer, before the next batch is generated.
export function spotResult(s,at=Date.now()){
 if(!s?.runId||!s.answers.length)return null;
 const missed={},pairProgress={};let correct=0,total=0;
 s.answers.forEach((answer,i)=>{
  if(answer===null)return;
  const q=s.deck[i],key=[...q.choices].sort().join(':');total++;
  const targets=pairProgress[key]??=[];
  if(q.target===answer){correct++;if(!targets.includes(answer))targets.push(answer);}
  else missed[q.target]=(missed[q.target]??0)+1;
 });
 return total?{id:s.runId,game:'spot',group:'Flag pairs',at,total,correct,mistakes:total-correct,missed,pairProgress}:null;
}
export function otherGameResult(kind,s,at=Date.now()){
 if(!s.runId)return null;
 if(kind==='spot'&&s.answers.length===s.deck.length)return spotResult(s,at);
 if(kind==='aroundtheworld'&&!s.queue.length&&!s.result){
  return {id:s.runId,game:kind,group:[s.region??'World',s.usedModes?.length===1?s.usedModes[0]:'Mixed answer modes'].join(' · '),at,total:s.claimed.length,correct:s.claimed.length,mistakes:s.misses,missed:s.missed??{}};
 }
 return null;
}
export function aroundResultRegion(record){return record.group.includes(' · ')?record.group.split(' · ')[0]:'World';}
export function bestResult(records,game,group){
 return records.filter(r=>r.game===game&&(group===undefined||r.group===group||(game==='aroundtheworld'&&'World · '+r.group===group))).reduce((best,r)=>!best||(game==='aroundtheworld'?r.mistakes<best.mistakes:r.correct/r.total>best.correct/best.total)?r:best,null);
}
export function missedCountries(records){
 const totals={};for(const r of records)for(const [id,n] of Object.entries(r.missed))totals[id]=(totals[id]??0)+n;
 return Object.entries(totals).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
