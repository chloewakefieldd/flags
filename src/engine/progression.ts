import type {AnswerMode,ConcreteClue,Country,Entry,Stats} from './types.ts';
import {isDue,retentionLevel} from './history.ts';
export interface Skill {clue:ConcreteClue;mode:AnswerMode}
export const stages:readonly (readonly Skill[])[]=[
  [{clue:'both',mode:'choice'}],
  [{clue:'both',mode:'type'}],
  [{clue:'flag',mode:'type'},{clue:'outline',mode:'type'},{clue:'map',mode:'type'},{clue:'reverse',mode:'choice'}],
  [{clue:'locate',mode:'choice'},{clue:'worldlocate',mode:'choice'}]
];
const entry=(stats:Stats,id:string,skill:Skill):Entry|undefined=>stats.skills[skill.clue+'-'+skill.mode]?.[id];
export function progressionStage(stats:Stats,id:string):number{
  const incomplete=stages.findIndex(stage=>stage.some(skill=>retentionLevel(entry(stats,id,skill))<1));
  return incomplete<0?5:incomplete+1;
}
export function progressiveSkill(stats:Stats,id:string,now=Date.now()):Skill{
  const stage=progressionStage(stats,id);
  const unlocked=stages.slice(0,stage).flat();
  // Revisit due skills before introducing harder ones. Successful early
  // practice cannot artificially advance the spaced-retention level.
  const due=unlocked.filter(skill=>isDue(entry(stats,id,skill),now));
  if(due.length)return due.reduce((best,skill)=>{
    const a=entry(stats,id,best)!,b=entry(stats,id,skill)!;
    return (b.lastOutcome==='review'&&a.lastOutcome!=='review')||(b.lastOutcome===a.lastOutcome&&b.due<a.due)?skill:best;
  });
  const current=stages[Math.min(stage,4)-1];
  const choices=stage===5?unlocked:current;
  return choices.reduce((best,skill)=>retentionLevel(entry(stats,id,skill))<retentionLevel(entry(stats,id,best))?skill:best);
}
export function progressivePriority(stats:Stats,id:string,skill:Skill,now=Date.now()):number{
  const e=entry(stats,id,skill);
  return isDue(e,now)?3:!e?2:1;
}
// Approximate great-circle distance between the dataset's representative
// country points (not borders or the user's actual tap).
export function countryDistanceKm(a:Country,b:Country):number{
  const rad=Math.PI/180;
  const lat1=(90-a.point[1])*rad,lat2=(90-b.point[1])*rad;
  const h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((b.point[0]-a.point[0])*rad/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
