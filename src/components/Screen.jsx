import React,{useEffect,useRef} from 'react';
import {Icon} from '../Icons';
export function Screen({title,onClose,navigate,screen,children,headerAction,wide=false}){
  const heading=useRef(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[screen,title]);
  return <main className={"secondary-screen help-body"+(screen==='progress'?' progress-screen':'')+(screen==='games'?' games-screen':'')+(wide?' wide-screen':'')} aria-labelledby="screen-title">
    <nav className="screen-navigation" aria-label="Main navigation">
      <button className="hint-button" onClick={()=>navigate('practice')}><Icon name="flag" size={18}/>Practice</button>
      <button className="hint-button" aria-current={screen==='explore'?'page':undefined} onClick={()=>navigate('explore')}><Icon name="book" size={18}/>Explore</button>
      <button className="hint-button" onClick={()=>navigate(screen==='games'?'settings':'new-game')}><Icon name={screen==='games'?'settings':'game'} size={18}/>{screen==='games'?'Settings':'New game'}</button>
      <button className="hint-button" aria-current={screen==='progress'?'page':undefined} onClick={()=>navigate('progress')}><Icon name="stats" size={18}/>Progress</button>
    </nav>
    <div className="help-title"><h1 id="screen-title" ref={heading} tabIndex={-1}>{title}</h1>{headerAction??(onClose&&<button className="icon-button" aria-label={'Close '+title.toLowerCase()} onClick={onClose}><Icon name="close"/></button>)}</div>
    {children}
  </main>;
}
