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
 * The source this engine came from uses 40 / 50 / 4 / 3000. Those were tried
 * here and made the real machine worse: the engine stood down far more often,
 * and a reader reported the output arriving in lumps rather than fading. The
 * looser set below is what the reader's machine was measured against, so it is
 * the one that stays until a measurement says otherwise.
 */
test('the frame thresholds are the ones the fade was measured against', () => {
  // A gap past a nominal frame is compensated, so a fade does not skip ahead.
  assert.equal(CHAT_REVEAL_FRAME_GAP_MS, 120)
  assert.ok(CHAT_REVEAL_FRAME_GAP_MS > CHAT_REVEAL_NOMINAL_FRAME_MS)
  // Only a frame this slow means the fade's steps would sit visibly.
  assert.equal(CHAT_REVEAL_SLOW_FRAME_MS, 120)
  assert.ok(CHAT_REVEAL_SLOW_FRAME_MS >= CHAT_REVEAL_FRAME_GAP_MS)
  // A hidden page is not a busy one, and must not count toward standing down.
  assert.ok(CHAT_REVEAL_HIDDEN_GAP_MS > CHAT_REVEAL_SLOW_FRAME_MS)
  // Standing down lasts long enough to be a state rather than a flicker, and
  // short enough that a reader does not lose the fade for a whole answer.
  assert.equal(CHAT_REVEAL_YIELD_MS, 1500)
})
