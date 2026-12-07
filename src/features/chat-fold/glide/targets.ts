/** Which element a press folds, and whether the reader is at the session's end. */

import {
  CONVERSATION_SCROLL_SELECTOR,
  DISCLOSURE_EXPANDABLE_SELECTOR,
  DISCLOSURE_HEADER_SELECTOR,
  DISCLOSURE_ROW_SELECTOR,
  FOLD_TOGGLE_SELECTOR,
  FOLLOW_THRESHOLD_PX,
  PROCESS_BODY_SELECTOR,
} from '@dsh-smooth-chat/contracts/dom'

/**
 * The fold control a press on `target` works: an expandable DisclosureRow (the
 * whole-row button, or the inner leading `[aria-expanded]` button it puts up when
 * the row itself is not the control), or any other control carrying
 * `aria-expanded` — a process group's header among them.
 *
 * A DisclosureRow with no body to open answers null. From 0.2.3-alpha.4 the host
 * renders open rows of that kind (a Verbose-mode program call): a press on one is
 * a press on chrome, and rolling it would move a box that never opened.
 */
export function foldControlAt(target: Element) {
  const disclosure = target.closest<HTMLElement>(DISCLOSURE_ROW_SELECTOR)
  if (disclosure !== null) {
    if (disclosure.hasAttribute('aria-expanded') || disclosure.matches(DISCLOSURE_EXPANDABLE_SELECTOR) || disclosure.tagName === 'BUTTON') {
      return disclosure
    }
    // The row is not its own control: the leading button inside it is.
    const toggle = target.closest<HTMLElement>(FOLD_TOGGLE_SELECTOR)
    return toggle !== null && disclosure.contains(toggle) ? toggle : null
  }
  return target.closest<HTMLElement>(FOLD_TOGGLE_SELECTOR)
}

/* Prefer aria-controls; useId values can contain colons. Without it, support both the sibling-body
   and wrapped-header host shapes. Process headers are handled separately because they animate the root. */
export function foldExpandedBody(control: Element) {
  const controls = control.getAttribute('aria-controls')
  if (controls !== null) {
    const target = document.getElementById(controls)
    return target instanceof HTMLElement ? target : null
  }
  // The control may be the row itself or the leading button inside it: both
  // shapes stand for the same row, and the body is found from the row.
  const row = control.matches(DISCLOSURE_ROW_SELECTOR) ? control : control.closest(DISCLOSURE_ROW_SELECTOR) ?? control
  const wrapper = row.parentElement
  const header = wrapper !== null && row.matches(DISCLOSURE_ROW_SELECTOR) && wrapper.matches(DISCLOSURE_HEADER_SELECTOR) ? wrapper : row
  const family = header.parentElement
  const last = family === null ? null : family.lastElementChild
  if (!(last instanceof HTMLElement) || last === header) return null
  if (!last.contains(header)) return last
  const inner = last.lastElementChild
  return inner instanceof HTMLElement && inner !== row ? inner : null
}

/** Only ProcessGroupHeader uses aria-controls for the group body; member rows must not match via closest(). */
export function foldProcessBody(control: Element) {
  const controls = control.getAttribute('aria-controls')
  if (controls === null) return null
  const target = document.getElementById(controls)
  return target instanceof HTMLElement && target.matches(PROCESS_BODY_SELECTOR) ? target : null
}

/** Whether the reader is at the session's end right now. */
export function foldControlAtBottom(control: Element) {
  const scroller = control.closest(CONVERSATION_SCROLL_SELECTOR)
  // No scroller in reach counts as "not at the bottom".
  if (scroller === null) return false
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= FOLLOW_THRESHOLD_PX
}