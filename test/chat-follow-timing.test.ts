import assert from 'node:assert/strict'
import test from 'node:test'
import { slideCarried, slideDuration, type SlideRun } from '../src/features/chat-follow/slide/timing.ts'
import {
  GLIDE_LONGEST_MS,
  GLIDE_MAX_CARRY_PX,
  GLIDE_MAX_MS,
  GLIDE_MIN_MS,
  GLIDE_PACE_CEILING_PX_PER_MS,
  GLIDE_WIDE_CARRY_PX,
} from '../src/features/chat-follow/slide/params.ts'

/**
 * What the follow promises.
 *
 * A slide is timed to the pace the answer arrives at, not to a pace of its own:
 * the gap between two writes is the time this slide has before the next one, so
 * a faster answer bounds the slide at once and a slower one lets it settle. It is
 * also bounded by the pace a reader can follow, so a table row landing 172px
 * takes the time that distance needs instead of being rushed through the same
 * short slide a word gets.
 *
 * The other half is the carried distance: the slide draws the column back down
 * by what the host's write took away. A cap below a table row puts the rest of
 * every row on the host's own write, which is the column jumping up by that much
 * in one frame.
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

test('a slide is timed to the pace the answer arrives at', () => {
  // A slow answer lets the slide settle inside its own gap; a fast one is
  // bounded by the shortest slide a cut would not be.
  assert.equal(slideDuration(4, 16), GLIDE_MIN_MS, 'a fast trickle is bounded at once')
  assert.equal(slideDuration(4, 200), 200, 'a slow answer gives the slide its own gap')
  // Never outside the bounds, whatever the gap.
  for (const gap of [0, 1, 16, 90, 400, 5000]) {
    const duration = slideDuration(24, gap)
    assert.ok(duration >= GLIDE_MIN_MS && duration <= GLIDE_MAX_MS, 'a ' + gap + 'ms gap gave ' + duration + 'ms')
  }
})

test('a slower answer never gets a shorter slide', () => {
  let previous = 0
  for (const gap of [16, 32, 64, 128, 256]) {
    const duration = slideDuration(24, gap)
    assert.ok(duration >= previous, 'a ' + gap + 'ms gap gave ' + duration + 'ms, shorter than the one before')
    previous = duration
  }
})

test('a long distance is never rushed: the pace ceiling bounds the speed', () => {
  // A table row is about 172px. Even with a 16ms gap it gets the longest
  // slide, not the gap: distance decides the time once it is the larger of
  // the two.
  const row = slideDuration(172, 16)
  assert.equal(row, GLIDE_MAX_MS, 'the row takes the longest slide, got ' + row)
  // The ceiling and the upper bound are two clamps on the same number, so the
  // effective speed can sit a little above the ceiling when MAX_MS binds first.
  // What must hold is that it never doubles it: a row is not a burst.
  const speed = 172 / row
  assert.ok(speed <= GLIDE_PACE_CEILING_PX_PER_MS * 1.1, 'a row ran at ' + speed + ' px/ms')
  // A word keeps the short slide: only the distance changes the time.
  assert.ok(slideDuration(4, 16) < row, 'a word must not take the whole slide')
})
test('the carried cap covers a table row, so nothing of it lands as a jump', () => {
  // A row landing with nothing owed: the whole row is drawn back down.
  const { backwards } = onNextPiece(0, slideDuration(172, 16), 16, 172)
  assert.ok(Math.abs(backwards) < 0.5, 'a 172px row reversed the column by ' + backwards + 'px')
  assert.ok(GLIDE_MAX_CARRY_PX >= 172, 'the cap must cover a row')
})

test('a cap below the row is what a jump looks like', () => {
  // The cap the engine shipped with for a while: 32px against a 172px row.
  const cap = 32
  const carried = slideCarried(run(cap, slideDuration(cap, 16), 0), 16)
  const started = Math.min(cap, carried + 172)
  const backwards = 172 - started
  assert.ok(backwards > 100, 'expected most of the row to land at once, got ' + backwards + 'px left over')
})

test('a wide arrival is slid on the wide stretch rather than cut', () => {
  // An answer filling its first screens, or a table laid out in one piece: the
  // write is wider than an ordinary slide answers.
  const wide = 500
  assert.ok(Math.min(GLIDE_MAX_CARRY_PX, wide) < wide, 'the ordinary cap cuts it')
  assert.equal(Math.min(GLIDE_WIDE_CARRY_PX, wide), wide, 'the wide stretch carries it whole')
})

test('the carried distance falls to nothing over the slide, on its own curve', () => {
  const whole = 100
  assert.equal(slideCarried(run(whole, 200, 0), 0), whole, 'nothing has run yet')
  assert.equal(slideCarried(run(whole, 200, 0), 200), 0, 'it has finished')
  // Monotonic, and never more than it started with: a curve that overshot would
  // draw the column past its place.
  let previous = whole
  for (const at of [20, 50, 100, 150]) {
    const carried = slideCarried(run(whole, 200, 0), at)
    assert.ok(carried <= previous + 0.001, 'the distance grew from ' + previous + ' to ' + carried)
    assert.ok(carried >= -0.001, 'the distance went negative: ' + carried)
    previous = carried
  }
})

test('the token duration is the ceiling a slide settles into', () => {
  assert.ok(GLIDE_LONGEST_MS >= GLIDE_MIN_MS, 'the token must allow the shortest slide')
  assert.equal(slideDuration(4, 0), GLIDE_LONGEST_MS, 'no gap measured yet takes the token duration')
})
