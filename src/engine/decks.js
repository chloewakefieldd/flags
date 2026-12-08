import {defaultSettings, eligible, validSpec, loadSettings, nextPracticeRound, dynamicClue} from '../learning.js';

export const roundSpec = (round, mode) => ({
  target: round.target.id, choices: round.choices.map(country => country.id), mode,...(round.clue?{clue:round.clue}:{})
});

export function materialise(row, countries) {
  if (!row) return null;
  const byId = new Map(countries.map(country => [country.id, country]));
  return {target: byId.get(row.target), choices: row.choices.map(id => byId.get(id)),...(row.clue?{clue:row.clue,mode:row.mode}:{})};
}

export function missedResults(results) {
  return results.filter(row => row.clean === false || (row.clean === undefined && row.outcome !== 'correct'));
}

export function retryDeck(session, countries) {
  return missedResults(session.examResults).map(result => {
    if (result.question) return result.question;
    // Older snapshots saved outcomes without their alternatives.
    const pool = eligible(countries,session.settings);
    return {target:result.id, mode:session.mode, choices:[result.id,...pool.filter(c=>c.id!==result.id).slice(0,3).map(c=>c.id)]};
  });
}

export function buildChallenge(session, countries) {
  const {settings, stats, mode} = session;
  if (session.kind === 'challenge') {
    return {settings, deck:session.deck, score:session.completed ? session.sessionResults.correct : session.opponentScore};
  }
  const deck = [];
  const scored = [];
  const rows = session.examResults.filter(result => result.question).slice().reverse();
  for (const result of rows) {
    if (deck.some(row => row.target === result.id)) continue;
    deck.unshift(result.question);
    scored.unshift(result.clean);
    if (deck.length === 10) break;
  }
  if (!session.completed && deck.length < 10 && !deck.some(row=>row.target===session.round.target.id)) {
    deck.push(roundSpec(session.round, mode));
  }
  const options = {...settings, practice:'random', length:'10'};
  while (deck.length < 10) {
    const next = nextPracticeRound(countries, options, stats, session.preferredMode??mode, deck.map(row=>row.target),deck.at(-1)?.target,Math.random,Date.now(),deck.at(-1)?.clue);
    if (!next) break;
    deck.push(roundSpec(next, next.mode??mode));
  }
  return {settings, deck, score:scored.length===10 ? scored.filter(Boolean).length : null};
}

// Stable ISO codes keep links independent of dataset order and of the scheduler.
export function encodeChallenge({settings,deck,score}) {
  const mixed=dynamicClue(settings.clue);
  const codes={flag:'f',outline:'o',map:'m',reverse:'r',both:'b',locate:'l',worldlocate:'w'};
  const rows = deck.map(row => row.target + row.choices.join('') + (row.mode==='type'?'t':'c')+(mixed?codes[row.clue]:''));
  return btoa(JSON.stringify([mixed?3:1,settings.clue,settings.region,settings.spelling,rows,score??null]))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function decodeChallenge(code, countries) {
  if (typeof code!=='string' || code.length>800 || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const parts=JSON.parse(atob(code.replaceAll('-','+').replaceAll('_','/')));
    if (!Array.isArray(parts) || parts.length!==6) return null;
    const [version,clue,region,spelling,rows,score]=parts;
    const settings=loadSettings({...defaultSettings,clue,region,spelling,practice:'exam',length:'10'});
    if(![1,2,3].includes(version) || (version!==1)!==dynamicClue(clue) || (version===2&&clue!=='mixed') || clue==='study' || settings.clue!==clue || settings.region!==region || settings.spelling!==spelling
      || !Array.isArray(rows) || rows.length!==10 || (score!==null && !(Number.isInteger(score)&&score>=0&&score<=10))) return null;
    const ids=new Set(eligible(countries,settings).map(c=>c.id));
    const deck=rows.map(row=>{
      if(typeof row!=='string'||!(version===3?/^[a-z]{10}[tc][fomrblw]$/:version===2?/^[a-z]{10}[tc][fom]$/:/^[a-z]{10}[tc]$/).test(row))throw Error();
      return {target:row.slice(0,2), choices:row.slice(2,10).match(/../g), mode:row[10]==='t'?'type':'choice',...(version!==1?{clue:{f:'flag',o:'outline',m:'map',r:'reverse',b:'both',l:'locate',w:'worldlocate'}[row[11]]}:{})};
    });
    if(new Set(deck.map(row=>row.target)).size!==10 || !deck.every(row=>validSpec(row,ids,clue))) return null;
    return {settings,deck,score};
  } catch {return null;}
}

export function targetedDeck(ids,countries,mode='type',random=Math.random){
  const selected=[...new Set(ids)].filter(id=>countries.some(c=>c.id===id));
  for(let i=selected.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[selected[i],selected[j]]=[selected[j],selected[i]];}
  return selected.map(target=>{
    const alternatives=countries.filter(c=>c.id!==target);
    const choices=[target,...selected.filter(id=>id!==target).slice(0,3)];
    for(const id of choices.slice(1)){const index=alternatives.findIndex(c=>c.id===id);if(index>=0)alternatives.splice(index,1);}
    while(choices.length<4)choices.push(alternatives.splice(Math.floor(random()*alternatives.length),1)[0].id);
    for(let i=choices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
    return {target,choices,mode};
  });
}
