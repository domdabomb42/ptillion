// Turns the strengths with which an input matched answers into an outcome.

import { STRENGTH } from './strength.mjs';

const REASON_BY_STRENGTH = Object.freeze({
  [STRENGTH.EXACT]: 'exact',
  [STRENGTH.ALIAS]: 'alias',
  [STRENGTH.SHORT]: 'short',
  [STRENGTH.HOUSEHOLD]: 'short',
  [STRENGTH.PARTIAL]: 'partial',
});

function hintReason(policy) {
  if (policy.levelStrict) return 'level-missing';
  return policy.family === 'text' ? 'ambiguous' : 'first-name-only';
}

/**
 * Applies the outcome policy to a non-empty hit map.
 * Returns { outcome, reason, index }, { outcome: 'more', reason, indexes } or,
 * for a lone generic word where the policy says so, { outcome: 'reject', reason }.
 */
export function decide(hits, compiled) {
  const { policy } = compiled;
  const best = Math.max(...hits.values());
  const indexesAt = floor => [...hits].filter(([, strength]) => strength >= floor).map(([index]) => index).sort((a, b) => a - b);
  const winners = indexesAt(best);
  const everyone = indexesAt(STRENGTH.GENERIC);
  const reason = REASON_BY_STRENGTH[best];

  if (best === STRENGTH.GENERIC) {
    return everyone.length === 1 && policy.bareGenericRejects
      ? { outcome: 'reject', reason: 'generic' }
      : { outcome: 'more', reason: 'ambiguous', indexes: everyone };
  }
  if (best === STRENGTH.HINT) return { outcome: 'more', reason: hintReason(policy), indexes: everyone };
  if (best === STRENGTH.PARTIAL) {
    return everyone.length === 1
      ? { outcome: 'correct', reason, index: winners[0] }
      : { outcome: 'more', reason: 'ambiguous', indexes: everyone };
  }
  if (winners.length === 1 || best === STRENGTH.EXACT) return { outcome: 'accept', reason, index: winners[0] };
  return { outcome: 'more', reason: 'ambiguous', indexes: winners };
}
