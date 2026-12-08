/**
 * Until when the scroll position belongs to a roll. The follow reads this
 * before it slides: a door that is already moving the position is not the
 * follow's to move.
 */

/** After the door lands, "the position belongs to the animation" is counted this much longer, so the settle frame does not meet the follow guard. */
const FOLD_BUSY_GRACE_MS = 50

/** Until when the position belongs to the animation. */
let busyUntil = 0
/** Until when the door is GROWING a body: the only stretch the follow must stand down for. */
let openingUntil = 0

/** Host follow waits while height animation owns the scroll position. */
export function isChatFoldBusy() {
  return performance.now() < busyUntil
}

/**
 * Whether the door is opening a body right now.
 *
 * Only an opening roll needs the follow to stand down: the slide draws the column
 * below its place, and a body growing past the bottom of that offset would overlap
 * what follows it. A closing roll takes height away and writes no position of its
 * own — the host's pin does, and the slide is the only thing that pays it back. When
 * a tool row lands while a finished thinking row glides shut, standing down there is
 * the write the reader sees as the page jumping.
 */
export function isChatFoldOpening() {
  return performance.now() < openingUntil
}

/**
 * Reserve the stretch this roll takes, so the follow stands down for exactly as long as the door moves.
 *
 * @param duration - how long the roll runs.
 * @param opening - whether the door is growing a body (see isChatFoldOpening).
 */
export function markChatFoldBusy(duration: number, opening = false) {
  busyUntil = performance.now() + duration + FOLD_BUSY_GRACE_MS
  if (opening) openingUntil = busyUntil
}

/* WAAPI advances through a main-thread stall that paints nothing, so the stretch the roll
   reserved can run out while the door is still moving. The window is extended for as long as
   the roll reports running; its clock is never touched — winding it back turns a frame that
   was merely late into a visible stop and restart. */
/** Keep the window open while a roll is still moving; an opening window stays an opening one. */
export function keepChatFoldBusy(opening = false) {
  busyUntil = Math.max(busyUntil, performance.now() + FOLD_BUSY_GRACE_MS)
  if (opening) openingUntil = Math.max(openingUntil, busyUntil)
}