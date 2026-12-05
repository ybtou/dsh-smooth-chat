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
 * These four thresholds decide whether a busy page fades or stands down.
 *
 * They were once ported looser than the reference project (120 / 120 / 6 / 1500
 * against 40 / 50 / 4 / 3000), on the reasoning that a busier page should keep
 * fading rather than give way. That reasoning is backwards: the fade is only
 * smooth while frames are short, so on a slow page the looser set keeps painting
 * a step every 60-100ms instead of standing down — the text arrives in lumps.
 * The values below are the reference project's, which does not show the fault.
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
  // Standing down is a state, not a flicker: long enough to stop alternating
  // between fading and not fading on a page that is only marginally slow.
  assert.equal(CHAT_REVEAL_YIELD_MS, 3000)
})
