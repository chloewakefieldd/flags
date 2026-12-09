import type {Country} from './types.ts';
// Approximate great-circle distance between the dataset's representative
// country points (not borders or the user's actual tap).
export function countryDistanceKm(a:Country,b:Country):number{
  const rad=Math.PI/180;
  const lat1=(90-a.point[1])*rad,lat2=(90-b.point[1])*rad;
  const h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((b.point[0]-a.point[0])*rad/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
