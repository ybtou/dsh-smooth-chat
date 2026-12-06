import { STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { observeSizeGroup, subscribeMutations } from '@dsh-smooth-chat/engine/bus'

/**
 * Keep a capped table showing its newest rows (chat-table.css).
 *
 * The cap bounds what a table's arrival costs the page, but it also means the rows
 * past it are out of sight: without this the reader watches a frozen window while
 * the answer keeps writing below it. The box follows its own end only while the
 * reader is already at that end — a reader who scrolled up into the table owns the
 * position, and moving it would take the row they are reading away.
 *
 * Nothing here runs per frame. A table reports its size through the shared
 * observer, and the follow is one write inside that report.
 */

/** How close to the end still counts as reading the end, in pixels. */
const BOTTOM_PX = 24

/**
 * Put a capped table back at its end when it grew while the reader was there.
 *
 * @param table - the table that reported a new size.
 */
const followEnd = (table: Element) => {
  const box = table.parentElement
  if (box === null) return
  // Not capped: the table is fully drawn and the transcript scrolls it, so there
  // is no inner end to follow.
  if (box.scrollHeight <= box.clientHeight + 1) return
  const gap = box.scrollHeight - box.scrollTop - box.clientHeight
  if (gap > BOTTOM_PX) return
  box.scrollTop = box.scrollHeight
}

export function install() {
  const sizes = observeSizeGroup((entries) => {
    for (const entry of entries) followEnd(entry.target)
  })
  /** Tables already reporting their size, so a mutation storm does not re-add them. */
  const watching = new WeakSet<Element>()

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
  }
}
