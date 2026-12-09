import React from 'react';
import {avatarColours,avatarEyes,avatarMouths,normaliseAvatar,randomAvatar} from '../engine/avatar.js';
import {Icon} from '../Icons';
export function PlayerAvatar({avatar,className=''}) {
  const [colour,eyes,mouth]=normaliseAvatar(avatar).split('.');
  return <svg className={'friends-avatar '+className} viewBox="0 0 64 64" aria-hidden="true" data-avatar={normaliseAvatar(avatar)}>
    <circle cx="32" cy="32" r="32" fill={avatarColours[colour]}/>
    <g stroke="#39313d" fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      {eyes==='dot'?<g fill="#39313d" stroke="none"><ellipse cx="21" cy="28" rx="3" ry="4"/><ellipse cx="43" cy="28" rx="3" ry="4"/></g>:eyes==='happy'?<path d="M16 29q5-9 10 0m12 0q5-9 10 0"/>:eyes==='wink'?<><ellipse cx="21" cy="28" rx="2" ry="3.5" fill="#39313d"/><path d="m39 25 8 3-8 3"/></>:<path d="M17 28h8m14 0h8"/>}
      {mouth==='smile'?<path d="M25 37q7 9 14 0"/>:mouth==='grin'?<path d="M24 36h16q-2 12-8 12t-8-12Z" fill="#fff5ed"/>:mouth==='o'?<circle cx="32" cy="40" r="4" fill="#39313d"/>:<path d="M24 38q4 6 8 0 4 6 8 0"/>}
    </g>
    <ellipse cx="13" cy="36" rx="4" ry="2.5" fill="#e97985" opacity=".56"/><ellipse cx="51" cy="36" rx="4" ry="2.5" fill="#e97985" opacity=".56"/>
    <path d="m13 17 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="#fff" opacity=".72"/>
  </svg>;
}
const eyeNames={dot:'Bright eyes',happy:'Happy eyes',wink:'Wink',sleepy:'Sleepy eyes'};
const mouthNames={smile:'Smile',grin:'Grin',o:'Surprised',cat:'Cat smile'};
export function AvatarEditor({value,onChange}){
  const parts=normaliseAvatar(value).split('.');
  const update=(index,next)=>onChange(parts.map((part,i)=>i===index?next:part).join('.'));
  return <fieldset className="friends-avatar-editor"><legend>Your avatar</legend>
    <div className="friends-avatar-preview"><PlayerAvatar avatar={value}/><button type="button" className="hint-button" onClick={()=>onChange(randomAvatar())}><Icon name="shuffle" size={18}/> Randomise</button></div>
    <div className="friends-avatar-colours" role="group" aria-label="Avatar colour">{Object.entries(avatarColours).map(([name,colour])=><button type="button" key={name} aria-label={name+' colour'} aria-pressed={parts[0]===name} onClick={()=>update(0,name)}><span style={{background:colour}}/>{parts[0]===name&&<Icon name="check" size={16}/>}</button>)}</div>
    {[[1,'Eyes',avatarEyes,eyeNames],[2,'Expression',avatarMouths,mouthNames]].map(([index,label,options,names])=><div key={label} className="friends-avatar-options"><span>{label}</span><div role="group" aria-label={label}>{options.map(option=><button type="button" key={option} aria-label={names[option]} title={names[option]} aria-pressed={parts[index]===option} onClick={()=>update(index,option)}><PlayerAvatar avatar={parts.map((part,i)=>i===index?option:part).join('.')}/></button>)}</div></div>)}
  </fieldset>;
}
