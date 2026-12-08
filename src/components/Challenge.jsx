import React,{useRef,useState} from 'react';
import {clueNames} from '../learning';

export function Challenge({challenge, code, onStart, onClose}) {
  const [message,setMessage]=useState('');
  const field=useRef(null);
  if(!challenge)return <main className="secondary-screen challenge-screen"><h1>Challenge unavailable</h1><p>This link is incomplete or uses an unknown challenge format.</p><button className="submit" onClick={onClose}>Back to practice</button></main>;
  const url=new URL(location.pathname,location.origin);
  url.hash='challenge/'+code;
  const {settings,score}=challenge;
  async function copy(){
    try{await navigator.clipboard.writeText(url.href);setMessage('Link copied.');}
    catch{field.current.focus();field.current.select();setMessage('Link selected. Use your device’s copy command.');}
  }
  return <main className="secondary-screen challenge-screen">
    <button className="hint-button" onClick={onClose}>Back to practice</button>
    <h1>Country challenge</h1><p>{settings.region} · {clueNames[settings.clue]} · 10 countries</p>
    <p>One attempt per country. Everyone gets the same questions and choices in the same order.</p>
    {score!==null&&<p className="challenge-score">Score to beat <strong>{score}/10</strong></p>}
    <button className="submit" onClick={onStart}>Play challenge</button>
    <label className="setting-field">Challenge link<input ref={field} readOnly value={url.href} onFocus={e=>e.target.select()}/></label>
    <div className="challenge-actions"><button className="hint-button" onClick={copy}>Copy link</button>
      {navigator.share&&<button className="hint-button" onClick={async()=>{try{await navigator.share({title:'Country challenge',text:score===null?'Try these 10 countries.':`I scored ${score}/10. Can you beat it?`,url:url.href});}catch(e){if(e.name!=='AbortError')setMessage('Use Copy link to share this challenge.');}}}>Share…</button>}
    </div><span role="status">{message}</span>
  </main>;
}
