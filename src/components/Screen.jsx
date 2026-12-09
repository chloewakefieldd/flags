import React,{createContext,useContext,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Icon} from '../Icons';

export const NavigationContext=createContext(null);
// Keep small UI preferences across lazy screen unmounts, not in permanent storage.
export function useViewState(namespace,key,initial){
  const {viewMemory}=useContext(NavigationContext);
  const [value,setValue]=useState(()=>viewMemory.current[namespace]?.[key]??initial);
  useLayoutEffect(()=>{(viewMemory.current[namespace]??={})[key]=value;},[namespace,key,value,viewMemory]);
  return [value,setValue];
}
export function MainNavigation(){
  const {navigate,screen,hasGame,exam}=useContext(NavigationContext);
  const secondary=!['practice','games'].includes(screen);
  return <nav className="screen-navigation main-navigation utility-actions" aria-label="Main navigation">
    <button className="hint-button new-game-nav" aria-label="New game" onClick={()=>navigate('new-game')}><Icon name="game" size={18}/><span>New Game</span></button>
    {secondary&&<button className="hint-button return-game-nav" aria-label={hasGame?'Return to game':'Game selection'} onClick={()=>navigate('return-game')}><Icon name="next" size={18}/><span>{hasGame?'Return to game':'Game selection'}</span></button>}
    <button className="hint-button" aria-label="Statistics" title="Statistics" disabled={exam} aria-current={screen==='progress'?'page':undefined} onClick={()=>navigate('progress')}><Icon name="stats" size={18}/></button>
    <button className="hint-button" aria-label="Country explorer" title="Country explorer" disabled={exam} aria-current={screen==='explore'?'page':undefined} onClick={()=>navigate('explore')}><Icon name="book" size={18}/></button>
    <button className="hint-button screen-settings" aria-label="Settings" title="Settings" onClick={()=>navigate('settings')}><Icon name="settings" size={18}/></button>
  </nav>;
}
export function Screen({title,screen,children,headerAction,wide=false}){
  const heading=useRef(null);
  const {route,scrollPositions}=useContext(NavigationContext);
  useLayoutEffect(()=>{
    heading.current?.focus({preventScroll:true});
    window.scrollTo(0,scrollPositions.current[route]??0);
  },[route,scrollPositions]);
  useEffect(()=>{document.title=title+' · flags';return ()=>{document.title='flags · Country practice';};},[title]);
  return <main className={"secondary-screen help-body"+(screen==='progress'?' progress-screen':'')+(screen==='games'?' games-screen':'')+(wide?' wide-screen':'')} aria-labelledby="screen-title">
    <MainNavigation/>
    <div className="help-title"><h1 id="screen-title" ref={heading} tabIndex={-1}>{title}</h1>{headerAction}</div>
    {children}
  </main>;
}
