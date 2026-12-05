/**
 * How far apart one batch's characters light up, on its own so the curve can be
 * read and tested without a page (D9). The step scales with the fade duration:
 * a fade as short as an entrance's would end before the next character arrives.
 */

/** Stagger scales with the fade duration (D9). */
const STEP_DIVISOR = 50
/** Bounds keep the sweep visible without delaying trailing characters. */
const MIN_STEP_MS = 1
const MAX_STEP_MS = 8

/**
 * The gap between two neighbouring characters of one batch, given the fade length
 * they run on: the whole batch spreads over no more than one fade, so inserting
 * several hundred characters does not make the tail wait seconds.
 */
export function revealStagger(batchCount: number, fadeMs: number) {
  const limit = Math.min(MAX_STEP_MS, Math.max(MIN_STEP_MS, fadeMs / STEP_DIVISOR))
  return batchCount <= 1 ? 0 : Math.min(limit, fadeMs / (batchCount - 1))
}
