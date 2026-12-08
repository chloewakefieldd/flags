// Original concise educational summaries of the archived CIA World Factbook.
// The source is US government public-domain information. Some symbolism is
// traditional rather than an official legal definition. Flag variants matter.
export const factbookSource={label:'CIA World Factbook — archived flag descriptions',url:'https://www.thefactbook.org/fields/flag'};
export const flagFactSources={
  af:{label:'CIA World Factbook — Afghanistan flag history',url:'https://www.thefactbook.org/afghanistan/flag'},
  sy:{label:'CIA World Factbook — 2025 flag descriptions',url:'https://www.thefactbook.org/fields/flag'},
};
export function flagFactSource(id){return flagFactSources[id]??factbookSource;}
