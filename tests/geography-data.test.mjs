import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {outlineMetrics,fitOutline,mapZoomLimit,focusOutline,fitFocusedOutline,focusedZoomLimit,focusedViewHeight} from '../src/engine/geography.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const outlines=await Promise.all(countries.map(async c=>[c,JSON.parse(await readFile(new URL('../public/geography/'+c.id+'.json',import.meta.url),'utf8'))]));
function areaKm2(path){
  let area=0;
  for(const part of path.match(/M[^M]+/g)??[]){
    const points=[...part.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[Number(m[1]),Number(m[2])]);
    assert.ok(points.length>=3,'Outline ring needs at least three vertices');
    let sum=0;
    for(let i=0;i<points.length;i++){
      const [x,y]=points[i], [u,v]=points[(i+1)%points.length];
      assert.ok([x,y,u,v].every(Number.isFinite));
      assert.ok(x>=0&&x<=360&&y>=0&&y<=180,'Coordinate outside world map');
      const dx=((u-x+540)%360)-180;
      sum+=dx*Math.PI/180*(Math.sin((90-y)*Math.PI/180)+Math.sin((90-v)*Math.PI/180));
    }
    area+=Math.abs(sum)*6371**2/2;
  }
  return area;
}
test('all 195 country outlines contain usable, geographically plausible geometry',()=>{
  assert.equal(outlines.length,195);
  const failures=[];
  for(const [country,path] of outlines){
    assert.equal(typeof path,'string',country.name);
    const metrics=outlineMetrics(path,country.point[0]);
    assert.ok(metrics&&metrics.width>0&&metrics.height>0,country.name);
    const estimated=areaKm2(path);
    // Generalised coastlines and tiny islands cannot match reported land areas
    // exactly. For larger countries a missing mainland is a clear data error.
    if(country.area>=10000&&(estimated/country.area<.4||estimated/country.area>2.5))
      failures.push(country.name+': '+(estimated/country.area).toFixed(3)+' of reported area');
  }
  assert.deepEqual(failures,[]);
});
test('Australia includes the mainland and Tasmania, and centres on the mainland',()=>{
  const [country,path]=outlines.find(([c])=>c.id==='au');
  const metrics=outlineMetrics(path,country.point[0]);
  assert.ok(metrics.width>=35&&metrics.height>=30);
  assert.ok(areaKm2(path)>7000000&&areaKm2(path)<8500000);
  assert.ok(country.point[0]>300&&country.point[0]<325&&country.point[1]>105&&country.point[1]<120);
  const rings=(path.match(/M[^M]+/g)??[]).map(p=>[...p.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]));
  assert.ok(rings.some(r=>r.some(([x,y])=>x>324&&x<329&&y>130&&y<134)),'Tasmania is missing');
});

test('small countries can zoom beyond the normal limit to show their real outline',()=>{
  const size={w:360,h:180};
  const [country,path]=outlines.find(([c])=>c.id==='sg');
  const metrics=outlineMetrics(path,country.point[0]);
  const fitted=fitOutline(metrics,size,country.point);
  assert.ok(fitted.zoom>40&&fitted.zoom<=240);
  assert.ok(metrics.largest*fitted.zoom>=24-1e-8);
  assert.deepEqual(fitted.centre,metrics.centre);
  const [australia,ausPath]=outlines.find(([c])=>c.id==='au');
  assert.equal(mapZoomLimit(outlineMetrics(ausPath,australia.point[0]),size),40);
});

test('focused satellite clues balance country coverage and context without framing distant overseas territories',()=>{
 for(const id of ['fr','us','no','au','gb','jp','it','ro']){
  const [country,path]=outlines.find(([c])=>c.id===id);
  const metrics=focusOutline(path,country.point);
  assert.ok(metrics&&metrics.width>0&&metrics.height>0,id);
  for(const size of [{w:480,h:420},{w:320,h:200}]){
   const fit=fitFocusedOutline(metrics,size,country.point);
   const scale=Math.min(size.w/360,size.h/180)*fit.zoom;
   const coverage=Math.max(metrics.width*scale/size.w,metrics.height*scale/size.h);
   assert.ok(coverage<=.71,id+': '+coverage);
   assert.ok(coverage>=.34-1e-8,id+': country remains prominent: '+coverage);
   assert.ok(scale<=37.5+1e-8,id+': respects raster resolution');
  }
 }
 const [fr,path]=outlines.find(([c])=>c.id==='fr');
 const focused=focusOutline(path,fr.point),all=outlineMetrics(path,fr.point[0]);
 assert.ok(focused.width<all.width/2&&focused.height<all.height/2);
 assert.ok(focused.centre[0]>175&&focused.centre[0]<195);
 assert.ok(focused.centre[1]>35&&focused.centre[1]<52);
});
test('focused country camera retains dateline neighbours and caps tiny-country magnification',()=>{
 const m=focusOutline('M358,90L360,90L360,92L358,92Z M0,90L2,90L2,92L0,92Z',[359,91]);
 assert.equal(m.width,4);
 const size={w:400,h:400};
 const tiny=fitFocusedOutline({width:.001,height:.001,largest:.001,centre:[180,90]},size,[180,90]);
 assert.ok(tiny.zoom<focusedZoomLimit(size),'context prevents maximum magnification of a tiny country');
 assert.ok(size.w/(Math.min(size.w/360,size.h/180)*tiny.zoom)>=21.99,'microstates retain a regional view');
 assert.ok(focusedZoomLimit(size,true)>focusedZoomLimit(size));
 assert.equal(focusedViewHeight(250,2),180);
 assert.equal(focusedViewHeight(120,2),120);
 assert.equal(focusedViewHeight(250,1),250);
});

test('focused island maps preserve context at the raster resolution limit',()=>{
 for(const id of ['pw','tv','ps','lv','cu','ru']){
  const [country,path]=outlines.find(([c])=>c.id===id);
  const metrics=focusOutline(path,country.point);
  for(const size of [{w:400,h:420},{w:280,h:350},{w:320,h:200}]){
   const fitted=fitFocusedOutline(metrics,size,country.point);
   const scale=Math.min(size.w/360,size.h/180)*fitted.zoom;
   assert.ok(scale<=37.5+1e-8,id);
   if(id==='pw'||id==='tv')assert.ok(metrics.largest*scale<16,id+' needs a locator');
   const height=focusedViewHeight(size.h/scale,fitted.zoom);
   assert.ok(height<=180+1e-8,id);
  }
 }
 const [ps,path]=outlines.find(([c])=>c.id==='ps');
 const focused=focusOutline(path,ps.point),all=outlineMetrics(path,ps.point[0]);
 assert.deepEqual(focused,all,'both separated Palestinian territories are framed');
});

test('general framing retains geographic context across country sizes and viewport shapes',()=>{
 const size={w:500,h:520};
 const measure=(id)=>{
  const [country,path]=outlines.find(([c])=>c.id===id);
  const m=focusOutline(path,country.point);
  const base=Math.min(size.w/360,size.h/180);
  const oldScale=Math.min(37.5,size.w*.82/m.width,size.h*.82/m.height);
  const fitted=fitFocusedOutline(m,size,country.point);
  const scale=base*fitted.zoom;
  return {coverage:Math.max(m.width*scale/size.w,m.height*scale/size.h),contextGain:oldScale/scale};
 };
 for(const id of ['bw','se']){
  const view=measure(id);
  assert.ok(view.contextGain>1.25,id+' has substantially more surrounding geography');
  assert.ok(view.coverage>=.38&&view.coverage<=.51,id+' remains prominent');
 }
 assert.ok(measure('dk').contextGain>1.17&&measure('dk').contextGain<1.30,'regional framing is modestly wider where resolution already provides context');
 assert.ok(Math.abs(measure('ru').contextGain-1/.85)<.01,'continental-scale countries receive the same zoom reduction');
 for(const id of ['pw','tv']){
  assert.ok(measure(id).contextGain>1.40,id+' shows a wider island region');
 }
 for(const [country,path] of outlines){
  const metrics=focusOutline(path,country.point);
  for(const viewport of [{w:280,h:350},{w:500,h:520},{w:420,h:240}]){
   const fit=fitFocusedOutline(metrics,viewport,country.point);
   const scale=Math.min(viewport.w/360,viewport.h/180)*fit.zoom;
   assert.ok(Number.isFinite(fit.zoom)&&fit.zoom>1&&fit.zoom<=focusedZoomLimit(viewport)+1e-8,country.id);
   assert.ok(scale<=31.875+1e-8,country.id);
   const span=Math.max(metrics.width,metrics.height);
   const previousCoverage=.52+.30*Math.max(0,Math.min(1,(span-15)/105));
   const previousFit=Math.min(viewport.w*previousCoverage/Math.max(metrics.width,.001),viewport.h*previousCoverage/Math.max(metrics.height,.001));
   const previousContext=Math.min(viewport.w,viewport.h)/(10+12/(1+span/2));
   const base=Math.min(viewport.w/360,viewport.h/180);
   const previousZoom=Math.max(1.05,Math.min(focusedZoomLimit(viewport),previousFit/base,previousContext/base));
   assert.ok(Math.abs(fit.zoom-Math.max(1.05,previousZoom*.85))<1e-8,country.id+' receives the uniform zoom reduction');
   assert.ok(Math.min(viewport.w,viewport.h)/scale>=10-1e-8,country.id+' retains regional context');
   assert.deepEqual(fit.centre,metrics.centre,country.id+' retains its geographic centre');
  }
 }
});
