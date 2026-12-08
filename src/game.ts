import type {Country,Round} from './engine/types.ts';
// Sample without replacement within a round. Each next target has equal odds.
export function createRound(countries:Country[], previousId?:string, random = Math.random):Round {
  const targets = countries.filter(country => country.id !== previousId);
  const target = targets[Math.floor(random() * targets.length)];
  const pool = countries.filter(country => country.id !== target.id);
  const choices = [target];
  for (let i = 0; i < 3; i++) {
    const index = Math.floor(random() * pool.length);
    choices.push(pool.splice(index, 1)[0]);
  }
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { target, choices };
}

export function matchesName(guess:string, name:string) {
  // A composed accent and the same accent typed using a combining key are one spelling.
  return guess.normalize('NFC') === name.normalize('NFC');
}

export function letterHint(name:string, count:number) {
  const spelling = name.normalize('NFC');
  const letterPattern = /\p{L}\p{M}*/gu;
  const letters = [...spelling.matchAll(letterPattern)];
  const boundary = letters[count]?.index ?? spelling.length;
  return {
    prefix: spelling.slice(0, boundary),
    maskedRest: spelling.slice(boundary).replace(letterPattern, '·'),
    total: letters.length
  };
}
