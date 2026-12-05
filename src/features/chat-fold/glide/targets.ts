/** Which element a press folds, and whether the reader is at the session's end. */

import { CONVERSATION_SCROLL_SELECTOR, DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, FOLD_TOGGLE_SELECTOR, FOLLOW_THRESHOLD_PX, PROCESS_BODY_SELECTOR } from '@dsh-smooth-chat/contracts/dom'

/**
 * The fold control a press on `target` works: a DisclosureRow, or any other
 * button carrying aria-expanded (a process group's header among them).
 */
export function foldControlAt(target: Element) {
  const disclosure = target.closest<HTMLElement>(DISCLOSURE_ROW_SELECTOR)
  return disclosure !== null ? disclosure : target.closest<HTMLElement>(FOLD_TOGGLE_SELECTOR)
}

/* Prefer aria-controls; useId values can contain colons. Without it, support both the sibling-body
   and wrapped-header host shapes. Process headers are handled separately because they animate the root. */
export function foldExpandedBody(control: Element) {
  const controls = control.getAttribute('aria-controls')
  if (controls !== null) {
    const target = document.getElementById(controls)
    return target instanceof HTMLElement ? target : null
  }
  const wrapper = control.parentElement
  const header = wrapper !== null && control.matches(DISCLOSURE_ROW_SELECTOR) && wrapper.matches(DISCLOSURE_HEADER_SELECTOR) ? wrapper : control
  const family = header.parentElement
  const last = family === null ? null : family.lastElementChild
  if (!(last instanceof HTMLElement) || last === header) return null
  if (!last.contains(header)) return last
  const inner = last.lastElementChild
  return inner instanceof HTMLElement && inner !== control ? inner : null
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