import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {countryDistanceKm} from '../src/engine/progression.js';
import {targetedDeck} from '../src/engine/decks.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const target=countries[0];
test('distance wraps the dateline',()=>{
 const a={...target,point:[359,90]},b={...target,point:[1,90]};
 assert.ok(countryDistanceKm(a,b)>220&&countryDistanceKm(a,b)<225);
 assert.equal(countryDistanceKm(a,a),0);
});
test('pair choices always include both members',()=>{
 const deck=targetedDeck(['ie','ci'],countries,'choice',()=>0);
 assert.equal(deck.length,2);
 for(const row of deck)assert.ok(row.choices.includes('ie')&&row.choices.includes('ci')&&new Set(row.choices).size===4);
});
