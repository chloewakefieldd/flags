import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Icon} from './Icons';
import {outlineMetrics,fitOutline,mapZoomLimit,focusOutline,fitFocusedOutline,focusedZoomLimit,focusedViewHeight} from './engine/geography';

const levels = [1, 1.6, 2.7, 4.5, 8, 14, 24, 40, 64, 100, 160, 240];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// Share in-flight and completed outline requests with the next-round preloader.
const outlineCache = new Map();
const resolvedOutlines = new Map();
export function preloadCountryOutline(id) {
  if(outlineCache.has(id)){
    const existing=outlineCache.get(id);outlineCache.delete(id);outlineCache.set(id,existing);return existing;
  }
  if(!outlineCache.has(id)) {
    const request = fetch('/geography/' + id + '.json')
      .then(response => {
        if(!response.ok) throw new Error('Outline unavailable');
        return response.json();
      })
      .then(path=>{
        if(outlineCache.get(id)===request) resolvedOutlines.set(id,path);
        return path;
      })
      .catch(() => {
        if(outlineCache.get(id) === request) outlineCache.delete(id);
        return '';
      });
    outlineCache.set(id,request);
    if(outlineCache.size > 195) {
      const oldest = outlineCache.keys().next().value;
      outlineCache.delete(oldest);
      resolvedOutlines.delete(oldest);
    }
  }
  return outlineCache.get(id);
}

export function SatelliteMap({country,autoFrame=false}) {
  const frame = useRef(null);
  const drag = useRef(null);
  const [size,setSize] = useState({w:540,h:270});
  const [camera,setCamera] = useState({zoom:1,centre:[180,90]});
  const current = useRef(camera);
  const destination = useRef(camera);
  const animation = useRef(0);
  const dimensions = useRef(size);
  dimensions.current = size;
  const zoomed = camera.zoom > 1.001;
  const [outline,setOutline] = useState(()=>resolvedOutlines.get(country.id) ?? '');
  const [outlineReady,setOutlineReady]=useState(()=>resolvedOutlines.has(country.id));
  const manuallyFramed=useRef(false);
  useEffect(() => {
    let active = true;
    preloadCountryOutline(country.id).then(path=>{if(active){setOutline(path);setOutlineReady(true);}});
    return ()=>{active = false;};
  }, [country.id]);
  useLayoutEffect(() => {
    function measure(w,h) {
      if(w<=0 || h<=0) return;
      const next={w,h};
      dimensions.current=next;
      setSize(previous=>previous.w===w && previous.h===h?previous:next);
    }
    // Measure before the first paint. ResizeObserver keeps subsequent changes
    // accurate, including fractional dimensions in WebKit.
    const element=frame.current;
    const rect=element.getBoundingClientRect();
    measure(rect.width,rect.height);
    // React may commit a new SVG layout synchronously. Coalesce observations
    // and publish outside the resize delivery cycle to avoid feedback loops.
    let pending=null, frameId=0;
    const observer = new ResizeObserver(([entry]) => {
      pending=entry.contentRect;
      if(frameId)return;
      frameId=requestAnimationFrame(()=>{
        frameId=0;
        if(pending){const {width,height}=pending;pending=null;measure(width,height);}
      });
    });
    observer.observe(element);
    return () => {observer.disconnect();if(frameId)cancelAnimationFrame(frameId);pending=null;};
  }, []);

  function bounds(cam, measured = dimensions.current) {
    const scale = Math.max(.001,Math.min(measured.w/360,measured.h/180))*cam.zoom;
    const width = measured.w/scale, naturalHeight = measured.h/scale;
    const height = autoFrame?focusedViewHeight(naturalHeight,cam.zoom):naturalHeight;
    const [cx,cy] = cam.centre;
    return {scale,width,height,left:cx-width/2,top:height>=180?(180-height)/2:clamp(cy-height/2,0,180-height)};
  }
  const {scale,width,height,left,top} = bounds(camera,size);
  const px = 1/scale;
  const metrics=useMemo(()=>outlineMetrics(outline,country.point[0]),[outline,country.id]);
  const focusedMetrics=useMemo(()=>autoFrame?focusOutline(outline,country.point):null,[autoFrame,outline,country.id]);
  const fitCountry=()=>autoFrame?fitFocusedOutline(focusedMetrics,dimensions.current,country.point):fitOutline(metrics,dimensions.current,country.point);
  const small=metrics?metrics.largest*scale<(autoFrame?16:6):country.area<65000;
  // Keep the locator centred on the actual geometry for compact countries.
  // For dispersed islands, retain the representative country location.
  const markerMetrics=autoFrame?focusedMetrics:metrics;
  const markerPoint=markerMetrics&&Math.max(markerMetrics.width,markerMetrics.height)<1?markerMetrics.centre:country.point;
  const [markerX,markerY]=markerPoint;
  const zoomLimit=autoFrame?focusedZoomLimit(size,true):mapZoomLimit(metrics,size);
  const zoomLimitRef=useRef(zoomLimit);
  zoomLimitRef.current=zoomLimit;
  const markerRadius = (zoomed ? 9 : 11) * px;
  const wrap = value => ((value%360)+360)%360;
  function constrain(zoom,centre) {
    if(zoom<=1.001) return {zoom:1,centre:[180,90]};
    const h = bounds({zoom,centre}).height;
    return {zoom,centre:[wrap(centre[0]),h>=180?90:clamp(centre[1],h/2,180-h/2)]};
  }
  function publish(next) {
    current.current=next;
    setCamera(next);
  }
  function stop() {
    cancelAnimationFrame(animation.current);
    animation.current=0;
    destination.current=current.current;
  }
  function move(next,animate=false,automatic=false) {
    if(!automatic)manuallyFramed.current=true;
    stop();
    destination.current=next;
    if(!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      publish(next);
      return;
    }
    const from=current.current, start=performance.now();
    const dx=((next.centre[0]-from.centre[0]+540)%360)-180;
    function tick(time) {
      const p=clamp((time-start)/180,0,1), e=1-(1-p)**3;
      const z=from.zoom*(next.zoom/from.zoom)**e;
      publish(p===1?next:constrain(z,[from.centre[0]+dx*e,from.centre[1]+(next.centre[1]-from.centre[1])*e]));
      animation.current=p<1?requestAnimationFrame(tick):0;
    }
    animation.current=requestAnimationFrame(tick);
  }
  // Frame the principal geographic cluster with surrounding context.
  // The full outline remains available at every zoom. Do not reset a
  // manually moved camera or change it when the answer is revealed.
  useLayoutEffect(()=>{
    if(!autoFrame||manuallyFramed.current||!outlineReady)return;
    const fitted=fitCountry();
    move(constrain(fitted.zoom,fitted.centre),false,true);
  },[autoFrame,outlineReady,focusedMetrics,size]);
  function changeLevel(direction) {
    const old=destination.current;
    const limit=zoomLimitRef.current;
    const available=[...levels.filter(z=>z<limit-.001),limit];
    const zoom=direction>0 ? (available.find(z=>z>old.zoom+.001)??limit) :
      ([...available].reverse().find(z=>z<old.zoom-.001)??1);
    move(constrain(zoom,old.zoom<=1?markerPoint:old.centre),true);
  }
  function atPoint(cam,newZoom,clientX,clientY) {
    const rect=frame.current.getBoundingClientRect(), old=bounds(cam);
    const fx=clamp((clientX-rect.left)/rect.width,0,1), fy=clamp((clientY-rect.top)/rect.height,0,1);
    const anchor=[old.left+fx*old.width,old.top+fy*old.height];
    const next=bounds({zoom:newZoom,centre:cam.centre});
    return constrain(newZoom,[anchor[0]+(.5-fx)*next.width,anchor[1]+(.5-fy)*next.height]);
  }
  function beginPan(clientX,clientY) {
    stop();
    const cam=current.current, box=bounds(cam);
    drag.current={x:clientX,y:clientY,cam,centre:[box.left+box.width/2,box.top+box.height/2]};
  }
  function dragTo(clientX,clientY) {
    const d=drag.current;
    if(!d)return;
    const box=bounds(d.cam);
    const sy=dimensions.current.h/box.height;
    move(constrain(d.cam.zoom,[d.centre[0]-(clientX-d.x)/box.scale,d.centre[1]-(clientY-d.y)/sy]));
  }
  function startPan(event) {
    if(event.pointerType==='touch' || current.current.zoom<=1 || event.button!==0)return;
    beginPan(event.clientX,event.clientY);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pan(event) {
    if(event.pointerType!=='touch')dragTo(event.clientX,event.clientY);
  }
  useEffect(()=>{
    const node=frame.current.querySelector('.world');
    let pinch=null;
    const points=touches=>({
      x:(touches[0].clientX+touches[1].clientX)/2,
      y:(touches[0].clientY+touches[1].clientY)/2,
      distance:Math.max(1,Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY))
    });
    function touchStart(event) {
      if(event.touches.length>=2) {
        event.preventDefault(); stop(); drag.current=null; pinch=points(event.touches);
      } else if(event.touches.length===1 && current.current.zoom>1.001) {
        event.preventDefault(); beginPan(event.touches[0].clientX,event.touches[0].clientY);
      }
    }
    function touchMove(event) {
      if(event.touches.length>=2) {
        event.preventDefault();
        const next=points(event.touches);
        if(pinch) {
          const cam=current.current, zoom=clamp(cam.zoom*next.distance/pinch.distance,1,zoomLimitRef.current);
          const anchored=atPoint(cam,zoom,pinch.x,pinch.y), box=bounds(anchored);
          move(constrain(zoom,[anchored.centre[0]-(next.x-pinch.x)/box.scale,anchored.centre[1]-(next.y-pinch.y)/(dimensions.current.h/box.height)]));
        }
        pinch=next;
      } else if(drag.current && current.current.zoom>1.001) {
        event.preventDefault(); dragTo(event.touches[0].clientX,event.touches[0].clientY);
      }
    }
    function touchEnd(event) {
      pinch=null; drag.current=null;
      if(event.touches.length===1 && current.current.zoom>1.001)beginPan(event.touches[0].clientX,event.touches[0].clientY);
    }
    function cancelTouch() { pinch=null; drag.current=null; }
    function wheel(event) {
      if(!event.ctrlKey && !event.metaKey)return;
      event.preventDefault();
      const cam=current.current;
      const unit=event.deltaMode===1?16:event.deltaMode===2?dimensions.current.h:1;
      const zoom=clamp(cam.zoom*Math.exp(-event.deltaY*unit*.0025),1,zoomLimitRef.current);
      move(atPoint(cam,zoom,event.clientX,event.clientY));
    }
    node.addEventListener('touchstart',touchStart,{passive:false});
    node.addEventListener('touchmove',touchMove,{passive:false});
    node.addEventListener('touchend',touchEnd);
    node.addEventListener('touchcancel',cancelTouch);
    node.addEventListener('wheel',wheel,{passive:false});
    return ()=>{
      cancelAnimationFrame(animation.current);
      node.removeEventListener('touchstart',touchStart);
      node.removeEventListener('touchmove',touchMove);
      node.removeEventListener('touchend',touchEnd);
      node.removeEventListener('touchcancel',cancelTouch);
      node.removeEventListener('wheel',wheel);
    };
  },[]);
  return <div className="map-shell">
    <div ref={frame} className={'map-picture'+(zoomed?' zoomed':'')}>
    <svg className="world" data-country={country.id} data-zoom={camera.zoom} viewBox={[left,top,width,height].join(' ')} preserveAspectRatio="none"
      role="img" aria-label="Unlabelled satellite world map. The target country is highlighted in amber."
      onPointerDown={startPan} onPointerMove={pan} onPointerUp={event=>{if(event.pointerType!=='touch')drag.current=null;}} onPointerCancel={event=>{if(event.pointerType!=='touch')drag.current=null;}} onLostPointerCapture={event=>{if(event.pointerType!=='touch')drag.current=null;}}>
      {[-360,0,360].map(offset=><g key={offset} transform={'translate('+offset+' 0)'}>
        <image href="/geography/earth.webp" x="0" y="0" width="360" height="180" preserveAspectRatio="none"/>
        {(small || !outline) && <g data-country-locator="" fill="none" stroke="#ffca83" strokeWidth={2*px}>
          <circle cx={markerX} cy={markerY} r={markerRadius} stroke="#282c26" strokeOpacity=".45" strokeWidth={4.5*px}/>
          <circle cx={markerX} cy={markerY} r={markerRadius}/>
          {!outline&&<circle cx={markerX} cy={markerY} r={2.7*px} fill="#ffd095" strokeWidth="0"/>}
        </g>}
        {outline && <g data-country-outline="" strokeLinejoin="round" fillRule="evenodd">
          <path d={outline} fill="none" stroke="#252820" strokeWidth={3.6*px} strokeOpacity=".78"/>
          <path d={outline} fill="#ffaf55" fillOpacity={autoFrame?.68:.85} stroke="#ffd29a" strokeWidth={small?1.1*px:1.65*px}/>
        </g>}
      </g>)}
    </svg>
    </div>
    <div className="map-toolbar">
    <span className="imagery-credit">NASA Blue Marble</span>
    <div className="map-controls" role="group" aria-label="Map controls">
      <button type="button" title="Zoom in" aria-label="Zoom in" disabled={camera.zoom>=zoomLimit-.001} onClick={()=>changeLevel(1)}><Icon name="plus" size={18}/></button>
      <button type="button" title="Zoom out" aria-label="Zoom out" disabled={!zoomed} onClick={()=>changeLevel(-1)}><Icon name="minus" size={18}/></button>
      <button type="button" aria-label={zoomed?'Show whole world':'Zoom to highlighted country'} title={zoomed?'Show whole world':'Zoom to highlighted country'} onClick={()=>move(zoomed?{zoom:1,centre:[180,90]}:(()=>{const fitted=fitCountry();return constrain(fitted.zoom,fitted.centre);})(),true)}><Icon name={zoomed?'globe':'locate'} size={18}/></button>
    </div>
    </div>
  </div>;
}
