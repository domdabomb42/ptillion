// How much the engine trusts one way of matching an answer.

/**
 * EXACT      the canonical answer as written              -> accept
 * ALIAS      an explicit alias or an equivalent spelling  -> accept when unique
 * SHORT      a reduced form (surname, "Clowes")           -> accept when unique
 * HOUSEHOLD  a generated plural ("the Buchanans")         -> accept when unique
 * PARTIAL    part of the answer ("Baker" of Baker-Alfeld) -> confirm when unique
 * HINT       a first name or a missing level; never scores -> ask for more
 * GENERIC    only generic words ("Central"); never scores -> ask for more
 */
export const STRENGTH = Object.freeze({ GENERIC: 0.5, HINT: 1, PARTIAL: 2, HOUSEHOLD: 2.5, SHORT: 3, ALIAS: 4, EXACT: 5 });
