import {recordResult,skillKey,finiteSession} from '../learning.js';
import type {Action,AnswerMode,Attempts,Restored,Results,Round,Session,Settings,Stats,StoredSession} from './types.ts';
const blankAttempts=():Attempts=>({wrong:0,hints:0,switched:false,confusions:[]});
const blankResults=():Results=>({correct:0,skip:0,reveal:0,wrong:0});
export function initialSession({settings,mode,stats,round,restored,roundToken}:{settings:Settings;mode:AnswerMode;stats:Stats;round:Round;restored?:Restored|null;roundToken:string}):Session{
  return {kind:restored?.kind,deck:restored?.deck,opponentScore:restored?.opponentScore,settings,mode:restored?.mode??round.mode??mode,preferredMode:restored?.preferredMode??mode,stats,round:restored?.round??round,visited:restored?.visited??[],completed:!!restored?.completed,roundNumber:restored?.roundNumber??1,roundKey:0,roundToken:restored?.roundToken??roundToken,sessionResults:{...blankResults(),...restored?.sessionResults},examResults:restored?.examResults??[],guess:restored?.guess??'',attempts:{...blankAttempts(),...restored?.attempts},outcome:restored?.outcome??null,feedback:restored?.outcome==='reveal'?'revealed':restored?.outcome==='correct'&&settings.practice!=='exam'?'correct':null,picked:restored?.outcome==='reveal'?restored.round.target.name:''};
}
export function serializeSession(s:Session):StoredSession{
  return {kind:s.kind,deck:s.deck,opponentScore:s.opponentScore,settings:s.settings,mode:s.mode,preferredMode:s.preferredMode,target:s.round.target.id,choices:s.round.choices.map(c=>c.id),roundClue:s.round.clue,visited:s.visited,completed:s.completed,sessionResults:s.sessionResults,examResults:s.examResults,roundNumber:s.roundNumber,roundToken:s.roundToken,guess:s.guess,attempts:s.attempts,outcome:s.outcome};
}
export function reduceSession(s:Session,a:Action):Session{
  if(a.type==='START')return {...initialSession({settings:a.settings,mode:a.mode,stats:s.stats,round:a.round,roundToken:a.roundToken,restored:a.restored}),...a.plan,roundKey:s.roundKey+1};
  if(a.type==='IMPORT')return {...s,stats:a.stats};
  if(a.type==='CLEAR')return s.roundToken===a.roundToken&&!s.outcome?{...s,feedback:null,picked:''}:s;
  if(a.type==='STUDY_NEXT'){
    if(s.settings.clue!=='study'||s.roundToken!==a.roundToken||s.completed)return s;
    const visited=finiteSession(s.settings)?[...s.visited,s.round.target.id]:s.visited;
    if(!a.round)return {...s,visited,completed:true};
    return {...s,visited,round:a.round,roundKey:s.roundKey+1,roundToken:a.nextToken,roundNumber:s.roundNumber+1};
  }
  if(a.type==='ADVANCE'){
    if(s.roundToken!==a.roundToken||!s.outcome||s.completed)return s;
    const visited=(s.deck || finiteSession(s.settings))?[...s.visited,s.round.target.id]:s.visited;
    if(!a.round)return {...s,visited,completed:true,feedback:null,picked:''};
    return {...s,visited,mode:s.deck?.[visited.length]?.mode??a.round.mode??s.mode,round:a.round,roundKey:s.roundKey+1,roundToken:a.nextToken,roundNumber:s.roundNumber+1,guess:'',feedback:null,picked:'',attempts:blankAttempts(),outcome:null};
  }
  if(s.completed||s.outcome||s.settings.clue==='study')return s;
  switch(a.type){
    case 'MODE':return s.mode===a.mode? s:{...s,mode:a.mode,preferredMode:a.mode,feedback:null,picked:'',attempts:{...s.attempts,switched:s.attempts.switched||!!(s.attempts.wrong||s.attempts.hints||s.guess)}};
    case 'GUESS':return {...s,guess:a.value,feedback:null};
    case 'EMPTY':return {...s,feedback:'empty'};
    case 'HINT':return {...s,attempts:{...s.attempts,hints:s.attempts.hints+1}};
    case 'WRONG':return {...s,picked:a.value,feedback:'incorrect',attempts:{...s.attempts,wrong:s.attempts.wrong+1,confusions:[...new Set([...s.attempts.confusions,...(a.confusedId?[a.confusedId]:[])])]}};
    case 'FINISH':{
      const attempts={...s.attempts,wrong:s.attempts.wrong+Number(a.outcome==='wrong'),confusions:[...new Set([...s.attempts.confusions,...(a.confusedId?[a.confusedId]:[])])]};
      const stats=recordResult(s.stats,skillKey({...s.settings,clue:s.round.clue??s.settings.clue},s.mode),s.round.target.id,{...attempts,outcome:a.outcome},a.now);
      const exam=s.settings.practice==='exam';
      const clean=a.outcome==='correct'&&!attempts.wrong&&!attempts.hints&&!attempts.switched;
      const question={target:s.round.target.id,choices:s.round.choices.map(c=>c.id),mode:s.mode,...(s.round.clue?{clue:s.round.clue}:{})};
      const result={id:s.round.target.id,name:s.round.target.name,question,answer:a.outcome==='skip'?'Skipped':a.outcome==='reveal'?'Revealed':a.value??'',outcome:a.outcome,clean,confusions:attempts.confusions};
      const examResults=[...(finiteSession(s.settings)||s.deck?s.examResults:s.examResults.slice(-9)),result];
      return {...s,attempts,stats,outcome:a.outcome,sessionResults:{...s.sessionResults,[a.outcome]:s.sessionResults[a.outcome]+1},examResults,feedback:exam?null:a.outcome==='reveal'?'revealed':a.outcome==='correct'?'correct':null,picked:a.outcome==='reveal'?s.round.target.name:a.value??'',guess:a.outcome==='reveal'?s.round.target.name:s.guess};
    }
    default:return s;
  }
}
