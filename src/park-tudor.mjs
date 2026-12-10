import { PARK_TUDOR_QUESTIONS } from './ParkTudorQuestions.mjs';

export const PARK_CATEGORIES = ['Faculty & Staff', 'Athletics', 'Academics', 'Campus & Student Life', 'History & Legacy', 'First Names', 'Last Names'];

function hash(value) {
  let h = 2166136261;
  for (const char of value) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function parkTudorPuzzle(date) {
  const prompts = PARK_CATEGORIES.map(category => {
    const choices = PARK_TUDOR_QUESTIONS.filter(q => q.category === category);
    if (!choices.length) throw new Error(`Missing Park Tudor category: ${category}`);
    return choices[hash(`${date}:${category}`) % choices.length];
  });
  return {
    date,
    dayNumber: Math.floor((Date.parse(date) - Date.parse('2026-07-16')) / 86400000) + 1,
    source: 'ParkTudorQuestions',
    prompts,
  };
}
