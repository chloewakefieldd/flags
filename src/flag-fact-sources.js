// Source identifiers belong to individual facts, not just countries.
// The archive reproduces US government Factbook descriptions. Chronology
// entries are original summaries of factual dates and design changes.
export const flagFactSources={
  factbook:{label:'CIA World Factbook — archived flag descriptions',url:'https://www.thefactbook.org/fields/flag'},
  'country-dataset':{label:'Countries reference data (ODbL)',url:'https://github.com/mledoze/countries'},
  chronology:{label:'National flag adoption chronology (with references)',url:'https://en.wikipedia.org/wiki/List_of_sovereign_states_by_date_of_current_flag_adoption'},
  'jamaica-government':{label:'Jamaica Information Service — National Flag',url:'https://jis.gov.jm/symbols/jamaica-national-flag/'},
  'jamaica-library':{label:'National Library of Jamaica — Story of the National Flag',url:'https://nlj.gov.jm/story-jamaican-national-flag/'},
};
export function flagFactSource(source){return flagFactSources[source];}
