import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CHAT_REVEAL_HIDDEN_GAP_MS,
  CHAT_REVEAL_NOMINAL_FRAME_MS,
  CHAT_REVEAL_SLOW_FRAME_MS,
  CHAT_REVEAL_YIELD_MS,
} from '../src/features/chat-reveal/reveal-params.ts'

/**
 * These thresholds decide whether a busy page fades or stands down.
 *
 * They were once ported looser than the reference project (120 / 120 / 6 / 1500
 * against 40 / 50 / 4 / 3000), on the reasoning that a busier page should keep
 * fading rather than give way. That reasoning is backwards: the fade is only
 * smooth while frames are short, so on a slow page the looser set keeps painting
 * a step every 60-100ms instead of standing down — the text arrives in lumps.
 * The values below are the reference project's, which does not show the fault.
 */
test('the frame thresholds are the ones the fade was measured against', () => {
  // Under 20 fps the fade's steps sit for tens of milliseconds: that is slow.
  assert.equal(CHAT_REVEAL_SLOW_FRAME_MS, 50)
  assert.ok(CHAT_REVEAL_SLOW_FRAME_MS > CHAT_REVEAL_NOMINAL_FRAME_MS)
  // A hidden page is not a busy one, and must not count toward standing down.
  assert.ok(CHAT_REVEAL_HIDDEN_GAP_MS > CHAT_REVEAL_SLOW_FRAME_MS * 10)
  // The same threshold decides whether a gap gives its blank back to the fade.
  // It has to sit past anything a busy main thread does — an unresolved table
  // or a re-parsed markdown is hundreds of milliseconds — or the text the
  // reader just read is drawn back at nought opacity for the length of the
  // stall. A second is the floor for that.
  assert.ok(CHAT_REVEAL_HIDDEN_GAP_MS >= 1000)
  // Standing down is a state, not a flicker: long enough to stop alternating
  // between fading and not fading on a page that is only marginally slow.
  assert.equal(CHAT_REVEAL_YIELD_MS, 3000)
})
