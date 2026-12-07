import assert from 'node:assert/strict'
import test from 'node:test'
import { CHAT_REVEAL_MS, CHAT_REVEAL_STEPS } from '../src/features/chat-reveal/reveal-params.ts'
import { CHAT_REVEAL_NOMINAL_FRAME_MS } from '../src/features/chat-reveal/reveal-params.ts'
import { revealStepsSheet } from '../src/features/chat-reveal/reveal-steps.ts'
import { fadeOpacityAt } from '../src/shared/fade.ts'

/**
 * The fade is drawn in steps, so the step width is what the eye sees as motion.
 * A step held longer than a frame is a jump the reader watches happen: the text
 * stutters into place instead of fading. The count and the duration have to stay
 * in that relation, whichever of them is edited.
 */
test('one fade step is never longer than one frame', () => {
  const stepMs = CHAT_REVEAL_MS / CHAT_REVEAL_STEPS
  assert.ok(
    stepMs <= CHAT_REVEAL_NOMINAL_FRAME_MS,
    `a step lasts ${stepMs.toFixed(1)}ms against a ${CHAT_REVEAL_NOMINAL_FRAME_MS}ms frame`,
  )
})

test('the stylesheet draws one rule per step, each brighter than the last', () => {
  const sheet = revealStepsSheet()
  const alphas = [...sheet.matchAll(/currentColor\) (\d+\.\d+)%/g)].map(match => Number(match[1]))
  assert.equal(alphas.length, CHAT_REVEAL_STEPS)
  for (let index = 1; index < alphas.length; index += 1) {
    assert.ok(alphas[index] > alphas[index - 1], `step ${index} is not brighter than step ${index - 1}`)
  }
  assert.equal(alphas[alphas.length - 1], 100)
})

test('every step is distinguishable from the one before it', () => {
  // Steps that round to the same opacity are steps the reader never sees, and
  // the batch then lights up in fewer clumps than the count promises.
  const seen = new Set<string>()
  for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
    seen.add((fadeOpacityAt(step) * 100).toFixed(2))
  }
  assert.equal(seen.size, CHAT_REVEAL_STEPS)
})
