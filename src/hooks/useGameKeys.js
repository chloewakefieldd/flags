import {useEffect} from 'react';
export function useGameKeys(handle){
 useEffect(()=>{
  const onKey=e=>{
   if(e.defaultPrevented||e.repeat||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
   const target=e.target,key=e.key.toLowerCase();
   if(target instanceof HTMLElement&&(target.isContentEditable||target.closest('input,textarea,select')||key==='enter'&&target.closest('button:not(:disabled),a,summary')))return;
   if(handle(key))e.preventDefault();
  };
  window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
 },[handle]);
}
