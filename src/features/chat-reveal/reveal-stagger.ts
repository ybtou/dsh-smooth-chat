/**
 * How far apart one batch's characters light up, on its own so the curve can be
 * read and tested without a page (D9). The step scales with the fade duration:
 * a fade as short as an entrance's would end before the next character arrives.
 */

/**
 * The gap between two neighbouring characters of one batch.
 *
 * Two characters born inside one step share that step's opacity, so they light
 * up together: a gap below the step width makes a batch arrive in clumps
 * however many steps the fade is drawn in. The ceiling is therefore one step,
 * and the batch spreads no further than one fade.
 *
 * @param batchCount - characters in this batch.
 * @param fadeMs - how long one fade runs.
 * @param stepMs - how long one step of that fade is held.
 */
export function revealStagger(batchCount: number, fadeMs: number, stepMs: number) {
  if (batchCount <= 1) return 0
  // Evenly over one fade, but never wider than one step: a two-character batch
  // would otherwise put its second character a whole fade later. There is no
  // floor: a floor above the even share pushes a large batch past one fade,
  // and the tail then waits longer than the characters ahead of it are fading.
  return Math.min(fadeMs / (batchCount - 1), stepMs)
}
