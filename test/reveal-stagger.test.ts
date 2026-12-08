import assert from 'node:assert/strict'
import test from 'node:test'
import { CHAT_REVEAL_MS, CHAT_REVEAL_STEPS } from '../src/features/chat-reveal/reveal-params.ts'
import { revealStagger } from '../src/features/chat-reveal/reveal-stagger.ts'

/**
 * The stagger decides whether a batch reads as characters arriving or as a
 * block appearing.
 *
 * Two characters born inside one step share that step's opacity, so they light
 * up together. The gap between neighbours therefore has to be at least one
 * step wide, or the fade is smooth in time and still chunky in space — the
 * fault a reader describes as "it is not per character".
 */
const STEP_MS = CHAT_REVEAL_MS / CHAT_REVEAL_STEPS

test('neighbouring characters are never closer than one step', () => {
  // Up to one character per step, the batch spreads a full step apart: the
  // sweep then moves exactly one character per frame, which is as per-character
  // as a 60 Hz screen can show.
  for (let count = 2; count <= CHAT_REVEAL_STEPS; count += 1) {
    const step = revealStagger(count, CHAT_REVEAL_MS, STEP_MS)
    assert.ok(
      step >= STEP_MS - 1e-9,
      `a batch of ${count} staggered ${step.toFixed(2)}ms apart, under one step of ${STEP_MS.toFixed(2)}ms`,
    )
  }
})

test('a small batch does not spread over a whole fade', () => {
  // Two characters a full fade apart would leave the second one invisible for
  // 240 ms while the first is already solid: the batch has to stay together.
  assert.equal(revealStagger(2, CHAT_REVEAL_MS, STEP_MS), STEP_MS)
  assert.equal(revealStagger(3, CHAT_REVEAL_MS, STEP_MS), STEP_MS)
})

test('a batch too large for one step per character still fits one fade', () => {
  // Past the step count the gap shrinks below a step, because the batch has to
  // finish inside one fade; the tail must not wait seconds. The first sample is
  // derived from the step count, so raising the steps does not turn it into a
  // batch that still gets a full step each.
  for (const count of [CHAT_REVEAL_STEPS * 2, 100, 500]) {
    const step = revealStagger(count, CHAT_REVEAL_MS, STEP_MS)
    const span = step * (count - 1)
    assert.ok(step < STEP_MS, `a batch of ${count} kept a full step each`,
    )
    assert.ok(
      span <= CHAT_REVEAL_MS + 1e-9,
      `a batch of ${count} spread over ${span.toFixed(0)}ms, past the ${CHAT_REVEAL_MS}ms fade`,
    )
  }
})

test('one character or none takes no step', () => {
  assert.equal(revealStagger(0, CHAT_REVEAL_MS, STEP_MS), 0)
  assert.equal(revealStagger(1, CHAT_REVEAL_MS, STEP_MS), 0)
})
