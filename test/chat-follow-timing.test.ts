import assert from 'node:assert/strict'
import test from 'node:test'
import { slideCarried, slideDuration, type SlideRun } from '../src/features/chat-follow/slide/timing.ts'
import { GLIDE_MAX_CARRY_PX } from '../src/features/chat-follow/slide/params.ts'

/**
 * The follow's one invariant: the distance a slide is started from must be the
 * distance the host's write took away.
 *
 * `startSlide` puts the column back down by `min(GLIDE_MAX_CARRY_PX, carried + wrote)`
 * and slides it to rest. If that sum exceeds the cap while `wrote` is under it,
 * the excess is paid in the frame the write lands, in the wrong direction: the
 * column is drawn below its place and then slides up past it. A reader sees that
 * as a judder on every piece, and it is what a slide timed longer than the gap
 * between pieces produces.
 */

/** A slide as `startSlide` leaves it: the distance it started from and its clock. */
const run = (from: number, duration: number, madeAt: number): SlideRun =>
  ({ from, duration, madeAt, column: {} as Animation, counters: [] })

/** What the column does on the piece that lands `gap` ms after the slide began. */
const onNextPiece = (from: number, duration: number, gap: number, wrote: number) => {
  const carried = slideCarried(run(from, duration, 0), gap)
  const started = Math.min(GLIDE_MAX_CARRY_PX, carried + wrote)
  // The frame the write lands: the host moved the content up by `wrote`, the
  // slide draws it back down by `started`. Positive means it moved down.
  return { carried, started, backwards: wrote - started }
}

test('a slide is timed to the gap between pieces, so it owes nothing when the next lands', () => {
  for (const gap of [16, 24, 33, 50, 100]) {
    const duration = slideDuration(gap)
    assert.equal(duration, gap, `a ${gap}ms gap must give a ${gap}ms slide, got ${duration}`)
    // At the next piece the slide has run its whole duration.
    const { carried } = onNextPiece(24, duration, gap, 24)
    assert.ok(Math.abs(carried) < 0.5, `${gap}ms gap left ${carried}px owing`)
  }
})

test('the piece that lands after a paid-back slide moves the column nowhere', () => {
  for (const gap of [16, 33, 50]) {
    const { backwards } = onNextPiece(24, slideDuration(gap), gap, 24)
    assert.ok(Math.abs(backwards) < 0.5, `${gap}ms gap reversed the column by ${backwards}px`)
  }
})

test('a slide longer than the gap reverses the column, which is the judder', () => {
  // The 90ms floor the engine shipped with: five times a 16ms gap.
  const duration = 90
  const { carried, started, backwards } = onNextPiece(24, duration, 16, 24)
  assert.ok(carried > 20, `expected most of the distance still owing, got ${carried}`)
  assert.equal(started, GLIDE_MAX_CARRY_PX)
  // 24px written, 32px drawn back down: the column moves down 8px on a piece
  // that only ever grew, and slides up from there.
  assert.ok(backwards < -7 && backwards > -9, `expected about -8px, got ${backwards}`)
})

test('the first piece of a stream, with no gap measured yet, takes the longest slide', () => {
  assert.ok(slideDuration(0) > 100)
})

test('a gap longer than the longest token is bounded by the token', () => {
  const longest = slideDuration(0)
  assert.equal(slideDuration(longest * 4), longest)
})

test('a sub-millisecond gap still gives a slide rather than a division by zero', () => {
  assert.ok(slideDuration(0.2) >= 1)
})
