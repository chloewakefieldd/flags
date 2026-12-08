import type {AnswerMode,Attempts,Outcome,Settings,Stats} from './engine/types.ts';
export function recordResult(stats:Stats,key:string,id:string,result:Attempts&{outcome:Outcome},now?:number):Stats;
export function skillKey(settings:Settings,mode:AnswerMode):string;
export function finiteSession(settings:Settings):boolean;
