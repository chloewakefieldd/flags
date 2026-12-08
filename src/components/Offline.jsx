import React,{useEffect,useState} from 'react';
// Registration and activation promises can otherwise remain pending indefinitely.
function withDeadline(promise,ms,message){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]).finally(()=>clearTimeout(timer));
}
export function Offline(){
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [ready,setReady]=useState(false);
  const supported=typeof navigator!=='undefined'&&'serviceWorker' in navigator&&window.isSecureContext;
  useEffect(()=>{
    if(!supported)return;
    let active=true;
    navigator.serviceWorker.getRegistration('/').then(r=>{if(active)setReady(!!r?.active);}).catch(()=>{});
    return ()=>{active=false;};
  },[supported]);
  async function enable(){
    setBusy(true);setMessage('Preparing the offline country collection…');
    try{
      const registration=await withDeadline(navigator.serviceWorker.register('/sw.js',{scope:'/'}),20000,'Offline registration did not respond. Try again.');
      const worker=registration.installing??registration.waiting??registration.active;
      if(!worker)throw Error('No offline worker was returned.');
      if(worker.state!=='activated'&&worker.state!=='installed'){
        await new Promise((resolve,reject)=>{
          const check=()=>{if(worker.state==='activated'||worker.state==='installed'){cleanup();resolve();}else if(worker.state==='redundant'){cleanup();reject(Error('Offline download failed.'));}};
          const timer=setTimeout(()=>{cleanup();reject(Error('Offline download has not finished. Try again.'));},80000);
          const cleanup=()=>{clearTimeout(timer);worker.removeEventListener('statechange',check);};
          worker.addEventListener('statechange',check);check();
        });
      }
      if(!registration.active||registration.active.state!=='activated')await withDeadline(navigator.serviceWorker.ready,15000,'Offline collection downloaded but activation did not finish. Try again.');
      setReady(true);setMessage('Offline collection is ready. If an update is waiting, close all app tabs and reopen.');
    }catch(error){setMessage(error.message||'Offline setup failed.');}
    finally{setBusy(false);}
  }
  return <section className="offline-settings"><h3>Offline practice</h3>
    <p>{supported?'Download all 195 countries for offline play. On iPhone, install via Share → Add to Home Screen.':'Offline setup requires a secure HTTPS connection and service-worker support.'}</p>
    {supported&&<button type="button" className="hint-button" disabled={busy} onClick={enable}>{busy?'Preparing…':ready?'Check offline installation':'Enable offline practice'}</button>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
