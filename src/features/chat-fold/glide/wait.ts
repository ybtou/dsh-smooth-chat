/** The waits one fold leaves behind: the reader's stillness, the busy window, the host's collapse. */

import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { handBackFollow, readerMovedSince } from '@dsh-smooth-chat/engine/scroll-owner'
import { motionMs } from '../../../shared/motion'
import { keepChatFoldBusy } from './busy'

/** The stretch a roll without an animation is counted with; a running roll is counted with its own duration. */
const FOLD_ROLL_MS = motionMs('--dsh-claude-duration-move')
/**
 * How many frames to wait for React to take the collapse before the shutdown
 * animation is withdrawn. The wait is a backstop, not a budget: withdrawing the
 * pinned height while the host still holds the full one snaps the body back to
 * its open height for the frame it takes React to collapse it, and that snap is
 * the answer's last line jumping up as the answer finishes. The settle of a
 * finished answer is a heavy frame for the host, so the window is generous.
 */
const FOLD_SHUT_CONFIRM_FRAMES = 12

/** Record reader scroll events during the fold; composer input events do not count as scrolling. */
export function foldWatchReader(atBottom: boolean) {
  const since = performance.now()
  return { atBottom, moved: () => readerMovedSince(since) }
}

/** One fold's settle credentials (foldWatchReader). */
export type FoldWatch = ReturnType<typeof foldWatchReader>

/** Hand follow back only when the reader started at the bottom and has not scrolled since. */
function foldHandBackFollow(watch: FoldWatch) {
  if (!watch.atBottom) return
  // He took the scroll over himself in between: the hand-back is void.
  handBackFollow({ stillWanted: () => !watch.moved() })
}

/** Wait for the actual animation when present because stalls extend it; otherwise use the duration. */
export function foldSettleAfter(watch: FoldWatch, roll?: Animation | null) {
  if (roll === null || roll === undefined) {
    const timer = window.setTimeout(() => {
      foldHandBackFollow(watch)
    }, FOLD_ROLL_MS)
    return () => { window.clearTimeout(timer) }
  }
  // A settle an ended generation should not make is dropped rather than left:
  // the hand-back walks the position and presses the host's own button.
  let stopped = false
  const settle = () => {
    if (stopped) return
    foldHandBackFollow(watch)
  }
  roll.finished.then(settle, settle)
  return () => { stopped = true }
}

/** Keep the busy window open for as long as the roll reports running. */
export function foldKeepBusy(roll: Animation, opening = false) {
  /** Set by the returned stop: the look in flight does not book another. */
  let stopped = false
  /** Cancels the frame the next look waits on. */
  let cancelLook: (() => void) | null = null
  const look = () => {
    cancelLook = null
    if (stopped || roll.playState !== 'running') return
    keepChatFoldBusy(opening)
    cancelLook = requestFrame({ write: look })
  }
  cancelLook = requestFrame({ write: look })
  return () => {
    stopped = true
    if (cancelLook !== null) cancelLook()
    cancelLook = null
  }
}

/** fill:forwards pins the final height; wait for React's collapse before cancelling to avoid a full-height jump. */
export function foldConfirmCollapsed(settled: () => boolean, done: () => void) {
  /** Set by the returned stop: the frames in flight do not press on. */
  let stopped = false
  /** Cancels the frame the next look waits on. */
  let cancelLook: (() => void) | null = null
  let tries = 0
  const step = () => {
    cancelLook = null
    if (stopped) return
    if (settled() || tries >= FOLD_SHUT_CONFIRM_FRAMES) {
      done()
      return
    }
    tries += 1
    cancelLook = requestFrame({ write: step })
  }
  step()
  return () => {
    stopped = true
    if (cancelLook !== null) cancelLook()
    cancelLook = null
  }
}
