import type {Stats,Entry,Attempts,Outcome} from './types.ts';
export interface DailyRecord {rounds:number;clean:number;mastered:number}
export type LearningHistory=Record<string,Record<string,DailyRecord>>;
const day=86400000;
const intervals=[0,1,3,7,14,30];
export const retentionLevel=(entry?:Entry)=>entry?.retentionLevel??0;
export const isDue=(entry?:Entry,now=Date.now())=>!!entry&&(!Number.isInteger(entry.retentionLevel)||entry.due<=now);
export function recordResult(stats:Stats,key:string,id:string,result:Attempts&{outcome:Outcome},now=Date.now()):Stats{
  const old:Entry=stats.skills[key]?.[id]??{rounds:0,first:0,wrong:0,hints:0,skipped:0,revealed:0,level:0,due:0,lastOutcome:'review'};
  const clean=result.outcome==='correct'&&!result.wrong&&!result.hints&&!result.switched;
  const level=clean?Math.min(5,old.level+1):Math.max(0,old.level-1);
  const previousRetention=retentionLevel(old);
  const dueReview=!Number.isInteger(old.retentionLevel)||old.due<=now;
  const retained=clean?(dueReview?Math.min(5,previousRetention+1):previousRetention):Math.max(0,previousRetention-1);
  const due=clean?(dueReview?now+intervals[retained]*day:old.due):now+10*60*1000;
  const confusions={...old.confusions};
  if(clean&&dueReview)for(const other of Object.keys(confusions)){
    if(--confusions[other]<=0)delete confusions[other];
  }
  for(const wrongId of result.confusions??[])if(wrongId!==id)confusions[wrongId]=(confusions[wrongId]||0)+1;
  const next:Entry={...old,confusions,rounds:old.rounds+1,first:old.first+Number(clean),wrong:old.wrong+result.wrong,hints:old.hints+result.hints,skipped:old.skipped+Number(result.outcome==='skip'),revealed:old.revealed+Number(result.outcome==='reveal'),level,retentionLevel:retained,due,lastOutcome:clean?'clean':'review'};
  const streak=clean?(stats.streak||0)+1:0;
  const entries={...stats.skills[key],[id]:next};
  const date=new Date(now).toISOString().slice(0,10);
  const days={...stats.history?.[key]};
  const previous=days[date]??{rounds:0,clean:0,mastered:0};
  days[date]={rounds:previous.rounds+1,clean:previous.clean+Number(clean),mastered:Object.values(entries).filter(e=>retentionLevel(e)>=4).length};
  // Bound daily history; legacy totals and retention remain independent.
  const dates=Object.keys(days).sort();
  for(const expired of dates.slice(0,Math.max(0,dates.length-366)))delete days[expired];
  return {skills:{...stats.skills,[key]:entries},streak,bestStreak:Math.max(stats.bestStreak||0,streak),history:{...stats.history,[key]:days}};
}
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function count(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;}
export function parseHistory(value:unknown,validSkills:Set<string>):LearningHistory|undefined{
  if(value===undefined)return undefined;
  if(!object(value))throw Error('Invalid learning history.');
  const history:LearningHistory={};
  for(const [skill,days] of Object.entries(value)){
    if(!validSkills.has(skill)||!object(days)||Object.keys(days).length>366)throw Error('Invalid learning history.');
    history[skill]={};
    for(const [date,record] of Object.entries(days)){
      const time=Date.parse(date+'T00:00:00Z');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date||!object(record)||!count(record.rounds)||!count(record.clean)||!count(record.mastered)||record.rounds===0||record.clean>record.rounds||record.mastered>195)throw Error('Invalid learning history.');
      history[skill][date]={rounds:record.rounds,clean:record.clean,mastered:record.mastered};
    }
  }
  return history;
}
