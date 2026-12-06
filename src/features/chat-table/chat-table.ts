import { STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { observeSizeGroup, subscribeMutations } from '@dsh-smooth-chat/engine/bus'

/**
 * Keep a capped table showing its newest rows (chat-table.css).
 *
 * The cap bounds what a table's arrival costs the page, but it also means the rows
 * past it are out of sight: without this the reader watches a frozen window while
 * the answer keeps writing below it.
 *
 * Whether to follow is a state, not a measurement (streamdown's usePinnedScroll
 * makes the same distinction). Asking "is the box at its end?" on every growth
 * answers the wrong question: a table that adds ten rows in one commit opens a gap
 * far past the threshold, and reading that gap as the reader having scrolled away
 * freezes the box mid-answer — the pause a reader reports. Only the reader's own
 * scroll moves the state; content growing never does. A programmatic write to the
 * end lands the box at its end, so the scroll it fires keeps the state true.
 */

/** How close to the end still counts as reading the end, in pixels. */
const BOTTOM_PX = 24

export function install() {
  /** Per box: whether the reader is following its end. Absent means they are. */
  const pinned = new WeakMap<HTMLElement, boolean>()
  /** One listener set for every box watched, torn down with the feature. */
  const listeners = new AbortController()
  const sizes = observeSizeGroup((entries) => {
    for (const entry of entries) followEnd(entry.target)
  })
  /** Tables already reporting their size, so a mutation storm does not re-add them. */
  const watching = new WeakSet<Element>()

  /**
   * Put a capped table back at its end when it grew while the reader was there.
   *
   * @param table - the table that reported a new size.
   */
  function followEnd(table: Element) {
    const box = table.parentElement
    if (box === null) return
    // Not capped: the table is fully drawn and the transcript scrolls it, so there
    // is no inner end to follow. One read answers it, before the write below.
    if (box.scrollHeight <= box.clientHeight + 1) return
    if (pinned.get(box) === false) return
    box.scrollTop = box.scrollHeight
  }

  /**
   * Start following a box's end, and let its own scrolling take that back.
   *
   * @param box - the element a table scrolls in.
   */
  const watchBox = (box: HTMLElement) => {
    if (pinned.has(box)) return
    pinned.set(box, true)
    box.addEventListener('scroll', () => {
      // The reader moving away from the end is the only thing that unpins it;
      // this handler also runs for the write above, which lands at the end.
      pinned.set(box, box.scrollHeight - box.scrollTop - box.clientHeight < BOTTOM_PX)
    }, { passive: true, signal: listeners.signal })
  }

  /**
   * Start following every table under a streaming answer.
   *
   * @param root - a node the batch just added, or a streaming container already on
   *     the page when the feature installed.
   */
  const watch = (root: Element) => {
    const tables: Element[] = []
    if (root.tagName === 'TABLE') tables.push(root)
    for (const table of root.querySelectorAll('table')) tables.push(table)
    for (const table of tables) {
      if (watching.has(table)) continue
      if (table.parentElement?.closest(STREAMING_SELECTOR) === null) continue
      watching.add(table)
      sizes.add(table)
      const box = table.parentElement
      if (box !== null) watchBox(box)
    }
  }

  // Tables already on the page when the feature installed: an answer that was
  // streaming before this loaded still gets its cap followed.
  for (const root of document.querySelectorAll(STREAMING_SELECTOR)) watch(root)
  // A table is not a node until the host replaces the paragraph with it, so the
  // batch that carries one is a child-list batch. Only those are looked at: a
  // batch of characters cannot bring a table with it.
  const stop = subscribeMutations(document.body, { childList: true, subtree: true }, (records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) watch(node as Element)
      }
    }
  })
  return () => {
    stop()
    sizes.stop()
    listeners.abort()
  }
}
