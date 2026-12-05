/**
 * The spring the scroll motion runs on, on its own so it can be read and tested
 * without a page: a critically damped curve, so a target that grows mid-flight is
 * only a wider gap and the arrival has no overshoot (D9).
 */

/** The spring's angular frequency, critical damping implied: 95% of a short gap is covered in about 170ms. */
const SCROLL_EASE_OMEGA = 28
/** The fastest the position moves, in pixels a second; past it the motion reads as a blur. */
const SCROLL_EASE_MAX_SPEED_PX_S = 2400
/** The hardest the position speeds up or slows down, in pixels a second squared: full speed from rest takes a tenth of a second. */
const SCROLL_EASE_MAX_ACCEL_PX_S2 = 24000
/** Within this of the destination, and slower than SCROLL_EASE_REST_PX_S, the position has arrived. */
const SCROLL_EASE_DONE_PX = 0.5
const SCROLL_EASE_REST_PX_S = 10
/** The integration step, in seconds: a whole frame is too coarse for this spring (ω × 16.7 ms is close to one half), so the speed builds continuously. */
const SCROLL_EASE_STEP_S = 0.001

/** Carry a position and its speed toward a target through `seconds` of the spring, in SCROLL_EASE_STEP_S steps with both caps applied. */
export function stepSpring(position: number, velocity: number, target: number, seconds: number) {
  for (let spent = 0; spent < seconds; spent += SCROLL_EASE_STEP_S) {
    const step = Math.min(SCROLL_EASE_STEP_S, seconds - spent)
    let acceleration = SCROLL_EASE_OMEGA * SCROLL_EASE_OMEGA * (target - position) - 2 * SCROLL_EASE_OMEGA * velocity
    acceleration = Math.max(-SCROLL_EASE_MAX_ACCEL_PX_S2, Math.min(SCROLL_EASE_MAX_ACCEL_PX_S2, acceleration))
    // Semi-implicit Euler: the velocity steps first and the position
    // follows it — the order that keeps a stiff spring stable.
    velocity = Math.max(-SCROLL_EASE_MAX_SPEED_PX_S, Math.min(SCROLL_EASE_MAX_SPEED_PX_S, velocity + acceleration * step))
    position += velocity * step
  }
  return { position, velocity }
}

/** Whether a position has arrived: within half a pixel of the target and nearly still. */
export function springArrived(position: number, velocity: number, target: number) {
  return Math.abs(target - position) <= SCROLL_EASE_DONE_PX && Math.abs(velocity) <= SCROLL_EASE_REST_PX_S
}
