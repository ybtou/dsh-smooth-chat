import { GLIDE_LONGEST_MS, GLIDE_MAX_MS, GLIDE_MIN_MS, GLIDE_NOMINAL_PX } from './params'

/** One slide in flight: the column's animation, the counter-slides on stuck chrome, and what it started from. */
export interface SlideRun {
  column: Animation
  counters: Animation[]
  from: number
  duration: number
  madeAt: number
}

/**
 * The distance the running slide still carries, off the wall clock and the
 * animation's own linear clock: no style is read.
 *
 * The animation's own clock is not asked. A page that is not being painted —
 * another window in front, a session opened in the background — holds its
 * animations: one made just before the page went away keeps `startTime` null, or
 * keeps a start time the document's timeline no longer advances past. Read from
 * that clock the slide has not begun, so it hands back its whole distance on
 * every growth and the column restarts from the far end each frame: the
 * transcript shakes in place until the stream ends. Time passing is what a held
 * animation does not report and the wall clock does.
 */
export function slideCarried(run: SlideRun, now: number): number {
  const linear = (now - run.madeAt) / run.duration
  if (!(linear > 0)) return run.from
  if (linear >= 1) return 0
  // The animation is linear, so the share of the distance still owed is the
  // share of the time left. Reading it off a curve while the animation runs
  // linear would re-inflate the distance the frame before had already travelled.
  return run.from * (1 - linear)
}

/**
 * How long this slide may run: the time its distance takes at the slide's own
 * speed, and nothing else.
 *
 * A slide is read by its speed, not its duration. Timed by the gap between
 * arrivals instead, a table row landing 172px gets the same short slide as a
 * word arriving 4px and covers it in a third of the time — 33px in one frame,
 * which is the column lurching up. At a fixed speed the row simply takes longer,
 * and the longest frame of any slide is the same whatever lands.
 */
export function slideDuration(distance: number): number {
  const bySpeed = Math.abs(distance) / GLIDE_NOMINAL_PX * GLIDE_LONGEST_MS
  return Math.max(GLIDE_MIN_MS, Math.min(GLIDE_MAX_MS, bySpeed))
}
