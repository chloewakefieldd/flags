// Compact, allowlisted avatar tokens. No arbitrary markup, colours or URLs.
export const avatarColours={peach:'#ffc5a5',rose:'#f4b4c9',lavender:'#c7b9fa',sky:'#a9d8f4',mint:'#a8dec4',lemon:'#f5dc8e',teal:'#8cd2d0',lilac:'#e2bce8'};
export const avatarEyes=['dot','happy','wink','sleepy'];
export const avatarMouths=['smile','grin','o','cat'];
export const defaultAvatar='peach.dot.smile';
export function normaliseAvatar(value){
  if(typeof value!=='string'||value.length>40)return defaultAvatar;
  const parts=value.split('.');
  if(parts.length!==3||!Object.hasOwn(avatarColours,parts[0])||!avatarEyes.includes(parts[1])||!avatarMouths.includes(parts[2]))return defaultAvatar;
  return value;
}
export function randomAvatar(random=Math.random){
  const pick=a=>a[Math.floor(random()*a.length)];
  return [pick(Object.keys(avatarColours)),pick(avatarEyes),pick(avatarMouths)].join('.');
}
