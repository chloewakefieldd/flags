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
 ['hr','py','Croatia has a red-and-white chequered shield; Paraguay has a circular emblem on its white stripe.'],
 ["td","ro","Chad and Romania use almost identical blue, yellow and red vertical stripes. Chad generally uses a darker blue, but shades vary between reproductions."],
 ["id","mc","Both use red above white; Monaco's flag is proportionally shorter (4:5 rather than Indonesia's 2:3)."],
 ["at","lv","Austria has three equal red-white-red stripes; Latvia has a narrower white stripe and darker carmine red."],
 ["at","lb","Lebanon has a green cedar in its broad white stripe; Austria has three equal plain stripes."],
 ["co","ec","Ecuador has a coat of arms in the centre of its yellow-blue-red flag; Colombia has no emblem."],
 ["ec","ve","Ecuador has a broad yellow stripe and coat of arms; Venezuela has an arc of stars in its blue stripe."],
 ["sv","ni","El Salvador's emblem has a wreath and text surrounding a triangle; Nicaragua has a triangle surrounded by circular lettering."],
 ["hn","ni","Honduras has five blue stars on the white stripe; Nicaragua has a triangular coat of arms."],
 ["hn","sv","Honduras has five stars in the centre; El Salvador has a coat of arms."],
 ["cr","th","Costa Rica has a wide central red stripe; Thailand has a wide central blue stripe."],
 ["py","nl","Paraguay has an emblem in the central white stripe; the Netherlands has plain red-white-blue stripes."],
 ["py","lu","Paraguay has a central emblem and darker blue; Luxembourg has plain stripes and light blue."],
 ["ru","sk","Slovakia adds a red shield with a white double cross; Russia has plain white-blue-red stripes."],
 ["ru","si","Slovenia adds a shield with mountains and stars; Russia has no shield."],
 ["ru","rs","Russia has white above blue above red; Serbia has red above blue above white and a coat of arms."],
 ["rs","hr","Serbia has blue in the middle and a crowned coat of arms; Croatia has white in the middle and a chequered shield."],
 ["hr","sk","Croatia has red on top and a chequered shield; Slovakia has white on top and a double-cross shield."],
 ["hr","si","Croatia has red on top and a chequered shield; Slovenia has white on top and a mountain shield."],
 ["rs","sk","Serbia has red on top and a crowned eagle; Slovakia has white on top and a double cross."],
 ["md","ro","Moldova has a central eagle coat of arms; Romania has three plain stripes."],
 ["md","ad","Moldova has an eagle coat of arms; Andorra has a quartered shield and a wider yellow stripe."],
 ["ad","td","Andorra has a central coat of arms; Chad has three plain vertical stripes."],
 ["be","de","Belgium uses vertical black-yellow-red stripes; Germany uses horizontal black-red-gold stripes."],
 ["fr","nl","France has vertical blue-white-red stripes; the Netherlands has horizontal red-white-blue stripes."],
 ["fr","it","France has blue at the hoist; Italy has green at the hoist."],
 ["it","ie","Italy has red at the fly; Ireland has orange at the fly."],
 ["ci","it","Côte d’Ivoire has orange at the hoist and green at the fly; Italy has green at the hoist and red at the fly."],
 ["ng","ie","Nigeria has green-white-green stripes; Ireland has green-white-orange stripes."],
 ["in","ne","India has a blue wheel in the white stripe; Niger has an orange disc."],
 ["hu","bg","Hungary has red-white-green stripes; Bulgaria has white-green-red stripes."],
 ["hu","ir","Hungary has plain red-white-green stripes; Iran has green-white-red stripes with a central red emblem and script."],
 ["ir","tj","Iran has green on top and a red emblem; Tajikistan has red on top and a gold crown with stars."],
 ["tj","hu","Tajikistan has a gold crown and stars in its broad white stripe; Hungary has no emblem."],
 ["bg","lt","Bulgaria has white-green-red stripes; Lithuania has yellow-green-red stripes."],
 ["lt","bo","Lithuania has yellow-green-red stripes; Bolivia has red-yellow-green stripes."],
 ["bo","gh","Ghana has a black star in the yellow stripe; Bolivia's plain tricolour has none."],
 ["gh","et","Ghana has a black star and red on top; Ethiopia has a blue disc with a gold star and green on top."],
 ["gh","sn","Ghana has horizontal red-yellow-green stripes and a black star; Senegal has vertical green-yellow-red stripes and a green star."],
 ["ml","cm","Mali has green-yellow-red stripes; Cameroon has green-red-yellow stripes with a yellow star in the middle."],
 ["sn","cm","Senegal has a green star on yellow; Cameroon has a yellow star on red."],
 ["gn","bj","Guinea has three vertical stripes; Benin has a green hoist panel and horizontal yellow-red stripes."],
 ["bj","mg","Benin has a green hoist panel; Madagascar has a white hoist panel and red above green."],
 ["bf","gh","Burkina Faso has red and green halves with a yellow star; Ghana has three stripes and a black star."],
 ["bf","sn","Burkina Faso has horizontal red-green halves and a yellow star; Senegal has vertical stripes and a green star."],
 ["cg","gn","Republic of the Congo has a diagonal yellow band; Guinea has vertical red-yellow-green stripes."],
 ["cg","bj","Republic of the Congo has a diagonal yellow band; Benin has a green panel beside yellow and red stripes."],
 ["tg","lr","Togo has green and yellow stripes with a white star on red; Liberia has red and white stripes with a white star on blue."],
 ["sd","ps","Sudan has a green triangle and red top stripe; Palestine has a red triangle and black top stripe."],
 ["sd","jo","Sudan has a green triangle and no star; Jordan has a red triangle with a white star."],
 ["jo","ss","Jordan has a red triangle with a white star; South Sudan has a blue triangle with a yellow star and a red central stripe."],
 ["ps","ae","Palestine has a red triangle at the hoist; the United Arab Emirates has a vertical red band."],
 ["kw","ae","Kuwait has a black trapezoid at the hoist; the United Arab Emirates has a red vertical band."],
 ["kw","ps","Kuwait has a black trapezoid and green top stripe; Palestine has a red triangle and black top stripe."],
 ["ae","om","Oman adds a white national emblem to its red hoist panel and has white-red-green horizontal stripes."],
 ["iq","eg","Iraq has green Arabic script on its white stripe; Egypt has a golden eagle."],
 ["iq","ye","Iraq has green Arabic script in the white stripe; Yemen has no emblem."],
 ["ye","sd","Yemen has plain red-white-black stripes; Sudan adds a green triangle at the hoist."],
 ["tr","pk","Türkiye has a red field with a white crescent and star; Pakistan has a green field and white hoist stripe."],
 ["dz","pk","Algeria has green and white vertical halves and a red crescent and star; Pakistan has a green field and white emblem."],
 ["az","uz","Azerbaijan has blue-red-green stripes and a crescent and star in the centre; Uzbekistan has blue-white-green stripes and a crescent with twelve stars at the hoist."],
 ["az","tr","Azerbaijan has blue, red and green stripes with an eight-pointed star; Türkiye has a red field and a five-pointed star."],
 ["ma","vn","Morocco has a green outlined five-pointed star; Vietnam has a solid yellow star."],
 ["cn","vn","China has one large and four small yellow stars near the hoist; Vietnam has a single central yellow star."],
 ["jp","pw","Japan has a red disc centred on white; Palau has a yellow disc slightly towards the hoist on light blue."],
 ["bd","pw","Bangladesh has a red disc on green; Palau has a yellow disc on light blue."],
 ["la","jp","Laos has a white disc on a broad blue stripe between red stripes; Japan has a red disc on white."],
 ["la","kh","Laos has a white disc on blue; Cambodia has a white temple on a broad red stripe between blue stripes."],
 ["sg","id","Singapore has a crescent and five stars on its red stripe; Indonesia has a plain red stripe."],
 ["sg","mc","Singapore has a crescent and five stars on its red stripe; Monaco has no emblem."],
 ["sg","my","Singapore has two horizontal stripes with a crescent and five stars; Malaysia has fourteen stripes and a blue canton with a yellow crescent and star."],
 ["my","us","Malaysia has fourteen stripes and a yellow crescent and star; the United States has thirteen stripes and fifty white stars."],
 ["nz","fj","New Zealand has four red stars on dark blue; Fiji has a shield on a light blue field."],
 ["au","fj","Australia has white stars on dark blue; Fiji has a shield on light blue."],
 ["au","tv","Australia has white stars on dark blue; Tuvalu has nine yellow stars on light blue."],
 ["fj","tv","Fiji has a shield on light blue; Tuvalu has nine yellow stars on light blue."],
 ["nz","tv","New Zealand has four red stars on dark blue; Tuvalu has nine yellow stars on light blue."],
 ["ws","to","Samoa has white stars in a blue canton; Tonga has a red cross in a white canton."],
 ["so","fm","Somalia has one central white star; Micronesia has four white stars."],
 ["fm","pw","Micronesia has four white stars; Palau has a yellow disc."],
 ["nr","mh","Nauru has a thin yellow horizontal stripe and a white star below it; the Marshall Islands has diagonal orange and white bands and a white star above them."],
 ["se","dk","Sweden has a yellow Nordic cross on blue; Denmark has a white Nordic cross on red."],
 ["dk","no","Denmark has a plain white cross; Norway has a blue cross edged in white."],
 ["dk","is","Denmark has a white cross on red; Iceland has a red cross edged in white on blue."],
 ["no","fi","Norway has a blue cross edged in white on red; Finland has a plain blue cross on white."],
 ["is","fi","Iceland has a red cross edged in white on blue; Finland has a blue cross on white."],
 ["se","is","Sweden has a yellow cross on blue; Iceland has a red cross edged in white on blue."],
 ["ge","ch","Georgia has five red crosses on white; Switzerland has a single white cross on red."],
 ["mt","pl","Malta has vertical white and red halves with a George Cross; Poland has horizontal white and red halves."],
 ["pl","mc","Poland has white above red; Monaco has red above white."],
 ["pe","ca","Peru has red-white-red vertical stripes; Canada has a maple leaf in a wide white central panel."],
 ["pe","at","Peru has vertical red-white-red stripes; Austria has horizontal red-white-red stripes."],
 ["ar","uy","Argentina has three horizontal bands and a central sun; Uruguay has nine stripes with a sun in the canton."],
 ["ar","sv","Argentina has a central sun and light blue stripes; El Salvador has a central coat of arms and darker blue stripes."],
 ["ar","ni","Argentina has a central sun; Nicaragua has a triangular coat of arms."],
 ["gt","sv","Guatemala has vertical light blue-white-blue stripes; El Salvador has horizontal blue-white-blue stripes."],
 ["gt","hn","Guatemala has vertical stripes and a coat of arms; Honduras has horizontal stripes and five stars."],
 ["cu","cz","Cuba has five stripes and a red triangle with a star; Czechia has two stripes and a blue triangle."],
 ["cu","ph","Cuba has a red triangle and five stripes; the Philippines has a white triangle with a sun and stars and two broad stripes."],
 ["cl","cu","Chile has a blue square canton and two broad stripes; Cuba has a red triangle and five stripes."],
 ["cl","cz","Chile has a white star in a blue square; Czechia has a blue triangle and no star."],
 ["ht","li","Haiti has a coat of arms on a white panel; Liechtenstein has a gold crown near the hoist."],
 ["ee","bw","Estonia has blue-black-white stripes of equal height; Botswana has light blue with a narrow black stripe edged in white."],
 ["sl","ga","Sierra Leone has green-white-blue stripes; Gabon has green-yellow-blue stripes."],
 ["ua","se","Ukraine has blue above yellow; Sweden has a yellow Nordic cross on blue."],
 ["ua","kz","Ukraine has plain blue and yellow horizontal halves; Kazakhstan has a golden sun, eagle and ornamental band on blue."],
 ["gm","mw","Gambia has red-blue-green stripes separated by white; Malawi has black-red-green stripes with a red rising sun."],
 ["ke","ss","Kenya has a shield and spears on black-red-green stripes; South Sudan has a blue triangle with a yellow star."],
 ["zw","mz","Zimbabwe has a white triangle with a red star and bird; Mozambique has a red triangle with a yellow star, book, hoe and rifle."],
 ["tt","tz","Trinidad and Tobago has a black diagonal band edged in white on red; Tanzania has a black diagonal band edged in yellow between green and blue."],
 ["bb","vc","Barbados has a black trident in its yellow stripe; Saint Vincent and the Grenadines has three green diamonds."]
];
export const GAME_KEYS={spot:'flags-game-spot-v1',aroundtheworld:'flags-game-aroundtheworld-v1'};
export function shuffle(items,random=Math.random){
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
 return out;
}
export const spotDifficulties=[['all','All similarities'],['close','Close similarities'],['near','Near-identical flags']];
const pairKey=choices=>[...choices].sort().join(':');
// Explicitly curated subsets; broad colour/layout similarities remain in All.
const nearPairs=new Set('ro:td id:mc at:lv lu:nl au:nz ci:ie co:ec ni:sv hn:ni hn:sv si:sk ru:sk ru:si ml:sn jo:ps eg:ye iq:ye ad:md md:ro mc:sg id:sg'.split(' '));
const closePairs=new Set('qa:bh co:ve ec:ve it:mx fr:it ie:it ci:it gn:ml cm:sn cm:ml bo:gh gh:et eg:iq jo:sd ps:sd ps:ae kw:ps ae:kw cr:th py:nl lu:py hr:rs rs:sk hr:sk hr:si ad:ro ad:td md:td at:lb my:us lr:us lr:my tn:tr no:is dk:no fi:no fi:is fj:tv fj:nz au:fj au:tv nz:tv ar:sv ar:ni ar:uy gt:sv gt:hn bg:hu hu:ir ir:tj hu:tj bw:ee ga:sl ht:li cn:vn jp:bd bd:pw jp:pw fm:so'.split(' '));
export function spotPool(difficulty='all'){
 return flagPairs.filter(([a,b])=>difficulty==='all'||nearPairs.has(pairKey([a,b]))||(difficulty==='close'&&closePairs.has(pairKey([a,b]))));
}
export function newSpot(countries,random=Math.random,difficulty='all',adaptive=true){
 const ids=new Set(countries.map(c=>c.id));
 const deck=shuffle(spotPool(difficulty).filter(([a,b])=>ids.has(a)&&ids.has(b)),random).map(([a,b])=>({choices:shuffle([a,b],random),target:random()<.5?a:b}));
 return {deck,answers:[],review:false,previousAnswered:0,previousCorrect:0,previousStreak:0,previousBestStreak:0,difficulty,adaptive,mapStyle:'nasa',runId:newRunId()};
}
export function spotRound(s){return s.deck[s.answers.length-(s.review?1:0)]??null;}
export function spotAnswered(s){return (s.previousAnswered??0)+s.answers.filter(id=>id!==null).length;}
export function spotScore(s){return (s.previousCorrect??0)+s.answers.filter((id,i)=>id===s.deck[i].target).length;}
export function spotStreaks(s){
 let streak=s.previousStreak??0,best=s.previousBestStreak??0;
 s.answers.forEach((id,i)=>{streak=id===s.deck[i].target?streak+1:0;best=Math.max(best,streak);});
 return {streak,best};
}
export function spotAnswer(s,index,id){
 const round=spotRound(s);
 if(s.review||index!==s.answers.length||!round||(id!==null&&!round.choices.includes(id)))return s;
 const answers=[...s.answers,id],deck=[...s.deck];
 // One delayed retry per original pair, with a bounded batch size compatible
 // with the existing results ledger. Never repeat an already retried pair.
 if(s.adaptive!==false&&id!==round.target&&!round.retry&&deck.length<195&&deck.length-answers.length>=4){
  deck.splice(answers.length+4,0,{choices:[...round.choices].reverse(),target:round.target,retry:true});
 }
 return {...s,deck,answers,review:true};
}
export function spotNext(s,countries,random=Math.random){
 if(!s.review)return s;
 if(s.answers.length<s.deck.length)return {...s,review:false};
 const next=newSpot(countries,random,s.difficulty??'all',s.adaptive!==false);
 const last=s.deck.at(-1).choices;
 if(next.deck.length>1&&next.deck[0].choices.every(id=>last.includes(id))){
  [next.deck[0],next.deck[1]]=[next.deck[1],next.deck[0]];
 }
 const {streak,best}=spotStreaks(s);
 return {...next,mapStyle:s.mapStyle??'nasa',previousAnswered:spotAnswered(s),previousCorrect:spotScore(s),previousStreak:streak,previousBestStreak:best};
}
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
  if(!Array.isArray(s.deck)||!s.deck.length||s.deck.length>195||!Array.isArray(s.answers)||s.answers.length>s.deck.length||typeof s.review!=='boolean'||(s.review&&!s.answers.length)||(!s.review&&s.answers.length===s.deck.length))return false;
  const priorAnswered=s.previousAnswered??0,priorCorrect=s.previousCorrect??0;
  if(!Number.isSafeInteger(priorAnswered)||priorAnswered<0||!Number.isSafeInteger(priorCorrect)||priorCorrect<0||priorCorrect>priorAnswered||!Number.isSafeInteger(priorAnswered+s.answers.length))return false;
  if(s.difficulty!==undefined&&!spotDifficulties.some(([id])=>id===s.difficulty))return false;
  if(s.adaptive!==undefined&&typeof s.adaptive!=='boolean')return false;
  if(s.mapStyle!==undefined&&!['flat','nasa'].includes(s.mapStyle))return false;
  const streak=s.previousStreak??0,best=s.previousBestStreak??0;
  if(!Number.isSafeInteger(streak)||!Number.isSafeInteger(best)||streak<0||best<streak||best>priorCorrect)return false;
  const keys=new Set(),retries=new Set();
  for(const q of s.deck){
   if(!q||!Array.isArray(q.choices)||q.choices.length!==2||q.choices[0]===q.choices[1]||!q.choices.every(id=>ids.has(id))||!q.choices.includes(q.target)||!pairNote(q.choices))return false;
   const key=pairKey(q.choices);
   if(q.retry===true){if(!keys.has(key)||retries.has(key))return false;retries.add(key);}
   else {if(keys.has(key)||q.retry!==undefined)return false;keys.add(key);}
  }
  return s.answers.every((id,i)=>id===null||s.deck[i].choices.includes(id));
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
