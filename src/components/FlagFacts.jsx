import React from 'react';
import countries from '../countries.json';
import facts from '../flag-facts.json';
import {flagFactSource} from '../flag-fact-sources';

const byId=new Map(countries.map(country=>[country.id,country]));

export function FlagFacts({countryId,index,onNext}){
  const country=byId.get(countryId),entries=facts[countryId],fact=entries?.[index];
  if(!country||!fact)return null;
  const source=flagFactSource(fact.source);
  return <aside className="flag-facts" aria-labelledby="flag-facts-title" data-country={countryId} data-fact-index={index}>
    <div className="flag-facts-art">
      <img src={'/flags/'+country.id+'.svg'} alt={'Flag of '+country.name} draggable="false"/>
    </div>
    <div className="flag-facts-content">
      <div className="flag-facts-heading">
        <span className="flag-facts-label">Last correct answer · Country facts</span>
        <h2 id="flag-facts-title">{country.name}</h2>
        <span className="flag-facts-topic">{fact.topic} · {index+1} of {entries.length}</span>
      </div>
      <p aria-live="polite" aria-atomic="true">{fact.text}</p>
      <div className="flag-facts-footer">
        <a href={source.url} target="_blank" rel="noopener noreferrer">Source: {source.label}<span className="sr-only"> (opens in a new tab)</span></a>
        <button type="button" className="hint-button flag-facts-next" onClick={onNext}>Another fact <span aria-hidden="true">→</span></button>
      </div>
    </div>
  </aside>;
}
