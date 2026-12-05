import { conversationScroller, findFollowTailButton } from '../chat-dom'
import { isScrollEasing } from '../scroll-ease'

/** How many times a hand-back looks again; the host may turn its follow off a beat later. */
const FOLLOW_LOOK_ROUNDS = 5
/** The gap between two looks; five of them cover the host's 500 ms sampling window. */
const FOLLOW_LOOK_INTERVAL_MS = 100

export interface HandBackOptions {
  /** Asked before every look; the hand-back gives up where it reads false. */
  stillWanted?: () => boolean
  /** Runs once the round is over, whether the follow came back or the looks ran out. */
  onSettled?: () => void
}

/**
 * Hand the conversation back to the host's own follow, lighting it up again when it is off. The host turns its follow off on any write inside its 500 ms sampling window and leaves one way back: the back-to-end button it renders only while off. The hand-back stands the follow up from the end the reader is already at: the button click covers the start of an execution, when there is no scrollbar and no scroll event, and the looks in between cover the host turning its follow off a beat late.
 * @param ownerGeneration - read when the hand-back starts and before every look: one begun in an owner installation ends with it.
 */
export function createFollowHandBack(ownerGeneration: () => number) {
  return function handBackFollow(options?: HandBackOptions) {
    const generation = ownerGeneration()
    const stillWanted = () => generation === ownerGeneration() && (options?.stillWanted?.() ?? true)
    const onSettled = options?.onSettled ?? null
    const scroller = conversationScroller()
    if (scroller === null) {
      if (onSettled !== null) onSettled()
      return
    }
    // A position above the end is where the reader reads, and the end standing
    // above it is no sign of a follow that fell behind: the host restores the
    // saved position of a conversation inside the last screen whenever the reader
    // returns to it, and walking that place to the end would move what he went
    // back to read (D40 leaves the move to the reader). The hand-back stands the
    // follow up from the end; a reader above it keeps the host's button to come
    // down himself.
    if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 0.5) {
      if (onSettled !== null) onSettled()
      return
    }
    let rounds = 0
    const look = () => {
      if (!stillWanted() || rounds >= FOLLOW_LOOK_ROUNDS) {
        if (onSettled !== null) onSettled()
        return
      }
      rounds += 1
      // A position still easing is not one to press over: the host's own jump
      // would drop the ease before its curve had carried the position anywhere.
      if (isScrollEasing(scroller)) {
        window.setTimeout(look, FOLLOW_LOOK_INTERVAL_MS)
        return
      }
      // A pinned position does not mean the follow is back: the settlement may
      // switch it off a beat later, and after that only the button brings it
      // back. The button stands on the page only while the follow is off, so
      // finding one is the reading.
      const button = findFollowTailButton()
      if (button !== null) {
        button.click()
        if (onSettled !== null) onSettled()
        return
      }
      window.setTimeout(look, FOLLOW_LOOK_INTERVAL_MS)
    }
    window.setTimeout(look, FOLLOW_LOOK_INTERVAL_MS)
  }
}