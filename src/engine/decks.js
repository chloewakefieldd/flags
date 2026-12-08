import {defaultSettings, eligible, validSpec, loadSettings, nextPracticeRound} from '../learning.js';

export const roundSpec = (round, mode) => ({
  target: round.target.id, choices: round.choices.map(country => country.id), mode
});

export function materialise(row, countries) {
  if (!row) return null;
  const byId = new Map(countries.map(country => [country.id, country]));
  return {target: byId.get(row.target), choices: row.choices.map(id => byId.get(id))};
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
    const next = nextPracticeRound(countries, options, stats, mode, deck.map(row=>row.target));
    if (!next) break;
    deck.push(roundSpec(next, mode));
  }
  return {settings, deck, score:scored.length===10 ? scored.filter(Boolean).length : null};
}

// Stable ISO codes keep links independent of dataset order and of the scheduler.
export function encodeChallenge({settings,deck,score}) {
  const rows = deck.map(row => row.target + row.choices.join('') + (row.mode==='type'?'t':'c'));
  return btoa(JSON.stringify([1,settings.clue,settings.region,settings.spelling,rows,score??null]))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function decodeChallenge(code, countries) {
  if (typeof code!=='string' || code.length>800 || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const parts=JSON.parse(atob(code.replaceAll('-','+').replaceAll('_','/')));
    if (!Array.isArray(parts) || parts.length!==6) return null;
    const [version,clue,region,spelling,rows,score]=parts;
    const settings=loadSettings({...defaultSettings,clue,region,spelling,practice:'exam',length:'10'});
    if(version!==1 || settings.clue!==clue || settings.region!==region || settings.spelling!==spelling
      || !Array.isArray(rows) || rows.length!==10 || (score!==null && !(Number.isInteger(score)&&score>=0&&score<=10))) return null;
    const ids=new Set(eligible(countries,settings).map(c=>c.id));
    const deck=rows.map(row=>{
      if(typeof row!=='string' || !/^[a-z]{10}[tc]$/.test(row)) throw Error();
      return {target:row.slice(0,2), choices:row.slice(2,10).match(/../g), mode:row[10]==='t'?'type':'choice'};
    });
    if(new Set(deck.map(row=>row.target)).size!==10 || !deck.every(row=>validSpec(row,ids,clue))) return null;
    return {settings,deck,score};
  } catch {return null;}
}
