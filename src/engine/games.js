// Keep game scores separate from the spaced-repetition ledger.
import {newRunId} from './game-results.js';
import {regions,eligible} from '../learning.js';
export const worldRegions=['World',...Object.keys(regions)];
export const aroundTitle=region=>region==='World'||!region?'Around the world':'Around '+region;
export const aroundPool=(countries,region='World')=>eligible(countries,{region});
export const flagPairs=[
 ['ie','ci','Ireland has green on the left; Côte d’Ivoire has orange on the left.'],
 ['au','nz','Australia has a large Commonwealth Star below the Union Jack and white stars. New Zealand has four red stars edged in white.'],
 ['qa','bh','Qatar uses maroon and nine points along the white edge; Bahrain uses red and five.'],
 ['nl','lu','Luxembourg uses a lighter blue bottom stripe than the Netherlands.'],
 ['co','ve','Venezuela has an arc of stars; Colombia has no stars.'],
 ['jp','bd','Japan has a red disc on white; Bangladesh has a red disc on green, slightly towards the hoist.'],
 ['id','pl','Indonesia has red above white; Poland has white above red.'],
 ['se','fi','Sweden has a yellow cross on blue; Finland has a blue cross on white.'],
 ['no','is','Norway has a blue cross edged in white on red; Iceland has a red cross edged in white on blue.'],
 ['dk','ch','Denmark has an off-centre Nordic cross; Switzerland has a centred, shorter cross on a square field.'],
 ['it','mx','Mexico has an eagle, serpent and cactus in the white stripe; Italy has no emblem.'],
 ['fr','ru','France has vertical blue, white and red stripes; Russia has horizontal white, blue and red stripes.'],
 ['sn','ml','Senegal has a green star in the yellow stripe; Mali has no star.'],
 ['gn','ml','Guinea has red on the left and green on the right; Mali reverses that order.'],
 ['td','md','Moldova has a coat of arms in its yellow stripe; Chad has plain stripes.'],
 ['sk','si','Slovakia has a double cross on a red shield; Slovenia has a mountain, waves and three stars.'],
 ['us','lr','The United States has 50 stars and 13 stripes; Liberia has one star and 11 stripes.'],
 ['my','lr','Malaysia has a crescent and a many-pointed star; Liberia has a single five-pointed star.'],
 ['tr','tn','Türkiye has a white crescent and star on red; Tunisia has a red crescent and star inside a white disc.'],
 ['cz','ph','Czechia has a blue triangle; the Philippines has a white triangle with a sun and stars.'],
 ['jo','ps','Jordan has a white seven-pointed star inside the red triangle; Palestine has no star.'],
 ['eg','ye','Egypt has a golden eagle in the white stripe; Yemen has no emblem.'],
 ['ro','ad','Andorra has a coat of arms on the yellow stripe; Romania has plain stripes.'],
 ['hr','py','Croatia has a red-and-white chequered shield; Paraguay has a circular emblem on its white stripe.']
];
export const GAME_KEYS={spot:'flags-game-spot-v1',aroundtheworld:'flags-game-aroundtheworld-v1'};
export function shuffle(items,random=Math.random){
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
export function newSpot(countries,random=Math.random){
 const ids=new Set(countries.map(c=>c.id));
 const deck=shuffle(flagPairs.filter(([a,b])=>ids.has(a)&&ids.has(b)),random).slice(0,10).map(([a,b])=>({choices:shuffle([a,b],random),target:random()<.5?a:b}));
 return {deck,answers:[],review:false,runId:newRunId()};
}
export function spotRound(s){return s.deck[s.answers.length-(s.review?1:0)]??null;}
export function spotScore(s){return s.answers.filter((id,i)=>id===s.deck[i].target).length;}
export function spotAnswer(s,index,id){
 const round=spotRound(s);
 if(s.review||index!==s.answers.length||!round||!round.choices.includes(id))return s;
 return {...s,answers:[...s.answers,id],review:true};
}
export function spotNext(s){return s.review?{...s,review:false}:s;}
export function pairNote(choices){return flagPairs.find(([a,b])=>choices.includes(a)&&choices.includes(b))?.[2]??'';}
export function newAroundTheWorld(countries,random=Math.random,region='World'){
 if(!worldRegions.includes(region))throw Error('Invalid region');
 return {region,queue:shuffle(aroundPool(countries,region).map(c=>c.id),random),claimed:[],misses:0,result:null,mode:'type',mapStyle:'nasa',options:null,guess:'',runId:newRunId(),missed:{},usedModes:[]};
}
// Prefer known similar flags, then fill with random distinct distractors.
export function aroundTheWorldOptions(id,countries,random=Math.random){
 const ids=countries.map(c=>c.id);
 if(!ids.includes(id))return [];
 const similar=[...new Set(flagPairs.filter(pair=>pair.slice(0,2).includes(id)).map(pair=>pair[0]===id?pair[1]:pair[0]))].filter(other=>ids.includes(other));
 const distractors=shuffle(similar,random).slice(0,3);
 distractors.push(...shuffle(ids.filter(other=>other!==id&&!distractors.includes(other)),random).slice(0,3-distractors.length));
 return shuffle([id,...distractors],random);
}
export function aroundTheWorldMode(s,mode,countries,random=Math.random){
 if(s.result||!s.queue.length||!['type','choice'].includes(mode))return s;
 return {...s,mode,options:mode==='choice'?(s.options??aroundTheWorldOptions(s.queue[0],aroundPool(countries,s.region),random)):s.options??null};
}
export function aroundTheWorldAnswer(s,id,correct,picked=null){
 if(s.result||!s.queue.length||s.queue[0]!==id)return s;
 const rest=s.queue.slice(1);
 return {...s,queue:correct?rest:[...rest,id],claimed:correct?[...s.claimed,id]:s.claimed,misses:s.misses+(correct?0:1),result:{id,correct,picked},guess:'',missed:correct?(s.missed??{}):{...s.missed,[id]:(s.missed?.[id]??0)+1},usedModes:[...new Set([...(s.usedModes??[]),s.mode??'type'])]};
}
export function aroundTheWorldNext(s,countries=[],random=Math.random){
 return s.result?{...s,result:null,options:s.mode==='choice'&&s.queue.length?aroundTheWorldOptions(s.queue[0],aroundPool(countries,s.region),random):null}:s;
}
export function validGame(kind,s,countries){
 if(!s||typeof s!=='object')return false;
 const ids=new Set(countries.map(c=>c.id));
 if(s.runId!==undefined&&(typeof s.runId!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(s.runId)))return false;
 if(kind==='spot'){
  if(!Array.isArray(s.deck)||!s.deck.length||s.deck.length>10||!Array.isArray(s.answers)||s.answers.length>s.deck.length||typeof s.review!=='boolean'||(s.review&&!s.answers.length))return false;
  const keys=new Set();
  for(const q of s.deck){
   if(!q||!Array.isArray(q.choices)||q.choices.length!==2||q.choices[0]===q.choices[1]||!q.choices.every(id=>ids.has(id))||!q.choices.includes(q.target)||!pairNote(q.choices))return false;
   const key=[...q.choices].sort().join(':');if(keys.has(key))return false;keys.add(key);
  }
  return s.answers.every((id,i)=>s.deck[i].choices.includes(id));
 }
 if(kind!=='aroundtheworld'||!Array.isArray(s.queue)||!Array.isArray(s.claimed)||!Number.isSafeInteger(s.misses)||s.misses<0)return false;
 const region=s.region??'World';
 if(!worldRegions.includes(region))return false;
 const regionIds=new Set(aroundPool(countries,region).map(c=>c.id));
 const all=[...s.queue,...s.claimed];
 if(all.length!==regionIds.size||new Set(all).size!==regionIds.size||!all.every(id=>regionIds.has(id)))return false;
 if(s.mode!==undefined&&!['type','choice'].includes(s.mode))return false;
 if(s.mapStyle!==undefined&&!['flat','nasa'].includes(s.mapStyle))return false;
 if(s.missed!==undefined&&(!s.missed||typeof s.missed!=='object'||Array.isArray(s.missed)||Object.entries(s.missed).some(([id,n])=>!regionIds.has(id)||!Number.isSafeInteger(n)||n<1)||Object.values(s.missed).reduce((a,b)=>a+b,0)>s.misses))return false;
 if(s.usedModes!==undefined&&(!Array.isArray(s.usedModes)||s.usedModes.length>2||new Set(s.usedModes).size!==s.usedModes.length||s.usedModes.some(m=>!['type','choice'].includes(m))))return false;
 if(s.guess!==undefined&&(typeof s.guess!=='string'||s.guess.length>120))return false;
 if(s.options!=null&&(!Array.isArray(s.options)||s.options.length!==4||new Set(s.options).size!==4||!s.options.every(id=>regionIds.has(id))||!s.options.includes(s.result?.id??s.queue[0])))return false;
 if(s.mode==='choice'&&(s.result||s.queue.length)&&!s.options)return false;
 if(s.result?.picked!=null&&(!s.options?.includes(s.result.picked)||s.result.correct!==(s.result.picked===s.result.id)))return false;
 return s.result===null||Boolean(s.result&&typeof s.result.correct==='boolean'&&(s.result.correct?s.claimed.at(-1)===s.result.id:s.queue.at(-1)===s.result.id));
}
export function readGame(kind,epoch,countries,storage){
 try{const data=JSON.parse((storage??globalThis.localStorage).getItem(GAME_KEYS[kind])??'null');return data?.epoch===epoch&&validGame(kind,data.state,countries)?data.state:null;}catch{return null;}
}
export function writeGame(kind,epoch,state,storage){
 try{(storage??globalThis.localStorage).setItem(GAME_KEYS[kind],JSON.stringify({epoch,state}));return true;}catch{return false;}
}
export function clearGames(storage){
 try{for(const key of Object.values(GAME_KEYS))(storage??globalThis.localStorage).removeItem(key);}catch{}
}
