export const SITE = {
  name: 'PTillion', origin: (globalThis.process?.env?.SITE_URL || (globalThis.process?.env?.VERCEL_URL ? `https://${globalThis.process.env.VERCEL_URL}` : 'http://localhost:3051')).replace(/\/$/, ''),
  repository: 'https://github.com/domdabomb42/ptillion',
  description: 'Play PTillion online with PTillion, an independent open-source daily trivia game. Seven prompts, 25 seconds each. Think rare, dive deeper, and share your score.',
  title: 'PTillion Game — Play Free Daily Trivia | PTillion',
  languages: ['en', 'zh'], gameplayLanguage: 'en',
  price: { amount: 0, currency: 'USD', label: 'Free to play', checkout: false },
  rounds: 7, previewSeconds: 3, answerSeconds: 25, maxScore: 700, metresPerPoint: 10,
  models: [], credits: false, accounts: false,
  modes: ['daily', 'practice'],
  features: ['Daily seven-prompt trivia', 'Practice dives', 'Six rarity tiers', 'Typo correction with confirmation', 'Horizontal pixel-art campus route', 'Synthesized sound effects', 'Score and depth report', 'Answer review', 'Local history and streaks', 'Shareable results', 'Low-power and colorblind modes'],
  analytics: { plausible: 'https://analytics.howtosurvive.ai/js/pa-TN8noFWTdpdOXZHfj4hrX.js' },
};
export const publicConfig = site => ({ name: site.name, origin: site.origin, repository: site.repository, price: site.price, rounds: site.rounds, previewSeconds: site.previewSeconds, answerSeconds: site.answerSeconds, maxScore: site.maxScore, metresPerPoint: site.metresPerPoint, models: site.models, credits: site.credits, accounts: site.accounts, modes: site.modes, features: site.features, languages: site.languages, gameplayLanguage: site.gameplayLanguage });
