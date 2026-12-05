/** Waiting for a freshly inserted body to take shape before its opening roll starts. */

import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { inPagePixels } from '../../../shared/page-zoom'

/**
 * The most frames an opening waits for its body to take shape. A reasoning
 * body is markdown the host renders after the insert, and the frames right
 * after it hold nothing but its padding: a roll started there spends its whole
 * length on the padding and the content then lands at full height in one step.
 * The roll starts from the first height a later frame does not outgrow; this
 * is the backstop for a body that keeps growing longer than that.
 */
export const FOLD_OPEN_WAIT_FRAMES = 4

/**
 * Measure a body across frames and open it once it has taken shape.
 *
 * The intent flushes in the frame React inserts the body, before the host has
 * laid its content out. The height is read in a frame's read phase, and the
 * roll starts from the first height a later frame does not outgrow: a body
 * still filling in waits rather than rolls. A body with nothing to open (its
 * height has not passed `from`) is not opened at all.
 *
 * @param target - the element the roll will resize.
 * @param from - the height the roll starts from.
 * @param settle - whether the body is still growing by design, so waiting for
 *     it to rest would only delay the roll.
 * @param open - start the roll; only called once, from a frame's write phase.
 * @returns cancels the wait; the roll is not started afterwards.
 */
export function openWhenShaped(target: HTMLElement, from: number, settle: boolean, open: () => void): () => void {
  let cancelled = false
  /** The frame in flight; cancelling it also stops the chain. */
  let cancelFrame: (() => void) | null = null
  const step = (left: number, previous: number) => {
    let height = 0
    cancelFrame = requestFrame({
      read() {
        height = inPagePixels(target.getBoundingClientRect().height)
      },
      write() {
        cancelFrame = null
        if (cancelled || height <= from) return
        // A second reading that did not outgrow the first is a body at rest:
        // a tall one has its content, a short one has only its padding, and
        // waiting longer would only delay the latter for nothing.
        if (!settle || (height === previous && previous >= 0) || left <= 0) {
          open()
          return
        }
        step(left - 1, height)
      },
    })
  }
  step(FOLD_OPEN_WAIT_FRAMES, -1)
  return () => {
    cancelled = true
    cancelFrame?.()
    cancelFrame = null
  }
}
