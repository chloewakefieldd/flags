import React,{useState} from 'react';
import countries from '../countries.json';
import {progressBackup,parseProgressBackup} from '../learning';
import {readGameResults,parseGameResults} from '../engine/game-results';
export function ProgressBackup({stats,epoch,onImport}){
 const [pending,setPending]=useState(null),[message,setMessage]=useState('');
 function download(){
  const data={...progressBackup(stats),games:readGameResults(epoch,countries)};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='flags-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <div className="progress-backup">
  <button type="button" className="hint-button" onClick={download}>Export progress</button>
  <label className="backup-import">Import progress<input type="file" accept=".json,application/json" aria-label="Import progress file" onChange={async e=>{
   const file=e.target.files?.[0];e.target.value='';setPending(null);if(!file)return;
   try{if(file.size>2000000)throw Error('Progress file is too large.');const data=JSON.parse(await file.text());setPending({stats:parseProgressBackup(data,countries),games:parseGameResults(data.games,countries)});setMessage('Valid backup. Replace current learning history?');}
   catch(error){setMessage(error.message||'Unable to read progress file.');}
  }}/></label>
  {message&&<p role="status">{message}</p>}
  {pending&&<div className="backup-actions"><button type="button" className="hint-button" onClick={()=>{if(onImport(pending.stats,pending.games)){setPending(null);setMessage('Progress imported.');}else setMessage('Could not save imported progress.');}}>Replace progress</button><button type="button" className="hint-button" onClick={()=>{setPending(null);setMessage('Import cancelled.');}}>Cancel import</button></div>}
 </div>;
}
