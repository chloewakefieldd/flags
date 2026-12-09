import React from 'react';
import {Icon} from '../Icons';
import {RegionIcon} from './RegionIcon';

// The tile appearance is shared by interactive fields and read-only summaries.
export function SettingTile({fieldKey:key,option,text,count,number,icon}){
  return <span className="setting-option-body">
    {key==='region'?<RegionIcon region={option}/>:number!==undefined?<span className="setting-number" aria-hidden="true">{number}</span>:<Icon name={icon} size={27}/>}
    <span className="setting-option-copy">{key==='length'&&option!=='all'?'countries':key==='seconds'?'seconds':text}{count!==undefined&&<small>{count} countries</small>}</span>
  </span>;
}

// Shared selectable settings tiles used by single-player and multiplayer.
export function SettingField({prefix,fieldKey:key,label:name,options,value,onChange,disabled=false,hideLabel=false,detail,iconFor=()=>undefined,numberFor}){
  return <div className={'setting-field setting-'+key} data-disabled={disabled}>
    <span id={prefix+'-label-'+key} className={'setting-label'+(hideLabel?' sr-only':'')}>{name}</span>
    <div className="setting-bank" role="radiogroup" aria-labelledby={prefix+'-label-'+key}>
      {options.map(([option,text,count])=>{
        const number=numberFor?.(option);
        return <label key={option} className="setting-option" data-value={option}>
          <input type="radio" name={prefix+'-field-'+key} value={option} aria-label={text} checked={value===option} disabled={disabled} onChange={()=>onChange(key,option)}/>
          <SettingTile fieldKey={key} option={option} text={text} count={count} number={number} icon={iconFor(option)}/>
        </label>;
      })}
    </div>
    {detail&&<p className="setting-description">{detail}.</p>}
  </div>;
}
