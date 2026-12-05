import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CHAT_REVEAL_FRAME_GAP_MS,
  CHAT_REVEAL_HIDDEN_GAP_MS,
  CHAT_REVEAL_NOMINAL_FRAME_MS,
  CHAT_REVEAL_SLOW_FRAME_MS,
  CHAT_REVEAL_YIELD_MS,
} from '../src/features/chat-reveal/reveal-params.ts'

/**
 * These four thresholds decide whether a busy page fades or stands down, and
 * they were ported with numbers looser than the source this engine came from
 * (50 / 4 / 3000). On a machine drawing 60-100ms frames the looser set did
 * neither: too slow to count as slow, so the fade kept running in huge steps
 * instead of standing down. A test that only reads constants looks silly and
 * is the cheapest way to keep that from drifting back.
 */
test('the frame thresholds are the ones the fade was measured against', () => {
  // A gap past a nominal frame is compensated, so a fade does not skip ahead.
  assert.equal(CHAT_REVEAL_FRAME_GAP_MS, 40)
  assert.ok(CHAT_REVEAL_FRAME_GAP_MS > CHAT_REVEAL_NOMINAL_FRAME_MS)
  // Under 20 fps the fade's steps sit for tens of milliseconds: that is slow.
  assert.equal(CHAT_REVEAL_SLOW_FRAME_MS, 50)
  assert.ok(CHAT_REVEAL_SLOW_FRAME_MS >= CHAT_REVEAL_FRAME_GAP_MS)
  // A hidden page is not a busy one, and must not count toward standing down.
  assert.ok(CHAT_REVEAL_HIDDEN_GAP_MS > CHAT_REVEAL_SLOW_FRAME_MS * 10)
  // Standing down is a state, not a flicker: long enough to stop alternating.
  assert.equal(CHAT_REVEAL_YIELD_MS, 3000)
})
