import {preloadCountryOutline} from '../SatelliteMap';
function decodeFlag(id){
  const image=new Image();
  image.src='/flags/'+id+'.svg';
  return image.decode();
}
export function prepareRoundAssets(round,clue){
  if(!round)return Promise.resolve([]);
  const jobs=[];
  if(clue==='study'||clue==='both'||clue==='flag')jobs.push(decodeFlag(round.target.id));
  if(clue==='study'||clue==='both'||clue==='map'||clue==='outline')jobs.push(preloadCountryOutline(round.target.id));
  if(clue==='reverse')for(const country of round.choices)jobs.push(decodeFlag(country.id));
  return Promise.allSettled(jobs);
}
