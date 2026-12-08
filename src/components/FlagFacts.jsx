import React from 'react';
import countries from '../countries.json';
import facts from '../flag-facts.json';
import {flagFactSource} from '../flag-fact-sources';

const byId=new Map(countries.map(country=>[country.id,country]));

export function FlagFacts({countryId}){
  const country=byId.get(countryId),fact=facts[countryId];
  if(!country||!fact)return null;
  const source=flagFactSource(countryId);
  return <aside className="flag-facts" aria-labelledby="flag-facts-title" data-country={countryId}>
    <div className="flag-facts-heading">
      <img src={'/flags/'+country.id+'.svg'} alt="" width="48" height="32" />
      <div><span className="flag-facts-label">Last correct answer · Flag facts</span><h2 id="flag-facts-title">{country.name}</h2></div>
    </div>
    <p>{fact}</p>
    <a href={source.url} target="_blank" rel="noopener noreferrer">Source: {source.label}<span className="sr-only"> (opens in a new tab)</span></a>
  </aside>;
}
