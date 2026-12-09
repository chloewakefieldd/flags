// Fixed overview cameras avoid zoom jumps as outlines arrive. Coordinates
// are the shipped map's longitude+180 / latitude-from-north system.
const frames={
 World:[0,0,360,156],
 // Europe ends near the Urals. Russia remains one country in gameplay,
 // but its Asian land and remote overseas territories are outside the view.
 Europe:[149,6,95,55],
 Africa:[151,51.5,94,76.5],
 Asia:[204,31,125,73],
 'North America':[-9,4,139,84],
 'South America':[87,76,62,73],
 Oceania:[290,77,103,70],
};
export const mapFrame=region=>frames[region]??frames.World;
// Optical overview adjustments, independent of the viewport. Keep the
// projection uniform in X; only the named views get a deliberate Y stretch.
// Wider silhouettes can use more of the available map height without
// changing the panel size. Tall regions retain their natural aspect.
const verticalStretch={World:1.38,Asia:1.28,Europe:1.34,'North America':1.25,Oceania:1.2};
export const mapVerticalStretch=region=>verticalStretch[region]??1;
export function projectedFrame(region){
 const [x,y,w,h]=mapFrame(region);
 return [x,y,w,Number((h*mapVerticalStretch(region)).toFixed(4))];
}
export const wrapLongitude=(x,centre)=>x+360*Math.round((centre-x)/360);
// Only supplement outlines whose largest polygon is effectively invisible.
// Keep markers round and constant in screen pixels, not geographic degrees.
// Undefined means the outline is still loading; do not flash placeholder dots.
export function markerRadius(path,point,scale,metrics){
 if(path===undefined||!(scale>0))return 0;
 const size=path?metrics(path,point[0])?.largest??0:0;
 return size*scale<2.4?2.2/scale:0;
}
