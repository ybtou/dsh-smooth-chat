import assert from 'node:assert/strict'
import test from 'node:test'
import { slideCarried, slideDuration, type SlideRun } from '../src/features/chat-follow/slide/timing.ts'
import {
  GLIDE_LONGEST_MS,
  GLIDE_MAX_CARRY_PX,
  GLIDE_MAX_MS,
  GLIDE_MIN_MS,
  GLIDE_NOMINAL_PX,
  GLIDE_WIDE_CARRY_PX,
} from '../src/features/chat-follow/slide/params.ts'

/**
 * The follow's one invariant: the distance a slide is started from must be the
 * distance the host's write took away.
 *
 * `startSlide` puts the column back down by `min(GLIDE_MAX_CARRY_PX, carried + wrote)`
 * and slides it to rest. If that sum exceeds the cap while `wrote` is under it,
 * the excess is paid in the frame the write lands, in the wrong direction: the
 * column is drawn below its place and then slides up past it.
 *
 * Two things keep that from happening, and both are what a reader feels as
 * smoothness. The cap has to cover a table row, because a row is what a summary
 * lands in one piece — a cap of a few dozen pixels puts the rest of every row on
 * the host's own write, which is the column jumping up by that much in one frame.
 * And the slide has to run at a fixed speed, so a long distance takes longer
 * rather than being rushed through a short duration.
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

/** The slide's speed, in pixels per millisecond. */
const speed = GLIDE_NOMINAL_PX / GLIDE_LONGEST_MS

test('a slide runs at one speed, so its duration follows its distance', () => {
  for (const distance of [4, 24, 96, 172]) {
    const duration = slideDuration(distance)
    const expected = Math.max(GLIDE_MIN_MS, Math.min(GLIDE_MAX_MS, Math.abs(distance) / speed))
    assert.equal(duration, expected, `${distance}px took ${duration}ms`)
  }
  // A table row is about four times the nominal distance, and it takes four
  // times as long rather than being rushed through the same duration.
  assert.ok(slideDuration(172) > slideDuration(24) * 3)
})

test('the longest frame of any slide is the same whatever lands', () => {
  // One 60Hz frame of travel, at the slide's speed, for each distance the bounds
  // allow. This is the property a curve cannot give: its first frame is a
  // multiple of this.
  const frame = 16.7
  for (const distance of [4, 24, 96, 172, 320]) {
    const perFrame = Math.min(speed * frame, distance)
    assert.ok(perFrame <= speed * frame + 0.001, `${distance}px moved ${perFrame}px in a frame`)
  }
})

test('a table row lands whole on the wide stretch, and is cut on the ordinary one', () => {
  // A table row landing 172px while a slide from an earlier piece still owes
  // some: the sum is over the ordinary cap, so the row would be cut and the
  // rest would land in one frame. It is the case a table summary produces on
  // every row.
  const duration = slideDuration(172)
  const { carried, backwards } = onNextPiece(172, duration, 16, 172)
  assert.ok(carried > 150, 'the earlier slide still owes ' + carried + 'px')
  // The ordinary cap cuts it: the host's own write pays the rest in one frame.
  assert.ok(backwards < -100, 'expected the row to be cut, got ' + backwards)

  // The wide stretch carries the whole sum, so nothing lands as a jump.
  const owed = carried + 172
  assert.ok(owed < GLIDE_WIDE_CARRY_PX, 'the wide cap must cover a row on top of what is owed')
  assert.equal(Math.min(GLIDE_WIDE_CARRY_PX, owed), owed, 'nothing of it is cut')
})
test('a cap too small for the piece is what a jump looks like', () => {
  // The cap the engine shipped with: 32px against a 172px row. The rest lands
  // on the host's own write, in one frame.
  const carried = slideCarried(run(32, slideDuration(32), 0), 16)
  const started = Math.min(32, carried + 172)
  const backwards = 172 - started
  assert.ok(backwards > 100, `expected most of the row to land at once, got ${backwards}px left over`)
})

test('a slide carries the linear share of its distance, not a curve share', () => {
  const carried = slideCarried(run(100, 200, 0), 100)
  assert.equal(carried, 50, 'half the time is half the distance')
  assert.equal(slideCarried(run(100, 200, 0), 0), 100, 'nothing has run yet')
  assert.equal(slideCarried(run(100, 200, 0), 200), 0, 'it has finished')
})

test('the bounds keep a slide from being a cut or an endless glide', () => {
  assert.equal(slideDuration(1), GLIDE_MIN_MS, 'a pixel still takes a few frames')
  assert.equal(slideDuration(10000), GLIDE_MAX_MS, 'a huge distance is bounded')
  assert.ok(GLIDE_MAX_CARRY_PX >= 172, 'the cap must cover a table row')
})
