import { motionEaseAt } from '../../../shared/motion'
import { GLIDE_EASE_TOKEN, GLIDE_LONGEST_MS } from './params'

/** One slide in flight: the column's animation, the counter-slides on stuck chrome, and what it started from. */
export interface SlideRun {
  column: Animation
  counters: Animation[]
  from: number
  duration: number
  madeAt: number
}

/**
 * The distance the running slide still carries, off the wall clock and its
 * curve: no style is read.
 *
 * The animation's own clock is not asked. A page that is not being painted —
 * another window in front, a session opened in the background — holds its
 * animations: one made just before the page went away keeps `startTime`
 * null, or keeps a start time the document's timeline no longer advances
 * past. Read from that clock the slide has not begun, so it hands back its
 * whole distance on every growth and the column restarts from the far end
 * each frame: the transcript shakes in place until the stream ends. Time
 * passing is what a held animation does not report and the wall clock does.
 */
export function slideCarried(run: SlideRun, now: number): number {
  const linear = (now - run.madeAt) / run.duration
  if (!(linear > 0)) return run.from
  if (linear >= 1) return 0
  // The curve the animation paints with, not the linear share of its
  // duration: with the two mixed up, every restart re-inflates the distance
  // the frame before it had already travelled.
  return run.from * (1 - motionEaseAt(GLIDE_EASE_TOKEN, linear))
}

/**
 * How long this slide may run (D95): the gap the last two pieces kept.
 *
 * A slide still moving when the next piece lands starts its restart from a
 * distance it had not paid back yet, and `startSlide` clamps that distance — so
 * the excess is paid in the frame the piece lands, backwards: the column is
 * drawn below its place and slides up past where the write put it. Timed to the
 * gap, the slide has paid back to nothing by the next piece, the restart carries
 * no debt, and the column moves only as far as the answer grew.
 *
 * A floor was tried here (90ms) and is the whole of that judder: with pieces
 * arriving every 16ms the slide is five times the gap, the debt never clears,
 * and every piece pays a little of it backwards.
 */
export function slideDuration(grewEvery: number): number {
  if (grewEvery === 0) return GLIDE_LONGEST_MS
  return Math.min(GLIDE_LONGEST_MS, Math.max(grewEvery, 1))
}