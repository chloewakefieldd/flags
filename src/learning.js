import {createRound} from './game.js';
import {recordResult,retentionLevel,isDue,parseHistory} from './engine/history.js';
export {recordResult,retentionLevel,isDue};
import {progressiveSkill,progressivePriority} from './engine/progression.js';

export const regions = {
  "Africa": "dz ao bj bw bf bi cv cm cf td km cg cd ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu ma mz na ne ng rw st sn sc sl so za ss sd tz tg tn ug zm zw",
  "Asia": "af am az bh bd bt bn kh cn cy ge in id ir iq il jp jo kz kw kg la lb my mv mn mm np kp om pk ps ph qa sa sg kr lk sy tj th tl tr tm ae uz vn ye",
  "Europe": "al ad at by be ba bg hr cz dk ee fi fr de gr hu is ie it lv li lt lu mt md mc me nl mk no pl pt ro ru sm rs sk si es se ch ua gb va",
  "North America": "ag bs bb bz ca cr cu dm do sv gd gt ht hn jm mx ni pa kn lc vc tt us",
  "South America": "ar bo br cl co ec gy py pe sr uy ve",
  "Oceania": "au fj ki mh fm nr nz pw pg ws sb to tv vu"
};
const regionById = Object.fromEntries(Object.entries(regions).flatMap(([region,ids])=>ids.split(' ').map(id=>[id,region])));
export const regionOf = id=>regionById[id];
export const defaultSettings = {clue:'both',region:'World',practice:'random',difficulty:'random',spelling:'exact',length:'all'};
export const clueNames = {both:'Flag and map',flag:'Flag only',map:'Map only',outline:'Country outline',reverse:'Select the flag',locate:'Find it on the map',mixed:'Mixed clues',progressive:'Progressive learning',worldlocate:'Find it on the world map',study:'Study (no guessing)'};
export const practiceNames = {random:'Random practice',adaptive:'Adaptive practice',complete:'All countries once',mistakes:'Review mistakes',exam:'Exam (one attempt)',confusions:'Confused countries'};
const allowed = {clue:Object.keys(clueNames),region:['World',...Object.keys(regions)],practice:Object.keys(practiceNames),difficulty:['random','similar'],spelling:['exact','flexible'],length:['all','10','20','50']};
export const storageKeys = {settings:'flags-learning-settings-v1',stats:'flags-learning-stats-v1',session:'flags-session-v1'};
export function readStored(key,fallback) {
  try {return JSON.parse(localStorage.getItem(key)) ?? fallback;} catch {return fallback;}
}
export function saveStored(key,value) {try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
export function loadSettings(saved=readStored(storageKeys.settings,{}),kind) {
  const settings=Object.fromEntries(Object.entries(defaultSettings).map(([key,value])=>[key,allowed[key].includes(saved?.[key])?saved[key]:value]));
  if(settings.clue==='study'&&!['random','complete'].includes(settings.practice))settings.practice='random';
  // Keep the internal daily limit, but remove legacy custom limits from all
  // ordinary practice. Exam length is the only user-configurable limit.
  if(kind==='daily')settings.length='10';
  else if(settings.practice!=='exam')settings.length='all';
  return settings;
}
export const forcedChoice = clue => clue === 'reverse' || clue === 'locate' || clue === 'worldlocate';
export const mixedClues=['flag','outline','map','reverse'];
export const dynamicClue=clue=>clue==='mixed'||clue==='progressive';
export const roundClues=clue=>clue==='mixed'?mixedClues:['both','flag','outline','map','reverse','locate','worldlocate'];
export const activeClue=s=>dynamicClue(s.settings.clue)?(s.round?.clue??'flag'):s.settings.clue;
export const quizClues=()=>Object.entries(clueNames).filter(([id])=>!['mixed','progressive','study'].includes(id));
export const normaliseSearch=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('en').replace(/[’‘]/g,"'");
export function validSpec(row, ids, clue) {
  return row && ids.has(row.target) && Array.isArray(row.choices) && row.choices.length === 4
    && new Set(row.choices).size === 4 && row.choices.includes(row.target)
    && row.choices.every(id => ids.has(id)) && ['choice','type'].includes(row.mode)
    && (dynamicClue(clue)?roundClues(clue).includes(row.clue):row.clue===undefined||row.clue===clue)
    && (!forcedChoice(row.clue??clue) || row.mode === 'choice');
}

export const skillKey=(settings,mode)=>(dynamicClue(settings.clue)?'flag':settings.clue==='study'?'both':settings.clue)+'-'+(forcedChoice(settings.clue)?'choice':mode);
export const sessionLimit=(settings,pool)=>settings.length && settings.length!=='all'?Math.min(Number(settings.length),pool.length):pool.length;
export const finiteSession=settings=>['complete','exam'].includes(settings.practice)||Boolean(settings.length&&settings.length!=='all');
export const eligible=(countries,settings)=>countries.filter(c=>settings.region==='World'||regionOf(c.id)===settings.region);
export const emptyStats=()=>({skills:{},streak:0,bestStreak:0});
export function loadStats(){
  const saved=readStored(storageKeys.stats,null);
  return saved && typeof saved==='object' && saved.skills && typeof saved.skills==='object' ? saved : emptyStats();
}
function mastery(entry){return retentionLevel(entry)>=4;}
export function summary(stats,key,pool){
  const entries=pool.map(c=>stats.skills[key]?.[c.id]).filter(Boolean);
  const rounds=entries.reduce((n,e)=>n+e.rounds,0);
  return {seen:entries.length,mastered:entries.filter(mastery).length,rounds,first:entries.reduce((n,e)=>n+e.first,0),review:entries.filter(e=>e.lastOutcome==='review').length,due:entries.filter(e=>isDue(e)).length};
}
const similarGroups=['td ro','id mc pl sg','ie ci it mx','au nz fj tv','nl lu ru sk si hr rs','no is dk fi se','co ec ve','gt hn ni sv','bh qa','gn ml sn cm','ng ne in','ma tn tr','at lv','de be','bd jp pw','ch to','cz ph','my us lr','ae kw ps jo sd','sa pk','am az','sl ga','cg cd'].map(s=>s.split(' '));
function similarity(target,c){
  const shared=similarGroups.some(g=>g.includes(target.id)&&g.includes(c.id));
  const lon=Math.abs(target.point[0]-c.point[0]);
  return (shared?1000:0)+(regionOf(target.id)===regionOf(c.id)?100:0)-Math.hypot(Math.min(lon,360-lon),target.point[1]-c.point[1])*.1;
}
function pick(list,random){return list[Math.floor(random()*list.length)];}
export function nextPracticeRound(countries,settings,stats,mode,visited=[],previousId,random=Math.random,now=Date.now(),previousClue,forcedTarget){
  if(settings.clue==='progressive'){
    const pool=eligible(countries,settings);
    if(finiteSession(settings)&&visited.length>=sessionLimit(settings,pool))return null;
    let candidates=finiteSession(settings)?pool.filter(c=>!visited.includes(c.id)):pool;
    if(candidates.length>1)candidates=candidates.filter(c=>c.id!==previousId);
    if(!candidates.length)return null;
    const ranked=candidates.map(target=>{const skill=progressiveSkill(stats,target.id,now);return {target,skill,priority:progressivePriority(stats,target.id,skill,now)};});
    const best=Math.max(...ranked.map(row=>row.priority));
    const {target,skill}=pick(ranked.filter(row=>row.priority===best),random);
    const round=nextPracticeRound(countries,{...settings,clue:skill.clue},stats,skill.mode,visited,previousId,random,now,undefined,target);
    return round?{...round,clue:skill.clue,mode:skill.mode}:null;
  }
  if(settings.clue==='mixed'){
    const pool=eligible(countries,settings);
    if(finiteSession(settings)&&visited.length>=sessionLimit(settings,pool))return null;
    let candidates=finiteSession(settings)?pool.filter(c=>!visited.includes(c.id)):pool;
    if(candidates.length>1)candidates=candidates.filter(c=>c.id!==previousId);
    if(!candidates.length)return null;
    const need=(c,clue)=>{
      const entry=stats.skills[skillKey({...settings,clue},forcedChoice(clue)?'choice':mode)]?.[c.id];
      if(!entry)return 5;
      return (isDue(entry,now)?6:0)+(entry.lastOutcome==='review'?9:0)+(5-retentionLevel(entry))*.5;
    };
    const weights=candidates.map(c=>Math.max(1,...mixedClues.map(clue=>need(c,clue))));
    let threshold=random()*weights.reduce((a,b)=>a+b,0);
    const target=candidates.find((_,i)=>(threshold-=weights[i])<0)??candidates.at(-1);
    const start=previousClue&&mixedClues.includes(previousClue)?(mixedClues.indexOf(previousClue)+1)%mixedClues.length:visited.length%mixedClues.length;
    const ordered=[...mixedClues.slice(start),...mixedClues.slice(0,start)];
    const clue=ordered.reduce((best,c)=>need(target,c)>need(target,best)?c:best,ordered[0]);
    const nextMode=forcedChoice(clue)?'choice':mode;
    const round=nextPracticeRound(countries,{...settings,clue},stats,nextMode,visited,previousId,random,now,undefined,target);
    return round?{...round,clue,mode:nextMode}:null;
  }
  const pool=eligible(countries,settings);
  const history=stats.skills[skillKey(settings,mode)]??{};
  let targets=pool;
  if(finiteSession(settings)){
    if(visited.length>=sessionLimit(settings,pool))return null;
    targets=pool.filter(c=>!visited.includes(c.id));
  }
  if(settings.practice==='mistakes'){
    const review=targets.filter(c=>history[c.id]?.lastOutcome==='review');
    if(review.length)targets=review;
  }
  if(settings.practice==='confusions'){
    const confused=targets.filter(c=>Object.keys(history[c.id]?.confusions??{}).length);
    if(confused.length)targets=confused;
  }
  if(!targets.length)return null;
  if(targets.length>1)targets=targets.filter(c=>c.id!==previousId);
  // Preserve the original seeded random algorithm for default settings.
  if(!forcedTarget && !finiteSession(settings) && settings.practice==='random' && settings.region==='World' && settings.difficulty==='random')return createRound(countries,previousId,random);
  let target;
  if(forcedTarget)target=forcedTarget;
  else if(settings.practice==='adaptive'){
    // Due reviews take precedence over new countries; extra practice is only
    // offered when both queues are empty. Early successes cannot advance retention.
    const dueTargets=targets.filter(c=>isDue(history[c.id],now));
    const newTargets=targets.filter(c=>!history[c.id]);
    if(dueTargets.length)targets=dueTargets;
    else if(newTargets.length)targets=newTargets;
    const weights=targets.map(c=>{
      const entry=history[c.id];
      if(!entry)return 5;
      return isDue(entry,now)?(entry.lastOutcome==='review'?9:6):Math.max(.25,2-retentionLevel(entry)*.35);
    });
    let threshold=random()*weights.reduce((a,b)=>a+b,0);
    target=targets.find((_,i)=>(threshold-=weights[i])<0)??targets.at(-1);
  }else target=pick(targets,random);
  let alternatives=pool.filter(c=>c.id!==target.id);
  const challenging=settings.difficulty==='similar'||settings.practice==='confusions';
  if(challenging){
    const rank=c=>10000*(history[target.id]?.confusions?.[c.id]||0)+similarity(target,c);
    alternatives.sort((a,b)=>rank(b)-rank(a));
  }
  const choices=[target];
  if(challenging){
    const known=alternatives.findIndex(c=>(history[target.id]?.confusions?.[c.id]||0)>0);
    if(known>=0)choices.push(alternatives.splice(known,1)[0]);
  }
  while(choices.length<4 && alternatives.length){
    const cap=challenging?Math.min(5,alternatives.length):alternatives.length;
    choices.push(alternatives.splice(Math.floor(random()*cap),1)[0]);
  }
  for(let i=choices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
  return {target,choices};
}
export function flexibleMatch(guess,name){
  const normalise=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('en').replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ');
  return normalise(guess)===normalise(name);
}

export function loadSession(countries,settings,mode,data=readStored(storageKeys.session,null)) {
  if(!data || !data.settings || Object.keys(defaultSettings).some(key=>key==='length'?loadSettings(data.settings,data.kind).length!==settings.length:(data.settings[key]??defaultSettings[key])!==settings[key]) || data.mode!==mode)return null;
  // A completed legacy short practice has no meaningful endpoint in the new
  // unlimited mode. Start a fresh round, preserving all ledger progress.
  if(data.completed&&!data.kind&&!finiteSession(settings)&&data.settings.length&&data.settings.length!=='all')return null;
  const pool=eligible(countries,settings), byId=new Map(pool.map(c=>[c.id,c]));
  if(!byId.has(data.target)||!Array.isArray(data.choices)||data.choices.length!==4||new Set(data.choices).size!==4||!data.choices.includes(data.target)||!data.choices.every(id=>byId.has(id)))return null;
  if(!Array.isArray(data.visited)||!data.visited.every(id=>byId.has(id))||!Number.isInteger(data.roundNumber)||data.roundNumber<1)return null;
  const int=n=>Number.isSafeInteger(n)&&n>=0;
  if(new Set(data.visited).size!==data.visited.length||typeof data.guess!=='string'||data.guess.length>1000||typeof data.completed!=='boolean'||![null,'correct','wrong','skip','reveal'].includes(data.outcome??null))return null;
  if(!data.attempts||!int(data.attempts.wrong)||!int(data.attempts.hints)||typeof data.attempts.switched!=='boolean'||(data.attempts.confusions!==undefined&&(!Array.isArray(data.attempts.confusions)||!data.attempts.confusions.every(id=>countries.some(c=>c.id===id)))))return null;
  if(!data.sessionResults||!['correct','skip','reveal','wrong'].every(k=>int(data.sessionResults[k]??0)))return null;
  if(!Array.isArray(data.examResults)||!data.examResults.every(r=>r&&byId.has(r.id)&&typeof r.name==='string'&&typeof r.answer==='string'&&['correct','wrong','skip','reveal'].includes(r.outcome)&&(r.clean===undefined||typeof r.clean==='boolean')&&(r.confusions===undefined||(Array.isArray(r.confusions)&&r.confusions.every(id=>countries.some(c=>c.id===id))))))return null;
  if(dynamicClue(settings.clue)&&(!roundClues(settings.clue).includes(data.roundClue)||(forcedChoice(data.roundClue)&&mode!=='choice')))return null;
  if(data.preferredMode!==undefined&&!['type','choice'].includes(data.preferredMode))return null;
  if(data.kind!==undefined&&!['daily','challenge','retry','pair','focus'].includes(data.kind))return null;
  if(['retry','challenge','pair','focus'].includes(data.kind)){
    const deck=data.deck;
    if(!Array.isArray(deck)||!deck.length||deck.length>pool.length||!deck.every(row=>validSpec(row,byId,settings.clue))
      ||new Set(deck.map(row=>row.target)).size!==deck.length||!deck[data.roundNumber-1]
      ||deck[data.roundNumber-1].target!==data.target||deck[data.roundNumber-1].mode!==mode||(dynamicClue(settings.clue)&&deck[data.roundNumber-1].clue!==data.roundClue)
      ||!data.visited.every((id,i)=>deck[i]?.target===id))return null;
    if(data.kind==='challenge'&&(deck.length!==10||settings.practice!=='exam'))return null;
  }else if(data.deck!==undefined)return null;
  if(!data.examResults.every(row=>!row.question || (row.question.target===row.id&&validSpec(row.question,byId,settings.clue))))return null;
  return {...data,round:{target:byId.get(data.target),choices:data.choices.map(id=>byId.get(id)),...(dynamicClue(settings.clue)?{clue:data.roundClue,mode}:{})}};
}

export function progressBackup(stats){return {format:'flags-progress',version:1,stats};}
export function parseProgressBackup(data,countries){
  if(data?.format!=='flags-progress'||data.version!==1||!data.stats||typeof data.stats!=='object')throw Error('Unrecognised progress file.');
  const source=data.stats, ids=new Set(countries.map(c=>c.id)), skills={};
  const int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  if(!source.skills||typeof source.skills!=='object'||Array.isArray(source.skills)||!int(source.streak)||!int(source.bestStreak)||source.streak>source.bestStreak)throw Error('Invalid progress totals.');
  const validSkills=new Set(quizClues().map(([clue])=>clue).flatMap(clue=>forcedChoice(clue)?[clue+'-choice']:[clue+'-type',clue+'-choice']));
  for(const [key,entries] of Object.entries(source.skills)){
    if(!validSkills.has(key)||!entries||typeof entries!=='object'||Array.isArray(entries))throw Error('Invalid skill.');
    skills[key]={};
    for(const [id,e] of Object.entries(entries)){
      if(!ids.has(id)||!e||typeof e!=='object'||!['rounds','first','wrong','hints','skipped','revealed','due'].every(field=>int(e[field]))||!int(e.level,5)||e.first>e.rounds||e.skipped+e.revealed>e.rounds||!['clean','review'].includes(e.lastOutcome))throw Error('Invalid country progress.');
      const confusions={};
      for(const [other,count] of Object.entries(e.confusions??{})){
        if(!ids.has(other)||other===id||!int(count))throw Error('Invalid confusion history.');
        confusions[other]=count;
      }
      if(e.retentionLevel!==undefined&&!int(e.retentionLevel,5))throw Error('Invalid retention level.');
      skills[key][id]={rounds:e.rounds,first:e.first,wrong:e.wrong,hints:e.hints,skipped:e.skipped,revealed:e.revealed,level:e.level,due:e.due,lastOutcome:e.lastOutcome,confusions,...(e.retentionLevel!==undefined?{retentionLevel:e.retentionLevel}:{})};
    }
  }
  const history=parseHistory(source.history,validSkills);
  return {skills,streak:source.streak,bestStreak:source.bestStreak,...(history!==undefined?{history}:{})};
}
