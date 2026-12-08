import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import countries from './countries.json';
import {createRound, matchesName, letterHint} from './game';
import {Icon} from './Icons';
import {SatelliteMap, preloadCountryOutline} from './SatelliteMap';
import './styles.css';

function Help({dialog}) {
  return <dialog ref={dialog} aria-labelledby="help-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="help-body">
      <div className="help-title"><h2 id="help-title">How to play</h2><button className="icon-button" aria-label="Close help" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <p>Look at the national flag and find the amber highlight on the satellite map. Use the map controls, pinch on a touchscreen, or hold Ctrl or Command while scrolling over the map to take a closer look.</p>
      <h3>Type answer</h3><p>Enter the English country name and press Enter. Capitals, spaces, accents, hyphens and apostrophes all count.</p>
      <h3>Multiple choice</h3><p>Pick one of four names, or press A, B, C or D on a keyboard. You can switch modes at any time during a round.</p>
      <p>In Type answer mode, use <strong>Reveal letter</strong> for a spelling hint. Each press uncovers the next letter.</p>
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
      <Icon name="bulb" size={18}/>Reveal letter
    </button>
    <span id="hint-spelling" aria-live="polite" aria-atomic="true">
      {count > 0 && <>
        <span aria-hidden="true" className="hint-spelling">{prefix}<span>{maskedRest}</span></span>
        <span className="sr-only">{count} of {total} letters revealed. {prefix.trimEnd()}</span>
      </>}
    </span>
  </div>;
}

// Measure the actual slot, not container query height units (which can be
// reported inconsistently by WebKit for a stretching grid item).
function Flag({country}) {
  const slot = useRef(null);
  const image = useRef(null);
  function fit() {
    const box = slot.current;
    const img = image.current;
    if(!box || !img || !img.naturalWidth || !img.naturalHeight) return;
    const {width,height} = box.getBoundingClientRect();
    const scale = Math.min(width/img.naturalWidth,height/img.naturalHeight);
    if(!(scale>0)) return;
    img.style.width = img.naturalWidth*scale+'px';
    img.style.height = img.naturalHeight*scale+'px';
    img.dataset.fitted = 'true';
  }
  useLayoutEffect(()=>{
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(slot.current);
    return ()=>observer.disconnect();
  },[country.id]);
  return <div className="flag-picture" ref={slot}>
    <img ref={image} className={'flag'+(country.id==='np'?' flag-shaped':'')} src={'/flags/'+country.id+'.svg'}
      onLoad={fit} alt="National flag of the country to identify" draggable="false"/>
  </div>;
}

function PracticeTools({theme, themeLabel, onHelp, onToggleTheme}) {
  return <div className="practice-tools">
    <span className="country-count"><Icon name="globe" size={18}/>195 countries</span>
    <div className="utility-actions">
      <button type="button" onClick={onHelp} aria-label="How to play" title="How to play">
        <Icon name="help" size={18}/><span>How to play</span>
      </button>
      <button type="button" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
        <Icon name={theme==='dark'?'sun':'moon'} size={18}/>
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
    const mobile = window.matchMedia('(pointer: coarse)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visibleHeight = ()=>viewport?.height ?? window.innerHeight;
    let restingHeight = visibleHeight();
    let layoutWidth = document.documentElement.clientWidth;
    let keyboardWasOpen = false;
    let originalScroll = window.scrollY;
    let manuallyScrolled = false;
    let applied = 0;
    let frame = 0;
    let lastTime = 0;
    let focusTimer = 0;

    function targetOffset() {
      const height = visibleHeight();
      if(!mobile.matches || (viewport && Math.abs(viewport.scale - 1) > .05)) return 0;
      const root = document.documentElement;
      if(root.clientWidth!==layoutWidth) {
        layoutWidth=root.clientWidth;
        restingHeight=Math.max(height,root.clientHeight);
        keyboardWasOpen=false;
        originalScroll=window.scrollY;
      }
      const focused=document.activeElement===field;
      if(!keyboardWasOpen && !focused) restingHeight=height;
      else restingHeight=Math.max(restingHeight,height);
      // Ignore small viewport changes caused by browser toolbars.
      const keyboard = Math.max(restingHeight, root.clientHeight) - height > 100;
      if(!keyboard || (!focused && !keyboardWasOpen)) {
        if(keyboardWasOpen) {
          keyboardWasOpen=false;
          restingHeight=height;
          if(!manuallyScrolled && Math.abs(window.scrollY-originalScroll)>1) {
            window.scrollTo({top:originalScroll,behavior:'instant'});
          }
        }
        return 0;
      }
      keyboardWasOpen=true;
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
      const next = reducedMotion.matches ? target : applied + (target - applied) * (1 - Math.exp(-dt / 45));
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
      if(!keyboardWasOpen) {
        originalScroll=window.scrollY;
        manuallyScrolled=false;
      }
      update();
      clearTimeout(focusTimer);
      focusTimer = window.setTimeout(update, 350);
    }
    function onBlur() {
      clearTimeout(focusTimer);
      update();
    }
    function onUserScroll(event) {
      if(keyboardWasOpen && !event.target.closest?.('.world')) manuallyScrolled=true;
    }
    window.addEventListener('touchmove',onUserScroll,{passive:true});
    field.addEventListener('focus', onFocus);
    field.addEventListener('blur', onBlur);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, {passive:true});
    if(document.activeElement === field) onFocus();
    return ()=>{
      window.removeEventListener('touchmove',onUserScroll);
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
  const [mode,setMode] = useState(()=>{
    try { return localStorage.getItem('flags-answer-mode')==='choice'?'choice':'type'; }
    catch { return 'type'; }
  });
  useEffect(()=>{
    try { localStorage.setItem('flags-answer-mode',mode); } catch {}
  },[mode]);
  const nextRound = useRef(null);
  useEffect(()=>{
    const next = createRound(countries,round.target.id);
    nextRound.current = {after:round.target.id,round:next};
    const flag = new Image();
    flag.src = '/flags/'+next.target.id+'.svg';
    nextRound.current.ready = Promise.allSettled([flag.decode(),preloadCountryOutline(next.target.id)]);
  },[round]);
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
      timer.current=setTimeout(async ()=>{
        const upcoming = nextRound.current?.after===round.target.id ? nextRound.current : null;
        if(upcoming?.ready) {
          // Normally already decoded. Do not block the quiz on a failed or slow asset.
          await Promise.race([upcoming.ready,new Promise(resolve=>setTimeout(resolve,400))]);
        }
        shouldFocus.current=true;
        setRound(upcoming?.round ?? createRound(countries,round.target.id)); setRoundNumber(n=>n+1);
        setGuess(''); setFeedback(null); setPicked(''); locked.current=false;
      },1000);
    } else {
      if(mode==='type') input.current?.select();
      timer.current=setTimeout(()=>{setFeedback(null);setPicked('')},1500);
    }
  }
  useEffect(()=>{
    if(mode!=='choice') return;
    function onKey(event) {
      if(event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || help.current?.open) return;
      if(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input,textarea,select'))) return;
      const index = ['a','b','c','d'].indexOf(event.key.toLowerCase());
      if(index<0 || locked.current) return;
      event.preventDefault();
      submit(round.choices[index].name);
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[mode,round]);
  const msg = feedback==='correct'?'Correct!':feedback==='incorrect'?'Incorrect. Try again.':feedback==='empty'?'Enter a country name.':'';
  return <>
    <main className="practice">
      <section className="intro" aria-labelledby="prompt">
        <div className="round-bar">
          <div className="round" aria-live="polite" aria-atomic="true"><span aria-hidden="true"/><span>Round {String(roundNumber).padStart(2,'0')}</span></div>
          <PracticeTools theme={theme} themeLabel={themeLabel} onHelp={()=>help.current.showModal()} onToggleTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>
        </div>
        <h1 id="prompt">Name the country<span>.</span></h1>
      </section>
      <div className="clues" key={round.target.id}>
        <figure className="clue flag-clue">
          <Flag country={round.target}/>
        </figure>
        <figure className="clue">
          <SatelliteMap country={round.target}/>
        </figure>
      </div>
      <section className="answer-card" aria-label="Answer">
        <div className="answer-layout">
        <div className="answer-top">
          <div className="mode-switch" role="group" aria-label="Answer mode">
            <button aria-pressed={mode==='type'} onClick={()=>setAnswerMode('type')} aria-disabled={feedback==='correct'}><Icon name="keyboard" size={18}/>Type answer</button>
            <button aria-pressed={mode==='choice'} onClick={()=>setAnswerMode('choice')} aria-disabled={feedback==='correct'}><Icon name="grid" size={18}/>Multiple choice</button>
          </div>
        </div>
        <div className="answer-body">{mode==='type'? <form onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)submit(guess)}}>
          <label className="sr-only" htmlFor="country-name">Enter the country name exactly</label>
          <div className="entry-row">
            <div className="answer-field">
            <input id="country-name" ref={input} type="text" value={guess} placeholder={feedback==='empty'?'Enter a country name…':'Enter the country name exactly…'} aria-invalid={feedback==='incorrect' || feedback==='empty'} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="go" readOnly={feedback==='correct'}
              className={feedback || ''} onKeyDown={e=>{if(e.key==='Enter' && (e.nativeEvent.isComposing || e.nativeEvent.keyCode===229))e.preventDefault()}}
              onChange={e=>{setGuess(e.target.value);if(feedback && !locked.current){clearTimeout(timer.current);setFeedback(null)}}}/>
            {feedback && <span className={'field-feedback '+feedback} aria-hidden="true"><span className="feedback-word">{feedback==='correct'?'Correct':feedback==='incorrect'?'Try again':'Required'}</span><Icon name={feedback==='correct'?'check':feedback==='incorrect'?'close':'info'} size={19}/></span>}
            </div>
            <button className="submit" type="submit" aria-label="Check answer" aria-disabled={feedback==='correct'}><span>Check<span className="submit-long"> answer</span></span><Icon name="enter" size={18}/></button>
          </div>
        </form>:<div className="choices" role="group" aria-label="Country choices">
          {round.choices.map((c,index)=><button ref={index===0?firstChoice:undefined} key={c.id} aria-keyshortcuts={'ABCD'[index]} onClick={()=>submit(c.name)} aria-disabled={feedback==='correct'} className={picked===c.name?feedback||'':''}>
            <span className="choice-letter" aria-hidden="true">{'ABCD'[index]}</span><span className="choice-name">{c.name}</span><span className={'choice-feedback '+(picked===c.name?feedback||'':'')} aria-hidden="true">{picked===c.name && feedback && <Icon name={feedback==='correct'?'check':'close'} size={19}/>}</span>
          </button>)}
        </div>}</div>
        <div className="hint-area" hidden={mode!=='type'}><LetterHint key={round.target.id} name={round.target.name} solved={feedback==='correct'}/></div>
        </div>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{msg}</span>
      </section>
    </main>
    <Help dialog={help}/>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
