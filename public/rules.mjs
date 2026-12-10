export const TIERS = {
  plankton: { name: 'Brebeuf Brave Level', score: 10, emoji: '🫧', color: '#8fa3c4', blurb: 'The most common answer.' },
  tooclever: { name: 'Too Panther', score: 15, emoji: '🤡', color: '#ff9f43', blurb: 'The obscure answer the whole school thought of.' },
  schooler: { name: 'Panther', score: 30, emoji: '🐟', color: '#4de3ff', blurb: 'A solid school answer.' },
  rare: { name: 'Panth-rare', score: 60, emoji: '🦑', color: '#ff5252', blurb: 'A rare answer. Nice pull.' },
  deepcut: { name: 'Panther Pull', score: 85, emoji: '🏮', color: '#9d7bff', blurb: 'True obscurity. Few go this deep.' },
  krillion: { name: 'One in a PTillion', score: 100, emoji: '🌟', color: '#ffd166', blurb: 'The designated gem. Trench floor.' },
};
export const SCENE_STEP = TIERS.deepcut.score;
export const BANDS = [
  { min: 0, max: 150, tier: 'plankton', name: 'Brebeuf Brave Level', text: 'The campus route has just begun.' },
  { min: 151, max: 250, tier: 'schooler', name: 'Panther', text: 'Moving through campus.' },
  { min: 251, max: 350, tier: 'rare', name: 'Panth-rare', text: 'Past the next landmark. Nice.' },
  { min: 351, max: 449, tier: 'deepcut', name: 'Panther Pull', text: 'A serious campus run.' },
  { min: 450, max: 700, tier: 'krillion', name: 'One in a PTillion', text: 'Across the whole campus. Absurd.' },
];
export const ROUND_MS = 25000;
export const PREVIEW_MS = 3000;
export const ROUNDS = 7;
export const bandFor = score => [...BANDS].reverse().find(b => score >= b.min) || BANDS[0];
export const normalize = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
export function etDate(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}
export function resetAt(date) {
  const next = new Date(date + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
  const day = next.toISOString().slice(0, 10);
  const probe = new Date(day + 'T04:00:00Z');
  return etDate(probe) === day ? probe.getTime() : Date.parse(day + 'T05:00:00Z');
}
export function distance(a, b, limit = Infinity) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > limit) return limit + 1;
    row = next;
  }
  return row[b.length];
}
export function matchAnswer(input, answers, category = '') {
  const key = normalize(input);
  if (!key || key.length > 256) return null;
  const commonAliases = { mashedpotatoes: ['mashed', 'mash'], frenchfries: ['fries'], bakedpotato: ['baked potato', 'jacket potato'] };
  const entries = answers.flatMap(a => [a.answer, ...(a.aliases || []), ...(commonAliases[normalize(a.answer)] || [])].map(word => ({ word, a, key: normalize(word) })));
  const faculty = ['Faculty & Staff', 'First Names', 'Last Names'].includes(category);
  if (faculty) for (const a of answers) {
    const parts = a.answer.trim().replace(/,?\s+(?:Esq\.|Jr\.|Sr\.)$/i, '').split(/\s+/);
    if (parts.length < 2) continue;
    const surname = normalize(parts.at(-1));
    if (surname && surname === key) entries.push({ word: parts.at(-1), a, key });
  }
  const exact = entries.filter(e => e.key === key);
  if (exact.length && exact.every(e => e.a.answer === exact[0].a.answer)) return { ...exact[0].a, correction: key !== normalize(exact[0].a.answer) };
  if (exact.length) return null;
  // A generic subject must never expand into a particular numbered class.
  if (category === 'Academics' && /^(english|math|science|history|chinese|french|spanish|latin|art|music|biology|chemistry|physics|algebra|geometry)$/.test(key)) return null;
  const allowance = key.length < 4 ? 0 : key.length < 8 ? 1 : 2;
  const candidates = entries.map(e => ({ ...e, d: distance(key, e.key, allowance) })).filter(e => e.d <= allowance).sort((a, b) => a.d - b.d);
  if (candidates.length && candidates.filter(e => e.d === candidates[0].d).every(e => e.a.answer === candidates[0].a.answer)) return { ...candidates[0].a, correction: true };
  return null;
}
export function shareText(day, results, link = 'http://localhost:3051') {
  const score = results.reduce((s, r) => s + r.score, 0);
  return `PTillion #${day} 🐈‍⬛\n${score}/700 · scene ${Math.min(6,Math.floor(score/SCENE_STEP)+1)}/6\n${results.map(r => TIERS[r.tier]?.emoji || '⬛').join('')}\n${link}`;
}
