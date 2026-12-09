// Fixed overview cameras avoid zoom jumps as outlines arrive. Coordinates
// are the shipped map's longitude+180 / latitude-from-north system.
const frames={
 World:[0,0,360,156],
 // Europe ends near the Urals. Russia remains one country in gameplay,
 // but its Asian land and remote overseas territories are outside the view.
 Europe:[142,6,102,55],
 Africa:[149,48,96,82],
 Asia:[200,28,136,79],
 'North America':[-9,4,139,84],
 'South America':[85,72,65,82],
 Oceania:[287,65,108,80],
};
export const mapFrame=region=>frames[region]??frames.World;
export const wrapLongitude=(x,centre)=>x+360*Math.round((centre-x)/360);
// Only supplement outlines whose largest polygon is effectively invisible.
// Keep markers round and constant in screen pixels, not geographic degrees.
// Undefined means the outline is still loading; do not flash placeholder dots.
export function markerRadius(path,point,scale,metrics){
 if(path===undefined||!(scale>0))return 0;
 const size=path?metrics(path,point[0])?.largest??0:0;
 return size*scale<2?1.6/scale:0;
}
