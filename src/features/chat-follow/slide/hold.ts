import { FOLLOW_HOLD_ATTR } from '../../../constants'

/** The door's hold mark on the column carrying it. */
export interface HoldMark {
  mark(flow: HTMLElement): void
  release(): void
}

/**
 * Put the hold mark on the column while a door rolls. A door's height change
 * reads to the host as a reader who left the tail, so the host takes
 * data-chat-following-tail away; the waiting line's pin waits for that
 * attribute (features/chat-wait/chat-wait.css), and this mark keeps the pin
 * standing until the fold hands the follow back.
 */
export function createHoldMark(): HoldMark {
  /** The column the hold mark is on, or null while no door holds it. */
  let heldColumn: HTMLElement | null = null

  const release = () => {
    if (heldColumn === null) return
    heldColumn.removeAttribute(FOLLOW_HOLD_ATTR)
    heldColumn = null
  }

  const mark = (flow: HTMLElement) => {
    if (heldColumn === flow) return
    release()
    flow.setAttribute(FOLLOW_HOLD_ATTR, '')
    heldColumn = flow
  }

  return { mark, release }
}