import { motionEaseAt } from '../../../shared/motion'
import { GLIDE_EASE_TOKEN, GLIDE_LONGEST_MS, GLIDE_MAX_MS, GLIDE_MIN_MS, GLIDE_PACE_CEILING_PX_PER_MS } from './params'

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
  // The curve the animation paints with, not the linear share of its duration:
  // with the two mixed up, every restart re-inflates the distance the frame
  // before it had already travelled.
  return run.from * (1 - motionEaseAt(GLIDE_EASE_TOKEN, linear))
}

/**
 * How long this slide may run (D95). An eye reads a slide's speed, not its
 * duration, and the speed that reads as stillness is the speed the answer
 * arrives at: text trickles in a few pixels a write, a table lands a row at a
 * time. A fixed pace therefore races the trickle — motion in bursts, each one a
 * step — and bursts through the row, thirty pixels in a frame at 172px. The pace
 * is read from the writes themselves, distance over the time since the previous
 * one, so the column keeps up with the answer instead of outrunning it, within
 * the bounds that keep a piece too small to time from reading as a cut and a
 * burst from keeping the tail off its place.
 */
export function slideDuration(distance: number, grewEvery: number): number {
  const byGap = grewEvery === 0 ? GLIDE_LONGEST_MS : grewEvery
  const byPace = Math.abs(distance) / GLIDE_PACE_CEILING_PX_PER_MS
  return Math.max(GLIDE_MIN_MS, Math.min(GLIDE_MAX_MS, Math.max(byGap, byPace)))
}
