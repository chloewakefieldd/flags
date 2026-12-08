export interface OutlineMetrics {width:number;height:number;centre:number[];largest:number}
export function outlineMetrics(path:string,centreX:number):OutlineMetrics|null{
  if(!path)return null;
  const pieces=path.match(/M[^M]+/g)??[];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,largest=0;
  for(const piece of pieces){
    const pairs=[...piece.matchAll(/(-?[0-9]+(?:\.[0-9]+)?),(-?[0-9]+(?:\.[0-9]+)?)/g)];
    if(!pairs.length)continue;
    const shift=360*Math.round((centreX-Number(pairs[0][1]))/360);
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const [,xs,ys] of pairs){const x=Number(xs)+shift,y=Number(ys);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
    left=Math.min(left,l);right=Math.max(right,r);top=Math.min(top,t);bottom=Math.max(bottom,b);
    largest=Math.max(largest,Math.min(r-l,b-t));
  }
  if(!Number.isFinite(left))return null;
  return {width:right-left,height:bottom-top,centre:[(left+right)/2,(top+bottom)/2],largest};
}
export function fitOutline(metrics:OutlineMetrics|null,size:{w:number;h:number},point:number[]):{zoom:number;centre:number[]}{
  if(!metrics)return {zoom:4.5,centre:point};
  const scale=Math.min(size.w/360,size.h/180);
  const z=Math.min(size.w*.8/Math.max(metrics.width,.001),size.h*.8/Math.max(metrics.height,.001))/Math.max(scale,.001);
  return {zoom:Math.max(1.05,Math.min(40,z)),centre:metrics.centre};
}
