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
 * @param open - handed the content's height, once; called from a frame's write
 *     phase. The caller decides whether there is anything to open.
 * @returns cancels the wait; `open` is not called afterwards.
 */
export function openWhenShaped(target: HTMLElement, from: number, settle: boolean, open: (contentHeight: number) => void): () => void {
  let cancelled = false
  /** The frame in flight; cancelling it also stops the chain. */
  let cancelFrame: (() => void) | null = null
  const step = (left: number, previous: number) => {
    let height = 0
    cancelFrame = requestFrame({
      read() {
        // The content's own height, not the box's. The caller holds the box at
        // `from` for the length of this wait — otherwise the rows below the door
        // are pushed down by a body that has not begun to roll yet, and jump back
        // when it does, which is the flash a reader sees as the content below
        // hopping. scrollHeight is unaffected by that held height.
        height = inPagePixels(target.scrollHeight)
      },
      write() {
        cancelFrame = null
        if (cancelled) return
        // A second reading that did not outgrow the first is a body at rest:
        // a tall one has its content, a short one has only its padding, and
        // waiting longer would only delay the latter for nothing. A body with
        // nothing to open reports itself too, so the caller can let go of the hold.
        if (!settle || (height === previous && previous >= 0) || left <= 0 || height <= from) {
          open(height)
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
