import assert from 'node:assert/strict'
import test from 'node:test'
import { springArrived, stepSpring } from '../src/engine/spring.ts'

/** One frame at 60 Hz, the interval the scroll owner feeds the spring. */
const FRAME_S = 16.7 / 1000

test('the spring closes a gap without overshooting it', () => {
  let position = 0
  let velocity = 0
  let frames = 0
  while (!springArrived(position, velocity, 400) && frames < 600) {
    const next = stepSpring(position, velocity, 400, FRAME_S)
    position = next.position
    velocity = next.velocity
    frames += 1
    assert.ok(position <= 400.5, `overshot to ${position} on frame ${frames}`)
  }
  assert.ok(springArrived(position, velocity, 400), `did not arrive in ${frames} frames`)
  // 95% of a short gap is covered in about 170ms.
  assert.ok(frames < 30, `took ${frames} frames`)
})

test('a short gap is 95% covered in about the documented 170ms', () => {
  // Ten frames at 60 Hz is 167ms, the stretch the constants are tuned for; the
  // speed and acceleration caps only start to bind past the lead distance.
  let position = 0
  let velocity = 0
  for (let frame = 0; frame < 10; frame += 1) {
    const next = stepSpring(position, velocity, 30, FRAME_S)
    position = next.position
    velocity = next.velocity
  }
  assert.ok(position > 28.2, `covered only ${position} of 30`)
  assert.ok(position < 30, `arrived early at ${position}`)
})

test('a lead-distance gap is most of the way in the same 170ms', () => {
  let position = 0
  let velocity = 0
  for (let frame = 0; frame < 10; frame += 1) {
    const next = stepSpring(position, velocity, 1200, FRAME_S)
    position = next.position
    velocity = next.velocity
  }
  assert.ok(position > 1200 * 0.2, `covered only ${position} of 1200`)
})

test('the speed cap holds however far the target is', () => {
  const next = stepSpring(0, 0, 1e6, FRAME_S)
  assert.ok(next.velocity <= 2400 + 1e-9, `velocity ${next.velocity}`)
  assert.ok(next.position <= 2400 * FRAME_S + 1e-6, `position ${next.position}`)
})

test('a still position on its target has arrived; a fast or distant one has not', () => {
  assert.equal(springArrived(100, 0, 100), true)
  assert.equal(springArrived(100.4, 0, 100), true)
  assert.equal(springArrived(101, 0, 100), false)
  assert.equal(springArrived(100, 50, 100), false)
})

test('zero seconds changes nothing', () => {
  const next = stepSpring(12, 34, 500, 0)
  assert.deepEqual(next, { position: 12, velocity: 34 })
})
