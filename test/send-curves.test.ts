import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CHAT_MORPH_END,
  CHAT_RISE_DAMPING,
  CHAT_RISE_OMEGA,
  CHAT_SHAPE_SAMPLES,
  chatSendCornerRadius,
  chatSendMorphProgress,
  chatSendRiseProgress,
  chatSendShadowSpread,
  chatSendSpringProgress,
  chatSendStepOpacity,
} from '../src/features/chat-send/send-shape.ts'
import { chatSendOpaque, chatSendPixel } from '../src/features/chat-send/send-snapshot.ts'

/** Walk a curve over the flight's own sampling. */
const curve = (at: (u: number) => number) =>
  Array.from({ length: CHAT_SHAPE_SAMPLES + 1 }, (_, step) => at(step / CHAT_SHAPE_SAMPLES))

test('the damped spring starts at rest and settles on its target', () => {
  assert.equal(chatSendSpringProgress(0, 1, 16), 0)
  assert.ok(Math.abs(chatSendSpringProgress(1, 1, 16) - 1) < 0.02, 'critical damping lands near 1 by the end')
  // A critically damped spring never passes its target; the under-damped one does.
  assert.ok(curve(u => chatSendSpringProgress(u, 1, 16)).every(value => value <= 1 + 1e-9))
  assert.ok(curve(u => chatSendSpringProgress(u, CHAT_RISE_DAMPING, CHAT_RISE_OMEGA)).some(value => value > 1))
})

test('the rise starts at zero and lands exactly on one', () => {
  assert.equal(chatSendRiseProgress(0), 0)
  assert.ok(Math.abs(chatSendRiseProgress(1) - 1) < 1e-9, 'the residual is taken out of the end')
})

test('the shape finishes early and never runs backwards', () => {
  assert.equal(chatSendMorphProgress(0), 0)
  assert.equal(chatSendMorphProgress(CHAT_MORPH_END), 1)
  assert.equal(chatSendMorphProgress(1), 1)
  const values = curve(chatSendMorphProgress)
  for (let index = 1; index < values.length; index += 1) {
    assert.ok(values[index]! >= values[index - 1]! - 1e-9, `step ${index} went backwards`)
  }
})

test('a corner radius keeps its shape under both scales and never divides by zero', () => {
  assert.equal(chatSendCornerRadius(12, 1, 1), '12px / 12px')
  assert.equal(chatSendCornerRadius(12, 2, 0.5), '6px / 24px')
  assert.equal(chatSendCornerRadius(12, 0, 0), '600px / 600px', 'the floor keeps the value finite')
})

test('the halo reads its spread from the shadow, not from rgb() numbers', () => {
  assert.equal(chatSendShadowSpread('none'), 0)
  assert.equal(chatSendShadowSpread(''), 0)
  assert.equal(chatSendShadowSpread('rgba(0, 0, 0, 0.08) 0px 8px 24px 4px'), 28, 'blur 24 plus spread 4')
  assert.equal(chatSendShadowSpread('0px 1px 2px 3px rgba(0, 0, 0, 0.2)'), 5, 'blur 2 plus spread 3')
  // Every length in the shadow is read; rgb()'s own numbers are masked out first,
  // and a bare 0 (no unit) is not a length the parser can place.
  assert.equal(chatSendShadowSpread('0 1px 2px 3px rgba(0, 0, 0, 0.2)'), 3, 'a unitless zero shifts the tuple')
})

test('a step is opaque inside its window and clear outside it', () => {
  // A step, not a ramp: each edge is two frames at the same offset, so the
  // opacity jumps there instead of fading across the whole flight.
  const pairs = (frames: Keyframe[]) => frames.map(frame => [frame.offset, frame.opacity])
  assert.deepEqual(pairs(chatSendStepOpacity(0.25, 0.75)), [
    [0, '0'], [0.25, '0'], [0.25, '1'], [0.75, '1'], [0.75, '0'], [1, '0'],
  ])
  // The first step is the draft itself: it starts opaque, with no leading clear.
  assert.deepEqual(pairs(chatSendStepOpacity(0, 1)), [[0, '1'], [1, '1']])
})

test('a translucent bubble is flattened over what stands behind it', () => {
  assert.equal(chatSendOpaque('rgb(10, 20, 30)', 'rgb(0, 0, 0)'), 'rgb(10, 20, 30)', 'an opaque colour is left alone')
  assert.equal(chatSendOpaque('rgba(255, 0, 0, 0.5)', 'rgb(0, 0, 255)'), 'rgb(128, 0, 128)')
  assert.equal(chatSendOpaque('rgba(255, 0, 0, 0.5)', 'rgba(0, 0, 255, 0)'), 'rgba(255, 0, 0, 0.5)', 'over nothing it keeps its own alpha')
})

test('an unreadable length counts as zero rather than breaking the flight', () => {
  assert.equal(chatSendPixel('12.5px'), 12.5)
  assert.equal(chatSendPixel(''), 0)
  assert.equal(chatSendPixel('auto'), 0)
})
