import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import countries from './countries.json';
import {createRound, matchesName, letterHint} from './game';
import {Icon} from './Icons';
import {SatelliteMap} from './SatelliteMap';
import './styles.css';

function Help({dialog}) {
  return <dialog ref={dialog} aria-labelledby="help-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="help-body">
      <div className="help-title"><h2 id="help-title">How to play</h2><button className="icon-button" aria-label="Close help" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <p>Look at the national flag and find the amber highlight on the satellite map. Use the map controls to take a closer look.</p>
      <h3>Type answer</h3><p>Enter the English country name and press Enter. Capitals, spaces, accents, hyphens and apostrophes all count.</p>
      <h3>Multiple choice</h3><p>Pick one of four names. You can switch modes at any time during a round.</p>
      <p>Use <strong>Reveal letter</strong> for a spelling hint. Each press uncovers the next letter, in either mode.</p>
      <p>A correct answer moves you to a new country. After a miss, you can keep trying.</p>
      <details><summary>Accepted country names (195)</summary>
        <p>The set covers the 193 UN members, Palestine and Vatican City. These are the exact spellings used in both modes.</p>
        <ul className="country-list">{countries.map(c=><li key={c.id}>{c.name}</li>)}</ul>
      </details>
      <p className="credits">Satellite imagery from NASA Blue Marble. Country boundaries from Natural Earth. Flag artwork from Flagcdn. Country data from <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">Countries</a> (ODbL).</p>
    </div>
  </dialog>;
}

function LetterHint({name, solved}) {
  const [count, setCount] = useState(0);
  const {prefix, maskedRest, total} = letterHint(name, count);
  return <div className="letter-hint">
    <button type="button" className="hint-button" aria-controls="hint-spelling"
      disabled={solved || count >= total}
      onClick={()=>setCount(current=>Math.min(current + 1, total))}>
      <Icon name="bulb" size={16}/>Reveal letter
    </button>
    <span id="hint-spelling" aria-live="polite" aria-atomic="true">
      {count > 0 && <>
        <span aria-hidden="true" className="hint-spelling">{prefix}<span>{maskedRest}</span></span>
        <span className="sr-only">{count} of {total} letters revealed. {prefix.trimEnd()}</span>
      </>}
    </span>
  </div>;
}

function PracticeTools({theme, themeLabel, onHelp, onToggleTheme, className = ''}) {
  return <div className={'practice-tools ' + className}>
    <span className="country-count"><Icon name="globe" size={15}/>195 countries</span>
    <div className="utility-actions">
      <button type="button" onClick={onHelp} aria-label="How to play">
        <Icon name="help" size={17}/><span>How to play</span>
      </button>
      <button type="button" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
        <Icon name={theme==='dark'?'sun':'moon'} size={17}/>
      </button>
    </div>
  </div>;
}

// Follow the keyboard with a compositor-friendly transform rather than scrollBy.
function useMobileKeyboard(input, mode) {
  useEffect(()=>{
    if(mode !== 'type' || !input.current) return;
    const field = input.current;
    const row = field.closest('.entry-row');
    const practice = field.closest('.practice');
    if(!row || !practice) return;
    const viewport = window.visualViewport;
    const mobile = window.matchMedia('(max-width: 620px) and (pointer: coarse)');
    const visibleHeight = ()=>viewport?.height ?? window.innerHeight;
    let restingHeight = visibleHeight();
    let applied = 0;
    let frame = 0;
    let lastTime = 0;
    let focusTimer = 0;

    function targetOffset() {
      const height = visibleHeight();
      if(!mobile.matches || (viewport && Math.abs(viewport.scale - 1) > .05)) return 0;
      if(document.activeElement !== field) {
        restingHeight = height;
        return 0;
      }
      restingHeight = Math.max(restingHeight, height);
      // Ignore small viewport changes caused by browser toolbars.
      const keyboard = Math.max(restingHeight, document.documentElement.clientHeight) - height > 100;
      if(!keyboard) return 0;
      const bottom = (viewport?.offsetTop ?? 0) + height;
      // Undo our own transform in the measurement. Native Safari panning is
      // already reflected in the rect and visual viewport offset.
      const naturalBottom = row.getBoundingClientRect().bottom + applied;
      return Math.max(0, naturalBottom - bottom + 12);
    }

    function render(time) {
      frame = 0;
      const target = targetOffset();
      const dt = lastTime ? Math.min(50, Math.max(1, time - lastTime)) : 16.7;
      lastTime = time;
      // Short frame-rate-independent easing also handles discrete resize events.
      const next = applied + (target - applied) * (1 - Math.exp(-dt / 45));
      applied = Math.abs(target - next) < .5 ? target : next;
      if(applied > 0) {
        practice.style.setProperty('--keyboard-transform', 'translate3d(0, ' + -applied + 'px, 0)');
      } else {
        practice.style.removeProperty('--keyboard-transform');
      }
      if(Math.abs(target - applied) > .1) {
        frame = requestAnimationFrame(render);
      } else {
        lastTime = 0;
      }
    }

    function update() {
      if(!frame) frame = requestAnimationFrame(render);
    }

    function onFocus() {
      update();
      clearTimeout(focusTimer);
      focusTimer = window.setTimeout(update, 350);
    }
    function onBlur() {
      clearTimeout(focusTimer);
      update();
    }
    field.addEventListener('focus', onFocus);
    field.addEventListener('blur', onBlur);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, {passive:true});
    if(document.activeElement === field) onFocus();
    return ()=>{
      field.removeEventListener('focus', onFocus);
      field.removeEventListener('blur', onBlur);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
      clearTimeout(focusTimer);
      cancelAnimationFrame(frame);
      practice.style.removeProperty('--keyboard-transform');
    };
  },[input,mode]);
}

function App() {
  const [theme,setTheme] = useState(()=>document.documentElement.dataset.theme);
  useEffect(()=>{
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme==='dark'?'#101112':'#f7f8f2';
    try { localStorage.setItem('flags-theme',theme); } catch {}
  },[theme]);
  const themeLabel = theme==='dark'?'Switch to light mode':'Switch to dark mode';

  const [round,setRound] = useState(()=>createRound(countries));
  const [roundNumber,setRoundNumber] = useState(1);
  const [mode,setMode] = useState('type');
  const [guess,setGuess] = useState('');
  const [feedback,setFeedback] = useState(null);
  const [picked,setPicked] = useState('');
  const timer = useRef();
  const locked = useRef(false);
  const input = useRef(null);
  useMobileKeyboard(input, mode);
  const firstChoice = useRef(null);
  const help = useRef(null);
  const shouldFocus = useRef(false);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{
    if(shouldFocus.current && !help.current.open) {
      (mode==='type'?input.current:firstChoice.current)?.focus({preventScroll:true});
    }
    shouldFocus.current=false;
  },[round,mode]);
  function setAnswerMode(next){
    if(mode===next || locked.current) return;
    clearTimeout(timer.current);
    setFeedback(null); setPicked(''); setMode(next);
  }
  function submit(value) {
    if(locked.current) return;
    clearTimeout(timer.current);
    if(value===''){
      setFeedback('empty'); input.current?.focus();
      timer.current=setTimeout(()=>setFeedback(null),1600);
      return;
    }
    const correct = matchesName(value,round.target.name);
    setPicked(value);
    setFeedback(correct?'correct':'incorrect');
    if(correct) {
      locked.current=true;
      timer.current=setTimeout(()=>{
        shouldFocus.current=true;
        setRound(createRound(countries,round.target.id)); setRoundNumber(n=>n+1);
        setGuess(''); setFeedback(null); setPicked(''); locked.current=false;
      },1000);
    } else {
      if(mode==='type') input.current?.select();
      timer.current=setTimeout(()=>{setFeedback(null);setPicked('')},1500);
    }
  }
  const msg = feedback==='correct'?'Correct!':feedback==='incorrect'?'Incorrect. Try again.':feedback==='empty'?'Enter a country name.':'';
  return <>
    <main className="practice">
      <section className="intro" aria-labelledby="prompt">
        <div className="round-bar">
          <div className="round" aria-live="polite" aria-atomic="true"><span aria-hidden="true"/><span>Round {String(roundNumber).padStart(2,'0')}</span></div>
          <PracticeTools className="mobile-tools" theme={theme} themeLabel={themeLabel} onHelp={()=>help.current.showModal()} onToggleTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>
        </div>
        <h1 id="prompt">Name the country<span>.</span></h1>
        <p>Use the flag and the highlighted location to identify the country.</p>
      </section>
      <div className="clues">
        <figure className="clue">
          <div className="flag-picture">
            <div className="registrations" aria-hidden="true"><i/><i/><i/><i/></div>
            <img key={round.target.id} className="flag" src={'/flags/'+round.target.id+'.svg'} alt="National flag of the country to identify" draggable="false"/>
          </div>
          <figcaption><span className="caption-label"><Icon name="flag" size={19}/>National flag</span></figcaption>
        </figure>
        <figure className="clue">
          <SatelliteMap key={round.target.id} country={round.target}/>
          <figcaption><span className="caption-label"><Icon name="globe" size={19}/>Satellite map</span><span className="legend"><i/>Target country</span></figcaption>
        </figure>
      </div>
      <section className="answer-card" aria-labelledby="answer-heading">
        <div className="answer-top">
          <h2 id="answer-heading">Your answer</h2>
          <div className="mode-switch" role="group" aria-label="Answer mode">
            <button aria-pressed={mode==='type'} onClick={()=>setAnswerMode('type')} aria-disabled={feedback==='correct'}><Icon name="keyboard" size={17}/>Type answer</button>
            <button aria-pressed={mode==='choice'} onClick={()=>setAnswerMode('choice')} aria-disabled={feedback==='correct'}><Icon name="grid" size={16}/>Multiple choice</button>
          </div>
        </div>
        {mode==='type'? <form onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)submit(guess)}}>
          <label className="sr-only" htmlFor="country-name">Country name</label>
          <div className="entry-row">
            <input id="country-name" ref={input} type="text" value={guess} placeholder="Enter the country name…" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="go" readOnly={feedback==='correct'} aria-describedby="answer-note"
              className={feedback || ''} onKeyDown={e=>{if(e.key==='Enter' && (e.nativeEvent.isComposing || e.nativeEvent.keyCode===229))e.preventDefault()}}
              onChange={e=>{setGuess(e.target.value);if(feedback && !locked.current){clearTimeout(timer.current);setFeedback(null)}}}/>
            <button className="submit" type="submit" aria-disabled={feedback==='correct'}>Check answer<Icon name="enter" size={16}/></button>
          </div>
        </form>:<div className="choices" role="group" aria-label="Country choices">
          {round.choices.map((c,index)=><button ref={index===0?firstChoice:undefined} key={c.id} onClick={()=>submit(c.name)} aria-disabled={feedback==='correct'} className={picked===c.name?feedback||'':''}>
            <span className="choice-letter" aria-hidden="true">{'ABCD'[index]}</span>{c.name}
          </button>)}
        </div>}
        <LetterHint key={round.target.id} name={round.target.name} solved={feedback==='correct'}/>
        <div className="note-row">
          <span id="answer-note"><Icon name={mode==='type'?'info':'grid'} size={15}/>{mode==='type'?'Match capital letters, accents, punctuation and spaces exactly.':'Choose the name that matches both clues.'}</span>
          <span role="status" aria-live="polite" aria-atomic="true" className={'feedback '+(feedback||'')}>{msg&&<><Icon name={feedback==='correct'?'check':'info'} size={16}/>{msg}</>}</span>
        </div>
      </section>
      <footer className="desktop-tools"><PracticeTools theme={theme} themeLabel={themeLabel} onHelp={()=>help.current.showModal()} onToggleTheme={()=>setTheme(theme==='dark'?'light':'dark')}/></footer>
    </main>
    <Help dialog={help}/>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
