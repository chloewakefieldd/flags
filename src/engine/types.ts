export type Clue='both'|'flag'|'map'|'outline'|'reverse'|'locate'|'mixed'|'progressive'|'worldlocate'|'study';
export type AnswerMode='type'|'choice';
export type Practice='random'|'adaptive'|'complete'|'mistakes'|'exam'|'confusions';
export type Outcome='correct'|'wrong'|'skip'|'reveal';
export type Feedback='correct'|'incorrect'|'revealed'|'empty'|null;
export interface Country {id:string; name:string; point:number[]; area:number}
export type ConcreteClue=Exclude<Clue,'mixed'|'progressive'|'study'>;
export interface Round {target:Country; choices:Country[];clue?:ConcreteClue;mode?:AnswerMode}
export interface Settings {clue:Clue;region:string;practice:Practice;difficulty:'random'|'similar';spelling:'exact'|'flexible';length:'all'|'10'|'20'|'50'}
export interface Entry {rounds:number;first:number;wrong:number;hints:number;skipped:number;revealed:number;level:number;due:number;lastOutcome:'clean'|'review';confusions?:Record<string,number>;retentionLevel?:number}
export interface Stats {skills:Record<string,Record<string,Entry>>;streak:number;bestStreak:number;history?:import('./history.ts').LearningHistory}
export interface Attempts {wrong:number;hints:number;switched:boolean;confusions:string[]}
export type Results=Record<Outcome,number>;
export interface Question {target:string;choices:string[];mode:AnswerMode;clue?:ConcreteClue}
export interface SessionPlan {kind?:'daily'|'retry'|'challenge'|'pair'|'focus';deck?:Question[];opponentScore?:number|null}
export interface ExamResult {question?:Question;id:string;name:string;answer:string;outcome:Outcome;clean?:boolean;confusions?:string[]}
export interface StoredSession extends SessionPlan {settings:Settings;mode:AnswerMode;preferredMode?:AnswerMode;target:string;choices:string[];roundClue?:ConcreteClue;visited:string[];completed:boolean;sessionResults:Results;examResults:ExamResult[];roundNumber:number;roundToken:string;guess:string;attempts:Attempts;outcome:Outcome|null}
export interface Session extends Omit<StoredSession,'target'|'choices'> {stats:Stats;round:Round;roundKey:number;feedback:Feedback;picked:string}
export type Restored=Partial<StoredSession>&{round:Round};
export type Action=
  |{type:'START';plan?:SessionPlan;restored?:Restored;settings:Settings;mode:AnswerMode;round:Round;roundToken:string}
  |{type:'IMPORT';stats:Stats}
  |{type:'CLEAR';roundToken:string}
  |{type:'STUDY_NEXT';roundToken:string;round:Round|null;nextToken:string}
  |{type:'ADVANCE';roundToken:string;round:Round|null;nextToken:string}
  |{type:'MODE';mode:AnswerMode}
  |{type:'GUESS';value:string}
  |{type:'EMPTY'|'HINT'}
  |{type:'WRONG';value:string;confusedId?:string}
  |{type:'FINISH';outcome:Outcome;value?:string;confusedId?:string;now:number};
