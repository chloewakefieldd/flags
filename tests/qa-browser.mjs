// Keep browser teardown bounded without suppressing any application assertion.
// WebKit can hang during graceful browser shutdown even after contexts close.
// Its managed server exposes a supported kill-and-wait operation.
async function bounded(operation,ms){
  let timer;
  try{
    return await Promise.race([
      Promise.resolve().then(operation).then(()=>true),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ms);})
    ]);
  }finally{clearTimeout(timer);}
}
export async function closeManagedServer(server,{graceMs=3000,killMs=5000}={}){
  if(await bounded(()=>server.close(),graceMs))return;
  console.warn('WebKit graceful shutdown exceeded '+graceMs+'ms; terminating this test browser.');
  if(!await bounded(()=>server.kill(),killMs))throw Error('WebKit managed browser termination timed out');
}
export async function launchQaBrowser(engine,options={}){
  if(engine.name()!=='webkit'){
    const browser=await engine.launch(options);
    return {browser,close:()=>browser.close()};
  }
  // A native preflight may have already launched and validated this exact
  // browser version. Each test still creates its own isolated contexts.
  const endpoint=process.env.QA_WEBKIT_ENDPOINT;
  if(endpoint){
    const url=new URL(endpoint);
    if(url.protocol!=='ws:'||!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Expected a loopback WebKit server');
    const browser=await engine.connect(endpoint,{timeout:15000});
    return {browser,close:()=>browser.close()};
  }
  const server=await engine.launchServer({...options,host:'127.0.0.1'});
  try{
    const browser=await engine.connect(server.wsEndpoint(),{timeout:15000});
    return {browser,close:()=>closeManagedServer(server)};
  }catch(error){
    await closeManagedServer(server);
    throw error;
  }
}
