import { CHAT_FLOW_SELECTOR, FLOW_KIND_ATTRIBUTE, MESSAGE_BUBBLE_SELECTOR, SUBMISSION_ECHO_SELECTOR, USER_ROW_KIND } from '@dsh-smooth-chat/contracts/dom'
import { colorAlpha } from './colour'
import { findConversationScroller } from './host-seats'

/** Chat DOM helpers over host-owned literals (D3); skin-owned marks remain with their features. */
/** The keys that scroll the viewport; the same set the host reads. */
export const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/** The host scroller, shared with `host-seats.ts` so every caller reads one cache (D9, D40). */
export const conversationScroller = findConversationScroller

/** Cache the column for stream frames; session replacement invalidates it through `isConnected`. */
let column: HTMLElement | null = null

export function conversationColumn() {
  if (column === null || !column.isConnected) column = document.querySelector<HTMLElement>(CHAT_FLOW_SELECTOR)
  return column
}

/**
 * Detect the classic scrollbar by event target and `clientWidth` geometry.
 * Overlay scrollbars occupy no strip and therefore return false.
 */
export function isScrollbarStrip(container: Element, event: PointerEvent, target: EventTarget | null) {
  if (target !== container) return false
  const box = container.getBoundingClientRect()
  return event.clientX >= box.left + container.clientWidth
}

/** Host follow-off button sits beside the column's grandparent frame; return null if that shape is absent. */
export function findFollowTailButton() {
  const root = (() => {
    const column = conversationColumn()
    if (column === null || column.parentElement === null) return null
    return column.parentElement.parentElement
  })()
  if (root === null || root.nextElementSibling === null) return null
  return root.nextElementSibling.querySelector('button')
}

/** One flow row of a given kind. */
const flowKind = (kind: string) => `[${FLOW_KIND_ATTRIBUTE}="${kind}"]`
/** Settled and optimistic echo rows carry marks at different depths and need separate selectors. */
export const USER_ROW_SELECTOR = flowKind(USER_ROW_KIND)
export const SUBMISSION_ROW_SELECTOR = `${USER_ROW_SELECTOR}, ${SUBMISSION_ECHO_SELECTOR}`
/** Both faces inside the chat column, asked in one query: a settled reader row, or the echo standing in for it. */
export const CHAT_ROW_SELECTOR = `${CHAT_FLOW_SELECTOR} ${SUBMISSION_ROW_SELECTOR}`

/**
 * The painted bubble of a reader's row.
 *
 * The host marks the bubble itself; without that mark, breadth-first descent
 * finds the first painted element. A fixed depth is unsafe: the echo and the
 * settled row differ by a wrapper.
 */
export function userBubble(row: Element) {
  const marked = row.querySelector<HTMLElement>(MESSAGE_BUBBLE_SELECTOR)
  if (marked !== null) return marked
  const queue = Array.from(row.children)
  while (queue.length > 0) {
    const node = queue.shift()
    if (node === undefined) break
    if (node instanceof HTMLElement && colorAlpha(window.getComputedStyle(node).backgroundColor) > 0) return node
    for (const child of node.children) queue.push(child)
  }
  return null
}
