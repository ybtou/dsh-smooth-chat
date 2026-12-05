import { COMPOSER_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { SCROLL_KEYS, findFollowTailButton } from '../chat-dom'

/** The reader's intent events: a process body reads all but beforematch, and "moved since" reads only the four that move a position. */
export const INTENT_TYPES = ['wheel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'keydown', 'beforematch']
export const MOVING_INTENT_TYPES = new Set(['wheel', 'touchstart', 'pointerdown', 'keydown'])
/** Scroll keys that move away from the conversation's tail; Shift+Space joins them. */
const UPWARD_SCROLL_KEYS = new Set(['ArrowUp', 'PageUp', 'Home'])
/** The two ends of a touch drag: the finger leaves the screen, and the drag's aim decides the hold. */
export const TOUCH_END_TYPES = new Set(['touchend', 'touchcancel'])

/** Whether an event is the reader taking the scroll over: a pointer or key inside the composer is him typing, and of the keys only the ones that scroll the viewport count. */
export function isReaderScrollIntent(event: Event) {
  const target = event.target
  if (target instanceof Element && target.closest(COMPOSER_SELECTOR) !== null) return false
  if (event.type !== 'keydown') return true
  return event instanceof KeyboardEvent && SCROLL_KEYS.has(event.key)
}

/**
 * Whether a touch event is a touch contact. A browser with its touch events off
 * defines no TouchEvent constructor (desktop Firefox decides by a preference and
 * by the hardware it finds), and naming the constructor there throws before the
 * wheel, key or press that arrived is recorded as the reader's hold; with no
 * constructor no event is a touch.
 */
export function isTouchEvent(event: Event): event is TouchEvent {
  return typeof TouchEvent !== 'undefined' && event instanceof TouchEvent
}

/** The contact's vertical reading, or null when the event carries none. */
export function contactY(event: TouchEvent): number | null {
  const contact = event.changedTouches[0]
  return contact === undefined ? null : contact.clientY
}

/**
 * Whether an intent is the reader's move in the conversation: inside its scroller,
 * or a key pressed with nothing else focused. A press or wheel anywhere else moves
 * something else, and taken as a hold it would stop the follow and leave every
 * following source reading the position each frame.
 */
export function intentReaches(scroller: Element, event: Event) {
  const target = event.target
  if (event.type === 'keydown') return target === document.body || target === document.documentElement || (target instanceof Node && scroller.contains(target))
  return target instanceof Node && scroller.contains(target)
}

/**
 * Whether an event is the reader asking for the conversation's end through the
 * host's back-to-end button, the one it renders only while its follow is off:
 * the primary press, the first touch of a tap, or the key that presses it.
 */
export function answersFollowTail(event: Event, target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest('button') === null) return false
  const button = findFollowTailButton()
  if (button === null || !button.contains(target)) return false
  if (event.type === 'pointerdown') return !(event instanceof PointerEvent) || event.button === 0
  if (event.type === 'touchstart') return true
  return event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')
}

/** Which way a wheel, key or press aims the reader's hold; beforematch and a scrollbar press start aimed away. */
export function intentTowardEnd(event: Event) {
  if (event instanceof WheelEvent) return event.deltaY >= 0
  if (event instanceof KeyboardEvent) return !(UPWARD_SCROLL_KEYS.has(event.key) || (event.key === ' ' && event.shiftKey))
  if (event.type === 'pointerdown' || event.type === 'beforematch') return false
  return true
}