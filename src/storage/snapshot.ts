import type {StoredSession,Stats} from '../engine/types.ts';
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
export const SNAPSHOT_KEY='flags-app-v2';
const DRAFT_KEY='flags-draft-v2';
export function readSnapshot(storage?:StorageLike):{version:2;session:unknown;stats:unknown;daily?:Record<string,StoredSession>;epoch?:string;returnStack?:StoredSession[];quizStarted?:boolean}|null{
  try{const data=JSON.parse((storage??globalThis.localStorage).getItem(SNAPSHOT_KEY)??'null');return data?.version===2&&data.session&&data.stats?data:null;}catch{return null;}
}
export function writeSnapshot(session:StoredSession,stats:Stats,storage?:StorageLike,daily?:Record<string,StoredSession>,extras?:{epoch:string;returnStack:StoredSession[];quizStarted?:boolean}):boolean{
  try{(storage??globalThis.localStorage).setItem(SNAPSHOT_KEY,JSON.stringify({version:2,session,stats,daily,...extras}));return true;}catch{return false;}
}
export function readDraft(session:{roundToken?:string}|null,storage?:StorageLike):string|null{
  try{const data=JSON.parse((storage??globalThis.localStorage).getItem(DRAFT_KEY)??'null');return session?.roundToken&&data?.roundToken===session.roundToken&&typeof data.guess==='string'?data.guess.slice(0,1000):null;}catch{return null;}
}
export function writeDraft(roundToken:string,guess:string,storage?:StorageLike):boolean{
  try{(storage??globalThis.localStorage).setItem(DRAFT_KEY,JSON.stringify({roundToken,guess}));return true;}catch{return false;}
}
