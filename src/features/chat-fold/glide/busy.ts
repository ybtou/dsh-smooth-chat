/**
 * Until when the scroll position belongs to a roll. The follow reads this
 * before it slides: a door that is already moving the position is not the
 * follow's to move.
 */

/** After the door lands, "the position belongs to the animation" is counted this much longer, so the settle frame does not meet the follow guard. */
const FOLD_BUSY_GRACE_MS = 50

/** Until when the position belongs to the animation. */
let busyUntil = 0

/** Host follow waits while height animation owns the scroll position. */
export function isChatFoldBusy() {
  return performance.now() < busyUntil
}

/** Reserve the stretch this roll takes, so the follow stands down for exactly as long as the door moves. */
export function markChatFoldBusy(duration: number) {
  busyUntil = performance.now() + duration + FOLD_BUSY_GRACE_MS
}

/* WAAPI advances through a main-thread stall that paints nothing, so the stretch the roll
   reserved can run out while the door is still moving. The window is extended for as long as
   the roll reports running; its clock is never touched — winding it back turns a frame that
   was merely late into a visible stop and restart. */
/** Keep the window open while a roll is still moving. */
export function keepChatFoldBusy() {
  busyUntil = Math.max(busyUntil, performance.now() + FOLD_BUSY_GRACE_MS)
}