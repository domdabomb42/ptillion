// Edit distance for typo tolerance.

export const MIN_FUZZY_LENGTH = 4;
export const LONG_FUZZY_LENGTH = 8;
const SHORT_ALLOWANCE = 1;
const LONG_ALLOWANCE = 2;

/** How many edits a string of this length may be away from its target. */
export function allowanceFor(length) {
  if (length < MIN_FUZZY_LENGTH) return 0;
  return length < LONG_FUZZY_LENGTH ? SHORT_ALLOWANCE : LONG_ALLOWANCE;
}

/**
 * Damerau-Levenshtein distance (optimal string alignment: an adjacent swap is
 * one edit). Stops as soon as the result must exceed `limit` and then returns
 * limit + 1, so callers can treat any value above the limit as "too far".
 */
export function damerauLevenshtein(a, b, limit = Infinity) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let twoBack = null;
  let previous = Array.from({ length: b.length + 1 }, (_, column) => column);
  for (let row = 1; row <= a.length; row++) {
    const current = [row];
    let rowBest = row;
    for (let column = 1; column <= b.length; column++) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      let value = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + cost,
      );
      const swapped = twoBack !== null
        && column > 1
        && a[row - 1] === b[column - 2]
        && a[row - 2] === b[column - 1];
      if (swapped) value = Math.min(value, twoBack[column - 2] + 1);
      current.push(value);
      if (value < rowBest) rowBest = value;
    }
    if (rowBest > limit) return limit + 1;
    twoBack = previous;
    previous = current;
  }
  const result = previous[b.length];
  return result > limit ? limit + 1 : result;
}
