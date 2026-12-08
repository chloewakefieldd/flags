import {useEffect} from 'react';
// Follow the keyboard with a compositor-friendly transform rather than scrollBy.
export function useMobileKeyboard(input, mode, completed, active=true) {
  useEffect(()=>{
    if(!active || mode !== 'type' || !input.current) return;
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
  },[input,mode,completed,active]);
}

