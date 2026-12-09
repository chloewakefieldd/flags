// Local presentation preference, separate from the learning ledger.
export const flagFactRotationKey='flags-fact-rotation-v1';
// Each country has the same six topics. Tests enforce this without loading
// the full catalogue just to rotate an index.
export const factsPerCountry=6;
export function createFlagFactRotation(storage){
  let memory={};
  function read(){
    try{
      const parsed=JSON.parse(storage?.getItem(flagFactRotationKey)??'{}');
      if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){
        return {...memory,...Object.fromEntries(Object.entries(parsed).filter(([id,index])=>/^[a-z]{2}$/.test(id)&&Number.isSafeInteger(index)&&index>=0))};
      }
    }catch{}
    return memory;
  }
  function last(id,count){
    const index=read()[id];
    return Number.isSafeInteger(index)&&index>=0?index%count:0;
  }
  function next(id,count){
    if(!/^[a-z]{2}$/.test(id)||!Number.isSafeInteger(count)||count<=0)throw new Error('Invalid flag fact selection');
    const saved=read(), previous=saved[id];
    const index=Number.isSafeInteger(previous)&&previous>=0?(previous+1)%count:0;
    memory={...saved,[id]:index};
    try{storage?.setItem(flagFactRotationKey,JSON.stringify(memory));}catch{}
    return index;
  }
  function clear(){
    memory={};
    try{storage?.removeItem(flagFactRotationKey);}catch{}
  }
  return {last,next,clear};
}
