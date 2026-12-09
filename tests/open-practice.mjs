// Seed an internal view for isolated browser tests, never a production route.
const installed=new WeakSet();
export async function openPractice(page,base,params={},options={}){
  if(!installed.has(page)){
    await page.addInitScript(()=>{
      if(new URLSearchParams(location.search).get('qaPractice')==='1'){
        history.replaceState({flagsView:'practice',game:'practice'},'');
      }
    });
    installed.add(page);
  }
  const url=new URL('/',base);
  url.searchParams.set('qaPractice','1');
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,String(value));
  return page.goto(url.href,options);
}
