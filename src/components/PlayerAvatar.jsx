import React from 'react';
import {avatarColours,avatarEyes,avatarMouths,avatarAccessories,normaliseAvatar,randomAvatar} from '../engine/avatar.js';
import {Icon} from '../Icons';
export function PlayerAvatar({avatar,className=''}) {
  const [colour,eyes,mouth,accessory='none']=normaliseAvatar(avatar).split('.');
  return <svg className={'friends-avatar '+className} viewBox="0 0 64 64" aria-hidden="true" data-avatar={normaliseAvatar(avatar)}>
    <circle cx="32" cy="32" r="32" fill={avatarColours[colour]}/>
    <g stroke="#39313d" fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      {eyes==='dot'?<g fill="#39313d" stroke="none"><ellipse cx="21" cy="28" rx="3" ry="4"/><ellipse cx="43" cy="28" rx="3" ry="4"/></g>:eyes==='happy'?<path d="M16 29q5-9 10 0m12 0q5-9 10 0"/>:eyes==='wink'?<><ellipse cx="21" cy="28" rx="2" ry="3.5" fill="#39313d"/><path d="m39 25 8 3-8 3"/></>:<path d="M17 28h8m14 0h8"/>}
      {mouth==='smile'?<path d="M25 37q7 9 14 0"/>:mouth==='grin'?<path d="M24 36h16q-2 12-8 12t-8-12Z" fill="#fff5ed"/>:mouth==='o'?<circle cx="32" cy="40" r="4" fill="#39313d"/>:<path d="M24 38q4 6 8 0 4 6 8 0"/>}
    </g>
    <ellipse cx="13" cy="36" rx="4" ry="2.5" fill="#e97985" opacity=".56"/><ellipse cx="51" cy="36" rx="4" ry="2.5" fill="#e97985" opacity=".56"/>
    {accessory==='glasses'?<g fill="none" stroke="#39313d" strokeWidth="2.3"><circle cx="21" cy="28" r="9"/><circle cx="43" cy="28" r="9"/><path d="M30 28h4"/></g>:accessory==='stars'?<g fill="#fff"><path d="m13 17 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z"/><path d="m47 10 1-3 1 3 3 1-3 1-1 3-1-3-3-1Z"/></g>:accessory==='crown'?<path d="m20 16-3-10 10 5 5-8 5 8 10-5-3 10Z" fill="#f6d477" stroke="#83642f" strokeWidth="1.4"/>:accessory==='ears'?<g fill={avatarColours[colour]} stroke="#39313d" strokeWidth="1.6"><path d="M9 17 12 5l13 9M39 14 52 5l3 12"/></g>:<path d="m13 17 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="#fff" opacity=".72"/>}
  </svg>;
}
const eyeNames={dot:'Bright eyes',happy:'Happy eyes',wink:'Wink',sleepy:'Sleepy eyes'};
const mouthNames={smile:'Smile',grin:'Grin',o:'Surprised',cat:'Cat smile'};
export function AvatarEditor({value,onChange,onDone}){
  const parts=normaliseAvatar(value).split('.');if(parts.length===3)parts.push('none');
  const update=(index,next)=>onChange(normaliseAvatar(parts.map((part,i)=>i===index?next:part).join('.')));
  return <fieldset className="friends-avatar-editor"><legend>Your avatar</legend>
     <div className="friends-avatar-colours" role="group" aria-label="Avatar colour">{Object.entries(avatarColours).map(([name,colour])=><button type="button" key={name} aria-label={name+' colour'} aria-pressed={parts[0]===name} onClick={()=>update(0,name)}><span style={{background:colour}}/>{parts[0]===name&&<Icon name="check" size={16}/>}</button>)}</div>
    {[[1,'Eyes',avatarEyes,eyeNames],[2,'Expression',avatarMouths,mouthNames],[3,'Accessories',avatarAccessories,{none:'No accessory',glasses:'Glasses',stars:'Stars',crown:'Crown',ears:'Little ears'}]].map(([index,label,options,names])=><div key={label} className="friends-avatar-options"><span>{label}</span><div role="group" aria-label={label} style={{'--avatar-options':options.length}}>{options.map(option=><button type="button" key={option} aria-label={names[option]} title={names[option]} aria-pressed={parts[index]===option} onClick={()=>update(index,option)}><PlayerAvatar avatar={parts.map((part,i)=>i===index?option:part).join('.')}/>{parts[index]===option&&<span className="friends-avatar-option-check"><Icon name="check" size={12}/></span>}</button>)}</div></div>)}
    <div className="friends-avatar-editor-actions"><button type="button" className="hint-button" onClick={()=>onChange(randomAvatar())}><Icon name="shuffle" size={18}/> Randomise</button>{onDone&&<button type="button" className="submit" onClick={onDone}>Done</button>}</div>
  </fieldset>;
}
